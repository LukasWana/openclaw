"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveDaemonContainerContext = exports.parsePort = exports.formatRuntimeStatus = void 0;
exports.createDaemonInstallActionContext = createDaemonInstallActionContext;
exports.failIfNixDaemonInstallMode = failIfNixDaemonInstallMode;
exports.createCliStatusTextStyles = createCliStatusTextStyles;
exports.resolveRuntimeStatusColor = resolveRuntimeStatusColor;
exports.parsePortFromArgs = parsePortFromArgs;
exports.pickProbeHostForBind = pickProbeHostForBind;
exports.filterDaemonEnv = filterDaemonEnv;
exports.safeDaemonEnv = safeDaemonEnv;
exports.normalizeListenerAddress = normalizeListenerAddress;
exports.renderRuntimeHints = renderRuntimeHints;
exports.renderGatewayServiceStartHints = renderGatewayServiceStartHints;
exports.filterContainerGenericHints = filterContainerGenericHints;
const paths_js_1 = require("../../config/paths.js");
const constants_js_1 = require("../../daemon/constants.js");
const container_context_js_1 = require("../../daemon/container-context.js");
Object.defineProperty(exports, "resolveDaemonContainerContext", { enumerable: true, get: function () { return container_context_js_1.resolveDaemonContainerContext; } });
const runtime_format_js_1 = require("../../daemon/runtime-format.js");
Object.defineProperty(exports, "formatRuntimeStatus", { enumerable: true, get: function () { return runtime_format_js_1.formatRuntimeStatus; } });
const runtime_hints_js_1 = require("../../daemon/runtime-hints.js");
const theme_js_1 = require("../../terminal/theme.js");
const command_format_js_1 = require("../command-format.js");
const parse_port_js_1 = require("../shared/parse-port.js");
Object.defineProperty(exports, "parsePort", { enumerable: true, get: function () { return parse_port_js_1.parsePort; } });
const response_js_1 = require("./response.js");
function createDaemonInstallActionContext(jsonFlag) {
    const json = Boolean(jsonFlag);
    return {
        json,
        ...(0, response_js_1.createDaemonActionContext)({ action: "install", json }),
    };
}
function failIfNixDaemonInstallMode(fail, env = process.env) {
    if (!(0, paths_js_1.resolveIsNixMode)(env)) {
        return false;
    }
    fail("Nix mode detected; service install is disabled.");
    return true;
}
function createCliStatusTextStyles() {
    const rich = (0, theme_js_1.isRich)();
    return {
        rich,
        label: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, value),
        accent: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, value),
        infoText: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, value),
        okText: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.success, value),
        warnText: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, value),
        errorText: (value) => (0, theme_js_1.colorize)(rich, theme_js_1.theme.error, value),
    };
}
function resolveRuntimeStatusColor(status) {
    const runtimeStatus = status ?? "unknown";
    return runtimeStatus === "running"
        ? theme_js_1.theme.success
        : runtimeStatus === "stopped"
            ? theme_js_1.theme.error
            : runtimeStatus === "unknown"
                ? theme_js_1.theme.muted
                : theme_js_1.theme.warn;
}
function parsePortFromArgs(programArguments) {
    if (!programArguments?.length) {
        return null;
    }
    for (let i = 0; i < programArguments.length; i += 1) {
        const arg = programArguments[i];
        if (arg === "--port") {
            const next = programArguments[i + 1];
            const parsed = (0, parse_port_js_1.parsePort)(next);
            if (parsed) {
                return parsed;
            }
        }
        if (arg?.startsWith("--port=")) {
            const parsed = (0, parse_port_js_1.parsePort)(arg.split("=", 2)[1]);
            if (parsed) {
                return parsed;
            }
        }
    }
    return null;
}
function pickProbeHostForBind(bindMode, tailnetIPv4, customBindHost) {
    if (bindMode === "custom" && customBindHost?.trim()) {
        return customBindHost.trim();
    }
    if (bindMode === "tailnet") {
        return tailnetIPv4 ?? "127.0.0.1";
    }
    if (bindMode === "lan") {
        // Same as call.ts: self-connections should always target loopback.
        // bind=lan controls which interfaces the server listens on (0.0.0.0),
        // but co-located CLI probes should connect via 127.0.0.1.
        return "127.0.0.1";
    }
    return "127.0.0.1";
}
const SAFE_DAEMON_ENV_KEYS = [
    "OPENCLAW_PROFILE",
    "OPENCLAW_STATE_DIR",
    "OPENCLAW_CONFIG_PATH",
    "OPENCLAW_GATEWAY_PORT",
    "OPENCLAW_NIX_MODE",
];
function filterDaemonEnv(env) {
    if (!env) {
        return {};
    }
    const filtered = {};
    for (const key of SAFE_DAEMON_ENV_KEYS) {
        const value = env[key];
        if (!value?.trim()) {
            continue;
        }
        filtered[key] = value.trim();
    }
    return filtered;
}
function safeDaemonEnv(env) {
    const filtered = filterDaemonEnv(env);
    return Object.entries(filtered).map(([key, value]) => `${key}=${value}`);
}
function normalizeListenerAddress(raw) {
    let value = raw.trim();
    if (!value) {
        return value;
    }
    value = value.replace(/^TCP\s+/i, "");
    value = value.replace(/\s+\(LISTEN\)\s*$/i, "");
    return value.trim();
}
function renderRuntimeHints(runtime, env = process.env, logFile) {
    if (!runtime) {
        return [];
    }
    const hints = [];
    const fileLog = logFile ?? null;
    if (runtime.missingUnit) {
        hints.push(`Service not installed. Run: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway install", env)}`);
        if (fileLog) {
            hints.push(`File logs: ${fileLog}`);
        }
        return hints;
    }
    if (runtime.status === "stopped") {
        if (fileLog) {
            hints.push(`File logs: ${fileLog}`);
        }
        hints.push(...(0, runtime_hints_js_1.buildPlatformRuntimeLogHints)({
            env,
            systemdServiceName: (0, constants_js_1.resolveGatewaySystemdServiceName)(env.OPENCLAW_PROFILE),
            windowsTaskName: (0, constants_js_1.resolveGatewayWindowsTaskName)(env.OPENCLAW_PROFILE),
        }));
    }
    return hints;
}
function renderGatewayServiceStartHints(env = process.env) {
    const profile = env.OPENCLAW_PROFILE;
    const container = (0, container_context_js_1.resolveDaemonContainerContext)(env);
    const hints = (0, runtime_hints_js_1.buildPlatformServiceStartHints)({
        installCommand: (0, command_format_js_1.formatCliCommand)("openclaw gateway install", env),
        startCommand: (0, command_format_js_1.formatCliCommand)("openclaw gateway", env),
        launchAgentPlistPath: `~/Library/LaunchAgents/${(0, constants_js_1.resolveGatewayLaunchAgentLabel)(profile)}.plist`,
        systemdServiceName: (0, constants_js_1.resolveGatewaySystemdServiceName)(profile),
        windowsTaskName: (0, constants_js_1.resolveGatewayWindowsTaskName)(profile),
    });
    if (!container) {
        return hints;
    }
    return [`Restart the container or the service that manages it for ${container}.`];
}
function filterContainerGenericHints(hints, env = process.env) {
    if (!(0, container_context_js_1.resolveDaemonContainerContext)(env)) {
        return hints;
    }
    return hints.filter((hint) => !hint.includes("If you're in a container, run the gateway in the foreground instead of") &&
        !hint.includes("systemd user services are unavailable; install/enable systemd"));
}
