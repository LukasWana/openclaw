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
exports.rewriteUpdateFlagArgv = rewriteUpdateFlagArgv;
exports.shouldEnsureCliPath = shouldEnsureCliPath;
exports.shouldUseRootHelpFastPath = shouldUseRootHelpFastPath;
exports.resolveMissingPluginCommandMessage = resolveMissingPluginCommandMessage;
exports.runCli = runCli;
exports.isCliMainModule = isCliMainModule;
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const node_process_1 = __importDefault(require("node:process"));
const node_url_1 = require("node:url");
const commander_1 = require("commander");
const paths_js_1 = require("../config/paths.js");
const env_js_1 = require("../infra/env.js");
const errors_js_1 = require("../infra/errors.js");
const is_main_js_1 = require("../infra/is-main.js");
const undici_global_dispatcher_js_1 = require("../infra/net/undici-global-dispatcher.js");
const path_env_js_1 = require("../infra/path-env.js");
const runtime_guard_js_1 = require("../infra/runtime-guard.js");
const logging_js_1 = require("../logging.js");
const manifest_command_aliases_runtime_js_1 = require("../plugins/manifest-command-aliases.runtime.js");
const memory_state_js_1 = require("../plugins/memory-state.js");
const coverage_js_1 = require("../proxy-capture/coverage.js");
const runtime_js_1 = require("../proxy-capture/runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const argv_invocation_js_1 = require("./argv-invocation.js");
const command_registration_policy_js_1 = require("./command-registration-policy.js");
const command_startup_policy_js_1 = require("./command-startup-policy.js");
const container_target_js_1 = require("./container-target.js");
const profile_js_1 = require("./profile.js");
const route_js_1 = require("./route.js");
const windows_argv_js_1 = require("./windows-argv.js");
async function closeCliMemoryManagers() {
    if (!(0, memory_state_js_1.hasMemoryRuntime)()) {
        return;
    }
    try {
        const { closeActiveMemorySearchManagers } = await Promise.resolve().then(() => __importStar(require("../plugins/memory-runtime.js")));
        await closeActiveMemorySearchManagers();
    }
    catch {
        // Best-effort teardown for short-lived CLI processes.
    }
}
function rewriteUpdateFlagArgv(argv) {
    const index = argv.indexOf("--update");
    if (index === -1) {
        return argv;
    }
    const next = [...argv];
    next.splice(index, 1, "update");
    return next;
}
function shouldEnsureCliPath(argv) {
    const invocation = (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv);
    if (invocation.hasHelpOrVersion) {
        return false;
    }
    return (0, command_startup_policy_js_1.shouldEnsureCliPathForCommandPath)(invocation.commandPath);
}
function shouldUseRootHelpFastPath(argv) {
    return (0, argv_invocation_js_1.resolveCliArgvInvocation)(argv).isRootHelpInvocation;
}
function resolveMissingPluginCommandMessage(pluginId, config, options) {
    const normalizedPluginId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(pluginId);
    if (!normalizedPluginId) {
        return null;
    }
    const allow = Array.isArray(config?.plugins?.allow) && config.plugins.allow.length > 0
        ? config.plugins.allow
            .filter((entry) => typeof entry === "string")
            .map((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry))
            .filter(Boolean)
        : [];
    const commandAlias = (0, manifest_command_aliases_runtime_js_1.resolveManifestCommandAliasOwner)({
        command: normalizedPluginId,
        config,
        registry: options?.registry,
    });
    const parentPluginId = commandAlias?.pluginId;
    if (parentPluginId) {
        if (allow.length > 0 && !allow.includes(parentPluginId)) {
            return (`"${normalizedPluginId}" is not a plugin; it is a command provided by the ` +
                `"${parentPluginId}" plugin. Add "${parentPluginId}" to \`plugins.allow\` ` +
                `instead of "${normalizedPluginId}".`);
        }
        if (config?.plugins?.entries?.[parentPluginId]?.enabled === false) {
            return (`The \`openclaw ${normalizedPluginId}\` command is unavailable because ` +
                `\`plugins.entries.${parentPluginId}.enabled=false\`. Re-enable that entry if you want ` +
                "the bundled plugin command surface.");
        }
        if (commandAlias.kind === "runtime-slash") {
            const cliHint = commandAlias.cliCommand
                ? `Use \`openclaw ${commandAlias.cliCommand}\` for related CLI operations, or `
                : "Use ";
            return (`"${normalizedPluginId}" is a runtime slash command (/${normalizedPluginId}), not a CLI command. ` +
                `It is provided by the "${parentPluginId}" plugin. ` +
                `${cliHint}\`/${normalizedPluginId}\` in a chat session.`);
        }
    }
    if (allow.length > 0 && !allow.includes(normalizedPluginId)) {
        if (parentPluginId && allow.includes(parentPluginId)) {
            return null;
        }
        return (`The \`openclaw ${normalizedPluginId}\` command is unavailable because ` +
            `\`plugins.allow\` excludes "${normalizedPluginId}". Add "${normalizedPluginId}" to ` +
            `\`plugins.allow\` if you want that bundled plugin CLI surface.`);
    }
    if (config?.plugins?.entries?.[normalizedPluginId]?.enabled === false) {
        return (`The \`openclaw ${normalizedPluginId}\` command is unavailable because ` +
            `\`plugins.entries.${normalizedPluginId}.enabled=false\`. Re-enable that entry if you want ` +
            "the bundled plugin CLI surface.");
    }
    return null;
}
function shouldLoadCliDotEnv(env = node_process_1.default.env) {
    if ((0, node_fs_1.existsSync)(node_path_1.default.join(node_process_1.default.cwd(), ".env"))) {
        return true;
    }
    return (0, node_fs_1.existsSync)(node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), ".env"));
}
async function runCli(argv = node_process_1.default.argv) {
    const originalArgv = (0, windows_argv_js_1.normalizeWindowsArgv)(argv);
    const parsedContainer = (0, container_target_js_1.parseCliContainerArgs)(originalArgv);
    if (!parsedContainer.ok) {
        throw new Error(parsedContainer.error);
    }
    const parsedProfile = (0, profile_js_1.parseCliProfileArgs)(parsedContainer.argv);
    if (!parsedProfile.ok) {
        throw new Error(parsedProfile.error);
    }
    if (parsedProfile.profile) {
        (0, profile_js_1.applyCliProfileEnv)({ profile: parsedProfile.profile });
    }
    const containerTargetName = parsedContainer.container ?? (0, string_coerce_js_1.normalizeOptionalString)(node_process_1.default.env.OPENCLAW_CONTAINER) ?? null;
    if (containerTargetName && parsedProfile.profile) {
        throw new Error("--container cannot be combined with --profile/--dev");
    }
    const containerTarget = (0, container_target_js_1.maybeRunCliInContainer)(originalArgv);
    if (containerTarget.handled) {
        if (containerTarget.exitCode !== 0) {
            node_process_1.default.exitCode = containerTarget.exitCode;
        }
        return;
    }
    let normalizedArgv = parsedProfile.argv;
    if (shouldLoadCliDotEnv()) {
        const { loadCliDotEnv } = await Promise.resolve().then(() => __importStar(require("./dotenv.js")));
        loadCliDotEnv({ quiet: true });
    }
    (0, env_js_1.normalizeEnv)();
    (0, runtime_js_1.initializeDebugProxyCapture)("cli");
    node_process_1.default.once("exit", () => {
        (0, runtime_js_1.finalizeDebugProxyCapture)();
    });
    (0, undici_global_dispatcher_js_1.ensureGlobalUndiciEnvProxyDispatcher)();
    (0, coverage_js_1.maybeWarnAboutDebugProxyCoverage)();
    if (shouldEnsureCliPath(normalizedArgv)) {
        (0, path_env_js_1.ensureOpenClawCliOnPath)();
    }
    // Enforce the minimum supported runtime before doing any work.
    (0, runtime_guard_js_1.assertSupportedRuntime)();
    try {
        if (shouldUseRootHelpFastPath(normalizedArgv)) {
            const { outputPrecomputedRootHelpText } = await Promise.resolve().then(() => __importStar(require("./root-help-metadata.js")));
            if (!outputPrecomputedRootHelpText()) {
                const { outputRootHelp } = await Promise.resolve().then(() => __importStar(require("./program/root-help.js")));
                await outputRootHelp();
            }
            return;
        }
        if (await (0, route_js_1.tryRouteCli)(normalizedArgv)) {
            return;
        }
        // Capture all console output into structured logs while keeping stdout/stderr behavior.
        (0, logging_js_1.enableConsoleCapture)();
        const [{ buildProgram }, { installUnhandledRejectionHandler }, { restoreTerminalState }] = await Promise.all([
            Promise.resolve().then(() => __importStar(require("./program.js"))),
            Promise.resolve().then(() => __importStar(require("../infra/unhandled-rejections.js"))),
            Promise.resolve().then(() => __importStar(require("../terminal/restore.js"))),
        ]);
        const program = buildProgram();
        // Global error handlers to prevent silent crashes from unhandled rejections/exceptions.
        // These log the error and exit gracefully instead of crashing without trace.
        installUnhandledRejectionHandler();
        node_process_1.default.on("uncaughtException", (error) => {
            console.error("[openclaw] Uncaught exception:", (0, errors_js_1.formatUncaughtError)(error));
            restoreTerminalState("uncaught exception", { resumeStdinIfPaused: false });
            node_process_1.default.exit(1);
        });
        const parseArgv = rewriteUpdateFlagArgv(normalizedArgv);
        const invocation = (0, argv_invocation_js_1.resolveCliArgvInvocation)(parseArgv);
        // Register the primary command (builtin or subcli) so help and command parsing
        // are correct even with lazy command registration.
        const { primary } = invocation;
        if (primary && (0, command_registration_policy_js_1.shouldRegisterPrimaryCommandOnly)(parseArgv)) {
            const { getProgramContext } = await Promise.resolve().then(() => __importStar(require("./program/program-context.js")));
            const ctx = getProgramContext(program);
            if (ctx) {
                const { registerCoreCliByName } = await Promise.resolve().then(() => __importStar(require("./program/command-registry.js")));
                await registerCoreCliByName(program, ctx, primary, parseArgv);
            }
            const { registerSubCliByName } = await Promise.resolve().then(() => __importStar(require("./program/register.subclis.js")));
            await registerSubCliByName(program, primary);
        }
        const hasBuiltinPrimary = primary !== null && program.commands.some((command) => command.name() === primary);
        const shouldSkipPluginRegistration = (0, command_registration_policy_js_1.shouldSkipPluginCommandRegistration)({
            argv: parseArgv,
            primary,
            hasBuiltinPrimary,
        });
        if (!shouldSkipPluginRegistration) {
            // Register plugin CLI commands before parsing
            const { registerPluginCliCommandsFromValidatedConfig } = await Promise.resolve().then(() => __importStar(require("../plugins/cli.js")));
            const config = await registerPluginCliCommandsFromValidatedConfig(program, undefined, undefined, {
                mode: "lazy",
                primary,
            });
            if (config) {
                if (primary && !program.commands.some((command) => command.name() === primary)) {
                    const missingPluginCommandMessage = resolveMissingPluginCommandMessage(primary, config);
                    if (missingPluginCommandMessage) {
                        throw new Error(missingPluginCommandMessage);
                    }
                }
            }
        }
        try {
            await program.parseAsync(parseArgv);
        }
        catch (error) {
            if (!(error instanceof commander_1.CommanderError)) {
                throw error;
            }
            node_process_1.default.exitCode = error.exitCode;
        }
    }
    finally {
        await closeCliMemoryManagers();
    }
}
function isCliMainModule() {
    return (0, is_main_js_1.isMainModule)({ currentFile: (0, node_url_1.fileURLToPath)(import.meta.url) });
}
