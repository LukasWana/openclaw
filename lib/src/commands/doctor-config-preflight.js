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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDoctorConfigPreflight = runDoctorConfigPreflight;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const io_js_1 = require("../config/io.js");
const issue_format_js_1 = require("../config/issue-format.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const doctor_config_analysis_js_1 = require("./doctor-config-analysis.js");
async function maybeMigrateLegacyConfig() {
    const changes = [];
    const home = (0, utils_js_1.resolveHomeDir)();
    if (!home) {
        return changes;
    }
    const targetDir = node_path_1.default.join(home, ".openclaw");
    const targetPath = node_path_1.default.join(targetDir, "openclaw.json");
    try {
        await promises_1.default.access(targetPath);
        return changes;
    }
    catch {
        // missing config
    }
    const legacyCandidates = [node_path_1.default.join(home, ".clawdbot", "clawdbot.json")];
    let legacyPath = null;
    for (const candidate of legacyCandidates) {
        try {
            await promises_1.default.access(candidate);
            legacyPath = candidate;
            break;
        }
        catch {
            // continue
        }
    }
    if (!legacyPath) {
        return changes;
    }
    await promises_1.default.mkdir(targetDir, { recursive: true });
    try {
        await promises_1.default.copyFile(legacyPath, targetPath, promises_1.default.constants.COPYFILE_EXCL);
        changes.push(`Migrated legacy config: ${legacyPath} -> ${targetPath}`);
    }
    catch {
        // If it already exists, skip silently.
    }
    return changes;
}
async function runDoctorConfigPreflight(options = {}) {
    if (options.migrateState !== false) {
        const { autoMigrateLegacyStateDir } = await Promise.resolve().then(() => __importStar(require("./doctor-state-migrations.js")));
        const stateDirResult = await autoMigrateLegacyStateDir({ env: process.env });
        if (stateDirResult.changes.length > 0) {
            (0, note_js_1.note)(stateDirResult.changes.map((entry) => `- ${entry}`).join("\n"), "Doctor changes");
        }
        if (stateDirResult.warnings.length > 0) {
            (0, note_js_1.note)(stateDirResult.warnings.map((entry) => `- ${entry}`).join("\n"), "Doctor warnings");
        }
    }
    if (options.migrateLegacyConfig !== false) {
        const legacyConfigChanges = await maybeMigrateLegacyConfig();
        if (legacyConfigChanges.length > 0) {
            (0, note_js_1.note)(legacyConfigChanges.map((entry) => `- ${entry}`).join("\n"), "Doctor changes");
        }
    }
    const snapshot = await (0, io_js_1.readConfigFileSnapshot)();
    const invalidConfigNote = options.invalidConfigNote ?? "Config invalid; doctor will run with best-effort config.";
    if (invalidConfigNote &&
        snapshot.exists &&
        !snapshot.valid &&
        snapshot.legacyIssues.length === 0) {
        (0, note_js_1.note)(invalidConfigNote, "Config");
        (0, doctor_config_analysis_js_1.noteIncludeConfinementWarning)(snapshot);
    }
    const warnings = snapshot.warnings ?? [];
    if (warnings.length > 0) {
        (0, note_js_1.note)((0, issue_format_js_1.formatConfigIssueLines)(warnings, "-").join("\n"), "Config warnings");
    }
    return {
        snapshot,
        baseConfig: snapshot.sourceConfig ?? snapshot.config ?? {},
    };
}
