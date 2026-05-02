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
exports.resolvePermissionRequest = resolvePermissionRequest;
exports.resolveAcpClientSpawnEnv = resolveAcpClientSpawnEnv;
exports.shouldStripProviderAuthEnvVarsForAcpServer = shouldStripProviderAuthEnvVarsForAcpServer;
exports.buildAcpClientStripKeys = buildAcpClientStripKeys;
exports.resolveAcpClientSpawnInvocation = resolveAcpClientSpawnInvocation;
exports.createAcpClient = createAcpClient;
exports.runAcpClientInteractive = runAcpClientInteractive;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const readline = __importStar(require("node:readline"));
const node_stream_1 = require("node:stream");
const node_url_1 = require("node:url");
const sdk_1 = require("@agentclientprotocol/sdk");
const path_env_js_1 = require("../infra/path-env.js");
const windows_spawn_js_1 = require("../plugin-sdk/windows-spawn.js");
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const safe_text_js_1 = require("../terminal/safe-text.js");
const approval_classifier_js_1 = require("./approval-classifier.js");
function resolveToolKindForPermission(toolName, approvalClass) {
    if (!toolName && approvalClass === "unknown") {
        return undefined;
    }
    if (approvalClass === "readonly_scoped") {
        return "readonly_scoped";
    }
    if (approvalClass === "readonly_search") {
        return "readonly_search";
    }
    return approvalClass;
}
function pickOption(options, kinds) {
    for (const kind of kinds) {
        const match = options.find((option) => option.kind === kind);
        if (match) {
            return match;
        }
    }
    return undefined;
}
function selectedPermission(optionId) {
    return { outcome: { outcome: "selected", optionId } };
}
function cancelledPermission() {
    return { outcome: { outcome: "cancelled" } };
}
function promptUserPermission(toolName, toolTitle) {
    if (!process.stdin.isTTY || !process.stderr.isTTY) {
        console.error(`[permission denied] ${toolName ?? "unknown"}: non-interactive terminal`);
        return Promise.resolve(false);
    }
    return new Promise((resolve) => {
        let settled = false;
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stderr,
        });
        const finish = (approved) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timeout);
            rl.close();
            resolve(approved);
        };
        const timeout = setTimeout(() => {
            console.error(`\n[permission timeout] denied: ${toolName ?? "unknown"}`);
            finish(false);
        }, 30000);
        const label = toolTitle
            ? toolName
                ? `${toolTitle} (${toolName})`
                : toolTitle
            : (toolName ?? "unknown tool");
        rl.question(`\n[permission] Allow "${label}"? (y/N) `, (answer) => {
            const approved = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(answer) === "y";
            console.error(`[permission ${approved ? "approved" : "denied"}] ${toolName ?? "unknown"}`);
            finish(approved);
        });
    });
}
async function resolvePermissionRequest(params, deps = {}) {
    const log = deps.log ?? ((line) => console.error(line));
    const prompt = deps.prompt ?? promptUserPermission;
    const cwd = deps.cwd ?? process.cwd();
    const options = params.options ?? [];
    const toolTitle = (0, safe_text_js_1.sanitizeTerminalText)(params.toolCall?.title ?? "tool");
    const classification = (0, approval_classifier_js_1.classifyAcpToolApproval)({ toolCall: params.toolCall, cwd });
    const toolName = classification.toolName;
    const toolKind = resolveToolKindForPermission(toolName, classification.approvalClass);
    if (options.length === 0) {
        log(`[permission cancelled] ${toolName ?? "unknown"}: no options available`);
        return cancelledPermission();
    }
    const allowOption = pickOption(options, ["allow_once", "allow_always"]);
    const rejectOption = pickOption(options, ["reject_once", "reject_always"]);
    const promptRequired = !classification.autoApprove;
    if (!promptRequired) {
        const option = allowOption ?? options[0];
        if (!option) {
            log(`[permission cancelled] ${toolName}: no selectable options`);
            return cancelledPermission();
        }
        log(`[permission auto-approved] ${toolName} (${toolKind ?? "unknown"})`);
        return selectedPermission(option.optionId);
    }
    log(`\n[permission requested] ${toolTitle}${toolName ? ` (${toolName})` : ""}${toolKind ? ` [${toolKind}]` : ""}`);
    const approved = await prompt(toolName, toolTitle);
    if (approved && allowOption) {
        return selectedPermission(allowOption.optionId);
    }
    if (!approved && rejectOption) {
        return selectedPermission(rejectOption.optionId);
    }
    log(`[permission cancelled] ${toolName ?? "unknown"}: missing ${approved ? "allow" : "reject"} option`);
    return cancelledPermission();
}
function toArgs(value) {
    if (!value) {
        return [];
    }
    return Array.isArray(value) ? value : [value];
}
function buildServerArgs(opts) {
    const args = ["acp", ...toArgs(opts.serverArgs)];
    if (opts.serverVerbose && !args.includes("--verbose") && !args.includes("-v")) {
        args.push("--verbose");
    }
    return args;
}
function resolveAcpClientSpawnEnv(baseEnv = process.env, options = {}) {
    const env = (0, provider_env_vars_js_1.omitEnvKeysCaseInsensitive)(baseEnv, options.stripKeys ?? []);
    env.OPENCLAW_SHELL = "acp-client";
    return env;
}
function shouldStripProviderAuthEnvVarsForAcpServer(params = {}) {
    const serverCommand = (0, string_coerce_js_1.normalizeOptionalString)(params.serverCommand);
    if (!serverCommand) {
        return true;
    }
    const defaultServerCommand = (0, string_coerce_js_1.normalizeOptionalString)(params.defaultServerCommand);
    if (!defaultServerCommand || serverCommand !== defaultServerCommand) {
        return false;
    }
    const serverArgs = params.serverArgs ?? [];
    const defaultServerArgs = params.defaultServerArgs ?? [];
    return (serverArgs.length === defaultServerArgs.length &&
        serverArgs.every((arg, index) => arg === defaultServerArgs[index]));
}
function buildAcpClientStripKeys(params) {
    const stripKeys = new Set(params.activeSkillEnvKeys ?? []);
    if (params.stripProviderAuthEnvVars) {
        for (const key of (0, provider_env_vars_js_1.listKnownProviderAuthEnvVarNames)()) {
            stripKeys.add(key);
        }
    }
    return stripKeys;
}
const DEFAULT_ACP_SPAWN_RUNTIME = {
    platform: process.platform,
    env: process.env,
    execPath: process.execPath,
};
function resolveAcpClientSpawnInvocation(params, runtime = DEFAULT_ACP_SPAWN_RUNTIME) {
    const program = (0, windows_spawn_js_1.resolveWindowsSpawnProgram)({
        command: params.serverCommand,
        platform: runtime.platform,
        env: runtime.env,
        execPath: runtime.execPath,
        packageName: "openclaw",
    });
    const resolved = (0, windows_spawn_js_1.materializeWindowsSpawnProgram)(program, params.serverArgs);
    return {
        command: resolved.command,
        args: resolved.argv,
        shell: resolved.shell,
        windowsHide: resolved.windowsHide,
    };
}
function resolveSelfEntryPath() {
    // Prefer a path relative to the built module location (dist/acp/client.js -> dist/entry.js).
    try {
        const here = (0, node_url_1.fileURLToPath)(import.meta.url);
        const candidate = node_path_1.default.resolve(node_path_1.default.dirname(here), "..", "entry.js");
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    catch {
        // ignore
    }
    const argv1 = (0, string_coerce_js_1.normalizeOptionalString)(process.argv[1]);
    if (argv1) {
        return node_path_1.default.isAbsolute(argv1) ? argv1 : node_path_1.default.resolve(process.cwd(), argv1);
    }
    return null;
}
function printSessionUpdate(notification) {
    const update = notification.update;
    if (!("sessionUpdate" in update)) {
        return;
    }
    switch (update.sessionUpdate) {
        case "agent_message_chunk": {
            if (update.content?.type === "text") {
                process.stdout.write(update.content.text);
            }
            return;
        }
        case "tool_call": {
            console.log(`\n[tool] ${update.title} (${update.status})`);
            return;
        }
        case "tool_call_update": {
            if (update.status) {
                console.log(`[tool update] ${update.toolCallId}: ${update.status}`);
            }
            return;
        }
        case "available_commands_update": {
            const names = update.availableCommands?.map((cmd) => `/${cmd.name}`).join(" ");
            if (names) {
                console.log(`\n[commands] ${names}`);
            }
            return;
        }
        default:
            return;
    }
}
async function createAcpClient(opts = {}) {
    const cwd = opts.cwd ?? process.cwd();
    const verbose = Boolean(opts.verbose);
    const log = verbose ? (msg) => console.error(`[acp-client] ${msg}`) : () => { };
    (0, path_env_js_1.ensureOpenClawCliOnPath)();
    const serverArgs = buildServerArgs(opts);
    const entryPath = resolveSelfEntryPath();
    const defaultServerCommand = entryPath ? process.execPath : "openclaw";
    const defaultServerArgs = entryPath ? [entryPath, ...serverArgs] : serverArgs;
    const serverCommand = opts.serverCommand ?? defaultServerCommand;
    const effectiveArgs = opts.serverCommand || !entryPath ? serverArgs : defaultServerArgs;
    const { getActiveSkillEnvKeys } = await Promise.resolve().then(() => __importStar(require("../agents/skills/env-overrides.runtime.js")));
    const stripProviderAuthEnvVars = shouldStripProviderAuthEnvVarsForAcpServer({
        serverCommand,
        serverArgs: effectiveArgs,
        defaultServerCommand,
        defaultServerArgs,
    });
    const stripKeys = buildAcpClientStripKeys({
        stripProviderAuthEnvVars,
        activeSkillEnvKeys: getActiveSkillEnvKeys(),
    });
    const spawnEnv = resolveAcpClientSpawnEnv(process.env, { stripKeys });
    const spawnInvocation = resolveAcpClientSpawnInvocation({ serverCommand, serverArgs: effectiveArgs }, {
        platform: process.platform,
        env: spawnEnv,
        execPath: process.execPath,
    });
    log(`spawning: ${spawnInvocation.command} ${spawnInvocation.args.join(" ")}`);
    const agent = (0, node_child_process_1.spawn)(spawnInvocation.command, spawnInvocation.args, {
        stdio: ["pipe", "pipe", "inherit"],
        cwd,
        env: spawnEnv,
        shell: spawnInvocation.shell,
        windowsHide: spawnInvocation.windowsHide,
    });
    if (!agent.stdin || !agent.stdout) {
        throw new Error("Failed to create ACP stdio pipes");
    }
    const input = node_stream_1.Writable.toWeb(agent.stdin);
    const output = node_stream_1.Readable.toWeb(agent.stdout);
    const stream = (0, sdk_1.ndJsonStream)(input, output);
    const client = new sdk_1.ClientSideConnection(() => ({
        sessionUpdate: async (params) => {
            printSessionUpdate(params);
        },
        requestPermission: async (params) => {
            return resolvePermissionRequest(params, { cwd });
        },
    }), stream);
    log("initializing");
    await client.initialize({
        protocolVersion: sdk_1.PROTOCOL_VERSION,
        clientCapabilities: {
            fs: { readTextFile: true, writeTextFile: true },
            terminal: true,
        },
        clientInfo: { name: "openclaw-acp-client", version: "1.0.0" },
    });
    log("creating session");
    const session = await client.newSession({
        cwd,
        mcpServers: [],
    });
    return {
        client,
        agent,
        sessionId: session.sessionId,
    };
}
async function runAcpClientInteractive(opts = {}) {
    const { client, agent, sessionId } = await createAcpClient(opts);
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    console.log("OpenClaw ACP client");
    console.log(`Session: ${sessionId}`);
    console.log('Type a prompt, or "exit" to quit.\n');
    const prompt = () => {
        rl.question("> ", async (input) => {
            const text = input.trim();
            if (!text) {
                prompt();
                return;
            }
            if (text === "exit" || text === "quit") {
                agent.kill();
                rl.close();
                process.exit(0);
            }
            try {
                const response = await client.prompt({
                    sessionId,
                    prompt: [{ type: "text", text }],
                });
                console.log(`\n[${response.stopReason}]\n`);
            }
            catch (err) {
                console.error(`\n[error] ${String(err)}\n`);
            }
            prompt();
        });
    };
    prompt();
    agent.on("exit", (code) => {
        console.log(`\nAgent exited with code ${code ?? 0}`);
        rl.close();
        process.exit(code ?? 0);
    });
}
