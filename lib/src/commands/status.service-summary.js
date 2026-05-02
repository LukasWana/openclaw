"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readServiceStatusSummary = readServiceStatusSummary;
const service_js_1 = require("../daemon/service.js");
async function readServiceStatusSummary(service, fallbackLabel) {
    try {
        const state = await (0, service_js_1.readGatewayServiceState)(service, { env: process.env });
        const managedByOpenClaw = state.installed;
        const externallyManaged = !managedByOpenClaw && state.running;
        const installed = managedByOpenClaw || externallyManaged;
        const loadedText = externallyManaged
            ? "running (externally managed)"
            : state.loaded
                ? service.loadedText
                : service.notLoadedText;
        return {
            label: service.label,
            installed,
            loaded: state.loaded,
            managedByOpenClaw,
            externallyManaged,
            loadedText,
            runtime: state.runtime,
        };
    }
    catch {
        return {
            label: fallbackLabel,
            installed: null,
            loaded: false,
            managedByOpenClaw: false,
            externallyManaged: false,
            loadedText: "unknown",
            runtime: undefined,
        };
    }
}
