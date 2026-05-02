"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.__test__ = void 0;
exports.ensureConfigReady = ensureConfigReady;
const config_js_1 = require("../../config/config.js");
const argv_js_1 = require("../argv.js");
const ALLOWED_INVALID_COMMANDS = new Set(["doctor", "logs", "health", "help", "status"]);
const ALLOWED_INVALID_GATEWAY_SUBCOMMANDS = new Set([
    "status",
    "probe",
    "health",
    "discover",
    "call",
    "install",
    "uninstall",
    "start",
    "stop",
    "restart",
]);
let didRunDoctorConfigFlow = false;
let configSnapshotPromise = null;
function resetConfigGuardStateForTests() {
    didRunDoctorConfigFlow = false;
    configSnapshotPromise = null;
}
async function getConfigSnapshot() {
    // Tests often mutate config fixtures; caching can make those flaky.
    if (process.env.VITEST === "true") {
        return (0, config_js_1.readConfigFileSnapshot)();
    }
    configSnapshotPromise ?? (configSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)());
    return configSnapshotPromise;
}
async function ensureConfigReady(params) {
    const commandPath = params.commandPath ?? [];
    let preflightSnapshot = null;
    if (!didRunDoctorConfigFlow && (0, argv_js_1.shouldMigrateStateFromPath)(commandPath)) {
        didRunDoctorConfigFlow = true;
        const runDoctorConfigPreflight = async () => (await Promise.resolve().then(() => __importStar(require("../../commands/doctor-config-preflight.js")))).runDoctorConfigPreflight({
            // Keep ordinary CLI startup on the lightweight validation path.
            migrateState: false,
            migrateLegacyConfig: false,
            invalidConfigNote: false,
        });
        if (!params.suppressDoctorStdout) {
            preflightSnapshot = (await runDoctorConfigPreflight()).snapshot;
        }
        else {
            const originalStdoutWrite = process.stdout.write.bind(process.stdout);
            const originalSuppressNotes = process.env.OPENCLAW_SUPPRESS_NOTES;
            process.stdout.write = (() => true);
            process.env.OPENCLAW_SUPPRESS_NOTES = "1";
            try {
                preflightSnapshot = (await runDoctorConfigPreflight()).snapshot;
            }
            finally {
                process.stdout.write = originalStdoutWrite;
                if (originalSuppressNotes === undefined) {
                    delete process.env.OPENCLAW_SUPPRESS_NOTES;
                }
                else {
                    process.env.OPENCLAW_SUPPRESS_NOTES = originalSuppressNotes;
                }
            }
        }
    }
    const snapshot = preflightSnapshot ?? (await getConfigSnapshot());
    const commandName = commandPath[0];
    const subcommandName = commandPath[1];
    const allowInvalid = commandName
        ? params.allowInvalid === true ||
            ALLOWED_INVALID_COMMANDS.has(commandName) ||
            (commandName === "gateway" &&
                subcommandName &&
                ALLOWED_INVALID_GATEWAY_SUBCOMMANDS.has(subcommandName))
        : false;
    const { formatConfigIssueLines } = await Promise.resolve().then(() => __importStar(require("../../config/issue-format.js")));
    const issues = snapshot.exists && !snapshot.valid
        ? formatConfigIssueLines(snapshot.issues, "-", { normalizeRoot: true })
        : [];
    const legacyIssues = snapshot.legacyIssues.length > 0 ? formatConfigIssueLines(snapshot.legacyIssues, "-") : [];
    const invalid = snapshot.exists && !snapshot.valid;
    if (!invalid) {
        return;
    }
    const [{ colorize, isRich, theme }, { shortenHomePath }, { formatCliCommand }] = await Promise.all([
        Promise.resolve().then(() => __importStar(require("../../terminal/theme.js"))),
        Promise.resolve().then(() => __importStar(require("../../utils.js"))),
        Promise.resolve().then(() => __importStar(require("../command-format.js"))),
    ]);
    const rich = isRich();
    const muted = (value) => colorize(rich, theme.muted, value);
    const error = (value) => colorize(rich, theme.error, value);
    const heading = (value) => colorize(rich, theme.heading, value);
    const commandText = (value) => colorize(rich, theme.command, value);
    params.runtime.error(heading("Config invalid"));
    params.runtime.error(`${muted("File:")} ${muted(shortenHomePath(snapshot.path))}`);
    if (issues.length > 0) {
        params.runtime.error(muted("Problem:"));
        params.runtime.error(issues.map((issue) => `  ${error(issue)}`).join("\n"));
    }
    if (legacyIssues.length > 0) {
        params.runtime.error(muted("Legacy config keys detected:"));
        params.runtime.error(legacyIssues.map((issue) => `  ${error(issue)}`).join("\n"));
    }
    params.runtime.error("");
    params.runtime.error(`${muted("Run:")} ${commandText(formatCliCommand("openclaw doctor --fix"))}`);
    if (!allowInvalid) {
        params.runtime.exit(1);
    }
}
exports.__test__ = {
    resetConfigGuardStateForTests,
};
