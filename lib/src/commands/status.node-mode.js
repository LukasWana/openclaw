"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNodeOnlyGatewayInfo = resolveNodeOnlyGatewayInfo;
const paths_js_1 = require("../config/paths.js");
const config_js_1 = require("../node-host/config.js");
function resolveNodeGatewayTarget(gateway) {
    return gateway?.host
        ? `${gateway.host}:${gateway.port ?? paths_js_1.DEFAULT_GATEWAY_PORT}`
        : "(gateway address unknown)";
}
function hasRunningRuntime(runtime) {
    return runtime?.status === "running" || typeof runtime?.pid === "number";
}
function isNodeServiceActive(node) {
    if (node.installed !== true) {
        return false;
    }
    if (node.externallyManaged === true) {
        return true;
    }
    if (node.loaded === true) {
        return true;
    }
    if (hasRunningRuntime(node.runtime)) {
        return true;
    }
    return typeof node.runtimeShort === "string" && node.runtimeShort.startsWith("running");
}
async function resolveNodeOnlyGatewayInfo(params) {
    if (params.daemon.installed !== false || !isNodeServiceActive(params.node)) {
        return null;
    }
    const gatewayTarget = resolveNodeGatewayTarget((await (0, config_js_1.loadNodeHostConfig)())?.gateway);
    return {
        gatewayTarget,
        gatewayValue: `node → ${gatewayTarget} · no local gateway`,
        connectionDetails: [
            "Node-only mode detected",
            "Local gateway: not expected on this machine",
            `Remote gateway target: ${gatewayTarget}`,
            "Inspect the remote gateway host for live channel and health details.",
        ].join("\n"),
    };
}
