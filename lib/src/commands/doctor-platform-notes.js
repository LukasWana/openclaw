"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteMacLaunchAgentOverrides = noteMacLaunchAgentOverrides;
exports.noteMacLaunchctlGatewayEnvOverrides = noteMacLaunchctlGatewayEnvOverrides;
exports.noteStartupOptimizationHints = noteStartupOptimizationHints;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const types_secrets_js_1 = require("../config/types.secrets.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
function resolveHomeDir() {
    return process.env.HOME ?? node_os_1.default.homedir();
}
async function noteMacLaunchAgentOverrides() {
    if (process.platform !== "darwin") {
        return;
    }
    const home = resolveHomeDir();
    const markerCandidates = [node_path_1.default.join(home, ".openclaw", "disable-launchagent")];
    const markerPath = markerCandidates.find((candidate) => node_fs_1.default.existsSync(candidate));
    if (!markerPath) {
        return;
    }
    const displayMarkerPath = (0, utils_js_1.shortenHomePath)(markerPath);
    const lines = [
        `- LaunchAgent writes are disabled via ${displayMarkerPath}.`,
        "- To restore default behavior:",
        `  rm ${displayMarkerPath}`,
    ].filter((line) => Boolean(line));
    (0, note_js_1.note)(lines.join("\n"), "Gateway (macOS)");
}
async function launchctlGetenv(name) {
    try {
        const result = await execFileAsync("/bin/launchctl", ["getenv", name], { encoding: "utf8" });
        const value = (0, string_coerce_js_1.normalizeOptionalString)(result.stdout ?? "") ?? "";
        return value.length > 0 ? value : undefined;
    }
    catch {
        return undefined;
    }
}
function hasConfigGatewayCreds(cfg) {
    const localPassword = cfg.gateway?.auth?.password;
    const remoteToken = cfg.gateway?.remote?.token;
    const remotePassword = cfg.gateway?.remote?.password;
    return ((0, types_secrets_js_1.hasConfiguredSecretInput)(cfg.gateway?.auth?.token, cfg.secrets?.defaults) ||
        (0, types_secrets_js_1.hasConfiguredSecretInput)(localPassword, cfg.secrets?.defaults) ||
        (0, types_secrets_js_1.hasConfiguredSecretInput)(remoteToken, cfg.secrets?.defaults) ||
        (0, types_secrets_js_1.hasConfiguredSecretInput)(remotePassword, cfg.secrets?.defaults));
}
async function noteMacLaunchctlGatewayEnvOverrides(cfg, deps) {
    const platform = deps?.platform ?? process.platform;
    if (platform !== "darwin") {
        return;
    }
    if (!hasConfigGatewayCreds(cfg)) {
        return;
    }
    const getenv = deps?.getenv ?? launchctlGetenv;
    const tokenEntries = [
        ["OPENCLAW_GATEWAY_TOKEN", await getenv("OPENCLAW_GATEWAY_TOKEN")],
    ];
    const passwordEntries = [
        ["OPENCLAW_GATEWAY_PASSWORD", await getenv("OPENCLAW_GATEWAY_PASSWORD")],
    ];
    const tokenEntry = tokenEntries.find(([, value]) => (0, string_coerce_js_1.normalizeOptionalString)(value));
    const passwordEntry = passwordEntries.find(([, value]) => (0, string_coerce_js_1.normalizeOptionalString)(value));
    const envToken = (0, string_coerce_js_1.normalizeOptionalString)(tokenEntry?.[1]) ?? "";
    const envPassword = (0, string_coerce_js_1.normalizeOptionalString)(passwordEntry?.[1]) ?? "";
    const envTokenKey = tokenEntry?.[0];
    const envPasswordKey = passwordEntry?.[0];
    if (!envToken && !envPassword) {
        return;
    }
    const lines = [
        "- launchctl environment overrides detected (can cause confusing unauthorized errors).",
        envToken && envTokenKey
            ? `- \`${envTokenKey}\` is set; it overrides config tokens.`
            : undefined,
        envPassword
            ? `- \`${envPasswordKey ?? "OPENCLAW_GATEWAY_PASSWORD"}\` is set; it overrides config passwords.`
            : undefined,
        "- Clear overrides and restart the app/gateway:",
        envTokenKey ? `  launchctl unsetenv ${envTokenKey}` : undefined,
        envPasswordKey ? `  launchctl unsetenv ${envPasswordKey}` : undefined,
    ].filter((line) => Boolean(line));
    (deps?.noteFn ?? note_js_1.note)(lines.join("\n"), "Gateway (macOS)");
}
function isTruthyEnvValue(value) {
    return Boolean((0, string_coerce_js_1.normalizeOptionalString)(value));
}
function isTmpCompileCachePath(cachePath) {
    const normalized = cachePath.trim().replace(/\/+$/, "");
    return (normalized === "/tmp" ||
        normalized.startsWith("/tmp/") ||
        normalized === "/private/tmp" ||
        normalized.startsWith("/private/tmp/"));
}
function noteStartupOptimizationHints(env = process.env, deps) {
    const platform = deps?.platform ?? process.platform;
    if (platform === "win32") {
        return;
    }
    const arch = deps?.arch ?? node_os_1.default.arch();
    const totalMemBytes = deps?.totalMemBytes ?? node_os_1.default.totalmem();
    const isArmHost = arch === "arm" || arch === "arm64";
    const isLowMemoryLinux = platform === "linux" && totalMemBytes > 0 && totalMemBytes <= 8 * 1024 ** 3;
    const isStartupTuneTarget = platform === "linux" && (isArmHost || isLowMemoryLinux);
    if (!isStartupTuneTarget) {
        return;
    }
    const noteFn = deps?.noteFn ?? note_js_1.note;
    const compileCache = (0, string_coerce_js_1.normalizeOptionalString)(env.NODE_COMPILE_CACHE) ?? "";
    const disableCompileCache = (0, string_coerce_js_1.normalizeOptionalString)(env.NODE_DISABLE_COMPILE_CACHE) ?? "";
    const noRespawn = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_NO_RESPAWN) ?? "";
    const lines = [];
    if (!compileCache) {
        lines.push("- NODE_COMPILE_CACHE is not set; repeated CLI runs can be slower on small hosts (Pi/VM).");
    }
    else if (isTmpCompileCachePath(compileCache)) {
        lines.push("- NODE_COMPILE_CACHE points to /tmp; use /var/tmp so cache survives reboots and warms startup reliably.");
    }
    if (isTruthyEnvValue(disableCompileCache)) {
        lines.push("- NODE_DISABLE_COMPILE_CACHE is set; startup compile cache is disabled.");
    }
    if (noRespawn !== "1") {
        lines.push("- OPENCLAW_NO_RESPAWN is not set to 1; set it to avoid extra startup overhead from self-respawn.");
    }
    if (lines.length === 0) {
        return;
    }
    const suggestions = [
        "- Suggested env for low-power hosts:",
        "  export NODE_COMPILE_CACHE=/var/tmp/openclaw-compile-cache",
        "  mkdir -p /var/tmp/openclaw-compile-cache",
        "  export OPENCLAW_NO_RESPAWN=1",
        isTruthyEnvValue(disableCompileCache) ? "  unset NODE_DISABLE_COMPILE_CACHE" : undefined,
    ].filter((line) => Boolean(line));
    noteFn([...lines, ...suggestions].join("\n"), "Startup optimization");
}
