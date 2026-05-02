"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_WORKSPACE = exports.resolveControlUiLinks = exports.resolveBrowserOpenCommand = exports.openUrlInBackground = exports.openUrl = exports.detectBrowserOpenSupport = exports.detectBinary = exports.randomToken = void 0;
exports.guardCancel = guardCancel;
exports.summarizeExistingConfig = summarizeExistingConfig;
exports.normalizeGatewayTokenInput = normalizeGatewayTokenInput;
exports.validateGatewayPasswordInput = validateGatewayPasswordInput;
exports.printWizardHeader = printWizardHeader;
exports.applyWizardMetadata = applyWizardMetadata;
exports.formatControlUiSshHint = formatControlUiSshHint;
exports.ensureWorkspaceAndSessions = ensureWorkspaceAndSessions;
exports.resolveNodeManagerOptions = resolveNodeManagerOptions;
exports.moveToTrash = moveToTrash;
exports.handleReset = handleReset;
exports.probeGatewayReachable = probeGatewayReachable;
exports.waitForGatewayReachable = waitForGatewayReachable;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const prompts_1 = require("@clack/prompts");
const workspace_js_1 = require("../agents/workspace.js");
const model_input_js_1 = require("../config/model-input.js");
const paths_js_1 = require("../config/paths.js");
const paths_js_2 = require("../config/sessions/paths.js");
const control_ui_links_js_1 = require("../gateway/control-ui-links.js");
Object.defineProperty(exports, "resolveControlUiLinks", { enumerable: true, get: function () { return control_ui_links_js_1.resolveControlUiLinks; } });
const control_ui_shared_js_1 = require("../gateway/control-ui-shared.js");
const probe_js_1 = require("../gateway/probe.js");
const browser_open_js_1 = require("../infra/browser-open.js");
Object.defineProperty(exports, "detectBrowserOpenSupport", { enumerable: true, get: function () { return browser_open_js_1.detectBrowserOpenSupport; } });
Object.defineProperty(exports, "openUrl", { enumerable: true, get: function () { return browser_open_js_1.openUrl; } });
Object.defineProperty(exports, "openUrlInBackground", { enumerable: true, get: function () { return browser_open_js_1.openUrlInBackground; } });
Object.defineProperty(exports, "resolveBrowserOpenCommand", { enumerable: true, get: function () { return browser_open_js_1.resolveBrowserOpenCommand; } });
const detect_binary_js_1 = require("../infra/detect-binary.js");
Object.defineProperty(exports, "detectBinary", { enumerable: true, get: function () { return detect_binary_js_1.detectBinary; } });
const exec_js_1 = require("../process/exec.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const prompt_style_js_1 = require("../terminal/prompt-style.js");
const utils_js_1 = require("../utils.js");
const version_js_1 = require("../version.js");
var random_token_js_1 = require("./random-token.js");
Object.defineProperty(exports, "randomToken", { enumerable: true, get: function () { return random_token_js_1.randomToken; } });
function guardCancel(value, runtime) {
    if ((0, prompts_1.isCancel)(value)) {
        (0, prompts_1.cancel)((0, prompt_style_js_1.stylePromptTitle)("Setup cancelled.") ?? "Setup cancelled.");
        runtime.exit(0);
        throw new Error("unreachable");
    }
    return value;
}
function summarizeExistingConfig(config) {
    const rows = [];
    const defaults = config.agents?.defaults;
    if (defaults?.workspace) {
        rows.push((0, utils_js_1.shortenHomeInString)(`workspace: ${defaults.workspace}`));
    }
    if (defaults?.model) {
        const model = (0, model_input_js_1.resolveAgentModelPrimaryValue)(defaults.model);
        if (model) {
            rows.push((0, utils_js_1.shortenHomeInString)(`model: ${model}`));
        }
    }
    if (config.gateway?.mode) {
        rows.push((0, utils_js_1.shortenHomeInString)(`gateway.mode: ${config.gateway.mode}`));
    }
    if (typeof config.gateway?.port === "number") {
        rows.push((0, utils_js_1.shortenHomeInString)(`gateway.port: ${config.gateway.port}`));
    }
    if (config.gateway?.bind) {
        rows.push((0, utils_js_1.shortenHomeInString)(`gateway.bind: ${config.gateway.bind}`));
    }
    if (config.gateway?.remote?.url) {
        rows.push((0, utils_js_1.shortenHomeInString)(`gateway.remote.url: ${config.gateway.remote.url}`));
    }
    if (config.skills?.install?.nodeManager) {
        rows.push((0, utils_js_1.shortenHomeInString)(`skills.nodeManager: ${config.skills.install.nodeManager}`));
    }
    return rows.length ? rows.join("\n") : "No key settings detected.";
}
function normalizeGatewayTokenInput(value) {
    if (typeof value !== "string") {
        return "";
    }
    const trimmed = value.trim();
    // Reject the literal string "undefined" — a common bug when JS undefined
    // gets coerced to a string via template literals or String(undefined).
    if (trimmed === "undefined" || trimmed === "null") {
        return "";
    }
    return trimmed;
}
function validateGatewayPasswordInput(value) {
    if (typeof value !== "string") {
        return "Required";
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return "Required";
    }
    if (trimmed === "undefined" || trimmed === "null") {
        return 'Cannot be the literal string "undefined" or "null"';
    }
    return undefined;
}
function printWizardHeader(runtime) {
    const header = [
        "▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄",
        "██░▄▄▄░██░▄▄░██░▄▄▄██░▀██░██░▄▄▀██░████░▄▄▀██░███░██",
        "██░███░██░▀▀░██░▄▄▄██░█░█░██░█████░████░▀▀░██░█░█░██",
        "██░▀▀▀░██░█████░▀▀▀██░██▄░██░▀▀▄██░▀▀░█░██░██▄▀▄▀▄██",
        "▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀",
        "                  🦞 OPENCLAW 🦞                    ",
        " ",
    ].join("\n");
    runtime.log(header);
}
function applyWizardMetadata(cfg, params) {
    const commit = (0, string_coerce_js_1.normalizeOptionalString)(process.env.GIT_COMMIT) ?? (0, string_coerce_js_1.normalizeOptionalString)(process.env.GIT_SHA);
    return {
        ...cfg,
        wizard: {
            ...cfg.wizard,
            lastRunAt: new Date().toISOString(),
            lastRunVersion: version_js_1.VERSION,
            lastRunCommit: commit,
            lastRunCommand: params.command,
            lastRunMode: params.mode,
        },
    };
}
function formatControlUiSshHint(params) {
    const basePath = (0, control_ui_shared_js_1.normalizeControlUiBasePath)(params.basePath);
    const uiPath = basePath ? `${basePath}/` : "/";
    const localUrl = `http://localhost:${params.port}${uiPath}`;
    const authedUrl = params.token
        ? `${localUrl}#token=${encodeURIComponent(params.token)}`
        : undefined;
    const sshTarget = resolveSshTargetHint();
    return [
        "No GUI detected. Open from your computer:",
        `ssh -N -L ${params.port}:127.0.0.1:${params.port} ${sshTarget}`,
        "Then open:",
        localUrl,
        authedUrl,
        "Docs:",
        "https://docs.openclaw.ai/gateway/remote",
        "https://docs.openclaw.ai/web/control-ui",
    ]
        .filter(Boolean)
        .join("\n");
}
function resolveSshTargetHint() {
    const user = process.env.USER || process.env.LOGNAME || "user";
    const conn = process.env.SSH_CONNECTION?.trim().split(/\s+/);
    const host = conn?.[2] ?? "<host>";
    return `${user}@${host}`;
}
async function ensureWorkspaceAndSessions(workspaceDir, runtime, options) {
    const ws = await (0, workspace_js_1.ensureAgentWorkspace)({
        dir: workspaceDir,
        ensureBootstrapFiles: !options?.skipBootstrap,
    });
    runtime.log(`Workspace OK: ${(0, utils_js_1.shortenHomePath)(ws.dir)}`);
    const sessionsDir = (0, paths_js_2.resolveSessionTranscriptsDirForAgent)(options?.agentId);
    await promises_1.default.mkdir(sessionsDir, { recursive: true });
    runtime.log(`Sessions OK: ${(0, utils_js_1.shortenHomePath)(sessionsDir)}`);
}
function resolveNodeManagerOptions() {
    return [
        { value: "npm", label: "npm" },
        { value: "pnpm", label: "pnpm" },
        { value: "bun", label: "bun" },
    ];
}
async function moveToTrash(pathname, runtime) {
    if (!pathname) {
        return;
    }
    try {
        await promises_1.default.access(pathname);
    }
    catch {
        return;
    }
    try {
        await (0, exec_js_1.runCommandWithTimeout)(["trash", pathname], { timeoutMs: 5000 });
        runtime.log(`Moved to Trash: ${(0, utils_js_1.shortenHomePath)(pathname)}`);
    }
    catch {
        runtime.log(`Failed to move to Trash (manual delete): ${(0, utils_js_1.shortenHomePath)(pathname)}`);
    }
}
async function handleReset(scope, workspaceDir, runtime) {
    await moveToTrash(paths_js_1.CONFIG_PATH, runtime);
    if (scope === "config") {
        return;
    }
    await moveToTrash(node_path_1.default.join(utils_js_1.CONFIG_DIR, "credentials"), runtime);
    await moveToTrash((0, paths_js_2.resolveSessionTranscriptsDirForAgent)(), runtime);
    if (scope === "full") {
        await moveToTrash(workspaceDir, runtime);
    }
}
async function probeGatewayReachable(params) {
    const url = params.url.trim();
    const timeoutMs = params.timeoutMs ?? 1500;
    try {
        const probe = await (0, probe_js_1.probeGateway)({
            url,
            timeoutMs,
            auth: {
                token: params.token,
                password: params.password,
            },
            detailLevel: "none",
        });
        return probe.ok ? { ok: true } : { ok: false, detail: probe.error ?? undefined };
    }
    catch (err) {
        return { ok: false, detail: summarizeError(err) };
    }
}
async function waitForGatewayReachable(params) {
    const deadlineMs = params.deadlineMs ?? 15000;
    const pollMs = params.pollMs ?? 400;
    const probeTimeoutMs = params.probeTimeoutMs ?? 1500;
    const startedAt = Date.now();
    let lastDetail;
    while (Date.now() - startedAt < deadlineMs) {
        const probe = await probeGatewayReachable({
            url: params.url,
            token: params.token,
            password: params.password,
            timeoutMs: probeTimeoutMs,
        });
        if (probe.ok) {
            return probe;
        }
        lastDetail = probe.detail;
        await (0, utils_js_1.sleep)(pollMs);
    }
    return { ok: false, detail: lastDetail };
}
function summarizeError(err) {
    let raw = "unknown error";
    if (err instanceof Error) {
        raw = err.message || raw;
    }
    else if (typeof err === "string") {
        raw = err || raw;
    }
    else if (err !== undefined) {
        raw = (0, node_util_1.inspect)(err, { depth: 2 });
    }
    const line = raw
        .split("\n")
        .map((s) => s.trim())
        .find(Boolean) ?? raw;
    return line.length > 120 ? `${line.slice(0, 119)}…` : line;
}
exports.DEFAULT_WORKSPACE = workspace_js_1.DEFAULT_AGENT_WORKSPACE_DIR;
