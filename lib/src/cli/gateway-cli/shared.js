"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toOptionString = exports.parsePort = void 0;
exports.extractGatewayMiskeys = extractGatewayMiskeys;
exports.renderGatewayServiceStopHints = renderGatewayServiceStopHints;
exports.maybeExplainGatewayServiceStop = maybeExplainGatewayServiceStop;
const constants_js_1 = require("../../daemon/constants.js");
const service_js_1 = require("../../daemon/service.js");
const runtime_js_1 = require("../../runtime.js");
const command_format_js_1 = require("../command-format.js");
const parse_port_js_1 = require("../shared/parse-port.js");
Object.defineProperty(exports, "parsePort", { enumerable: true, get: function () { return parse_port_js_1.parsePort; } });
const toOptionString = (value) => {
    if (typeof value === "string") {
        return value;
    }
    if (typeof value === "number" || typeof value === "bigint") {
        return value.toString();
    }
    return undefined;
};
exports.toOptionString = toOptionString;
function extractGatewayMiskeys(parsed) {
    if (!parsed || typeof parsed !== "object") {
        return { hasGatewayToken: false, hasRemoteToken: false };
    }
    const gateway = parsed.gateway;
    if (!gateway || typeof gateway !== "object") {
        return { hasGatewayToken: false, hasRemoteToken: false };
    }
    const hasGatewayToken = "token" in gateway;
    const remote = gateway.remote;
    const hasRemoteToken = remote && typeof remote === "object" ? "token" in remote : false;
    return { hasGatewayToken, hasRemoteToken };
}
function renderGatewayServiceStopHints(env = process.env) {
    const profile = env.OPENCLAW_PROFILE;
    switch (process.platform) {
        case "darwin":
            return [
                `Tip: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}`,
                `Or: launchctl bootout gui/$UID/${(0, constants_js_1.resolveGatewayLaunchAgentLabel)(profile)}`,
            ];
        case "linux":
            return [
                `Tip: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}`,
                `Or: systemctl --user stop ${(0, constants_js_1.resolveGatewaySystemdServiceName)(profile)}.service`,
            ];
        case "win32":
            return [
                `Tip: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}`,
                `Or: schtasks /End /TN "${(0, constants_js_1.resolveGatewayWindowsTaskName)(profile)}"`,
            ];
        default:
            return [`Tip: ${(0, command_format_js_1.formatCliCommand)("openclaw gateway stop")}`];
    }
}
async function maybeExplainGatewayServiceStop() {
    const service = (0, service_js_1.resolveGatewayService)();
    let loaded = null;
    try {
        loaded = await service.isLoaded({ env: process.env });
    }
    catch {
        loaded = null;
    }
    if (loaded === false) {
        return;
    }
    runtime_js_1.defaultRuntime.error(loaded
        ? `Gateway service appears ${service.loadedText}. Stop it first.`
        : "Gateway service status unknown; if supervised, stop it first.");
    for (const hint of renderGatewayServiceStopHints()) {
        runtime_js_1.defaultRuntime.error(hint);
    }
}
