"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDaemonStatusSummary = getDaemonStatusSummary;
exports.getNodeDaemonStatusSummary = getNodeDaemonStatusSummary;
const node_service_js_1 = require("../daemon/node-service.js");
const service_js_1 = require("../daemon/service.js");
const status_format_js_1 = require("./status.format.js");
const status_service_summary_js_1 = require("./status.service-summary.js");
async function buildDaemonStatusSummary(serviceLabel) {
    const service = serviceLabel === "gateway" ? (0, service_js_1.resolveGatewayService)() : (0, node_service_js_1.resolveNodeService)();
    const fallbackLabel = serviceLabel === "gateway" ? "Daemon" : "Node";
    const summary = await (0, status_service_summary_js_1.readServiceStatusSummary)(service, fallbackLabel);
    return {
        label: summary.label,
        installed: summary.installed,
        loaded: summary.loaded,
        managedByOpenClaw: summary.managedByOpenClaw,
        externallyManaged: summary.externallyManaged,
        loadedText: summary.loadedText,
        runtime: summary.runtime,
        runtimeShort: (0, status_format_js_1.formatDaemonRuntimeShort)(summary.runtime),
    };
}
async function getDaemonStatusSummary() {
    return await buildDaemonStatusSummary("gateway");
}
async function getNodeDaemonStatusSummary() {
    return await buildDaemonStatusSummary("node");
}
