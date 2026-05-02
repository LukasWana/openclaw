"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.summarizeDisplayNetworkError = summarizeDisplayNetworkError;
exports.fallbackBindHostForDisplay = fallbackBindHostForDisplay;
exports.pickBestEffortPrimaryLanIPv4 = pickBestEffortPrimaryLanIPv4;
exports.inspectBestEffortPrimaryTailnetIPv4 = inspectBestEffortPrimaryTailnetIPv4;
exports.resolveBestEffortGatewayBindHostForDisplay = resolveBestEffortGatewayBindHostForDisplay;
const net_js_1 = require("../gateway/net.js");
const tailnet_js_1 = require("./tailnet.js");
function summarizeDisplayNetworkError(error) {
    if (error instanceof Error) {
        const message = error.message.trim();
        if (message) {
            return message;
        }
    }
    return "network interface discovery failed";
}
function fallbackBindHostForDisplay(bindMode, customBindHost) {
    if (bindMode === "lan") {
        return "0.0.0.0";
    }
    if (bindMode === "custom") {
        return customBindHost?.trim() || "0.0.0.0";
    }
    return "127.0.0.1";
}
function pickBestEffortPrimaryLanIPv4() {
    try {
        return (0, net_js_1.pickPrimaryLanIPv4)();
    }
    catch {
        return undefined;
    }
}
function inspectBestEffortPrimaryTailnetIPv4(params) {
    try {
        return { tailnetIPv4: (0, tailnet_js_1.pickPrimaryTailnetIPv4)() };
    }
    catch (error) {
        const prefix = params?.warningPrefix?.trim();
        const warning = prefix ? `${prefix}: ${summarizeDisplayNetworkError(error)}.` : undefined;
        return { tailnetIPv4: undefined, ...(warning ? { warning } : {}) };
    }
}
async function resolveBestEffortGatewayBindHostForDisplay(params) {
    try {
        return {
            bindHost: await (0, net_js_1.resolveGatewayBindHost)(params.bindMode, params.customBindHost),
        };
    }
    catch (error) {
        const prefix = params.warningPrefix?.trim();
        const warning = prefix ? `${prefix}: ${summarizeDisplayNetworkError(error)}.` : undefined;
        return {
            bindHost: fallbackBindHostForDisplay(params.bindMode, params.customBindHost),
            ...(warning ? { warning } : {}),
        };
    }
}
