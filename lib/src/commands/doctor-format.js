"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatGatewayRuntimeSummary = formatGatewayRuntimeSummary;
exports.buildGatewayRuntimeHints = buildGatewayRuntimeHints;
const command_format_js_1 = require("../cli/command-format.js");
const constants_js_1 = require("../daemon/constants.js");
const container_context_js_1 = require("../daemon/container-context.js");
const runtime_format_js_1 = require("../daemon/runtime-format.js");
const runtime_hints_js_1 = require("../daemon/runtime-hints.js");
const systemd_hints_js_1 = require("../daemon/systemd-hints.js");
const systemd_unavailable_js_1 = require("../daemon/systemd-unavailable.js");
const wsl_js_1 = require("../infra/wsl.js");
const logging_js_1 = require("../logging.js");
function formatGatewayRuntimeSummary(runtime) {
    return (0, runtime_format_js_1.formatRuntimeStatus)(runtime);
}
function buildGatewayRuntimeHints(runtime, options = {}) {
    const hints = [];
    if (!runtime) {
        return hints;
    }
    const platform = options.platform ?? process.platform;
    const env = options.env ?? process.env;
    const container = Boolean((0, container_context_js_1.resolveDaemonContainerContext)(env));
    const fileLog = (() => {
        try {
            return (0, logging_js_1.getResolvedLoggerSettings)().file;
        }
        catch {
            return null;
        }
    })();
    if (platform === "linux" && (0, systemd_hints_js_1.isSystemdUnavailableDetail)(runtime.detail)) {
        hints.push(...(0, systemd_hints_js_1.renderSystemdUnavailableHints)({
            wsl: (0, wsl_js_1.isWSLEnv)(),
            kind: (0, systemd_unavailable_js_1.classifySystemdUnavailableDetail)(runtime.detail),
            container,
        }));
        if (fileLog) {
            hints.push(`File logs: ${fileLog}`);
        }
        return hints;
    }
    if (runtime.cachedLabel && platform === "darwin") {
        const label = (0, constants_js_1.resolveGatewayLaunchAgentLabel)(env.OPENCLAW_PROFILE);
        hints.push(`LaunchAgent label cached but plist missing. Clear with: launchctl bootout gui/$UID/${label}`);
        hints.push(`Then reinstall: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway install", env)}`);
    }
    if (runtime.missingUnit) {
        hints.push(`Service not installed. Run: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway install", env)}`);
        if (fileLog) {
            hints.push(`File logs: ${fileLog}`);
        }
        return hints;
    }
    if (runtime.status === "stopped") {
        hints.push("Service is loaded but not running (likely exited immediately).");
        if (fileLog) {
            hints.push(`File logs: ${fileLog}`);
        }
        hints.push(...(0, runtime_hints_js_1.buildPlatformRuntimeLogHints)({
            platform,
            env,
            systemdServiceName: (0, constants_js_1.resolveGatewaySystemdServiceName)(env.OPENCLAW_PROFILE),
            windowsTaskName: (0, constants_js_1.resolveGatewayWindowsTaskName)(env.OPENCLAW_PROFILE),
        }));
    }
    return hints;
}
