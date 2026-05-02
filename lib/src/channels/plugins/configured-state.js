"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelIdsWithConfiguredState = listBundledChannelIdsWithConfiguredState;
exports.hasBundledChannelConfiguredState = hasBundledChannelConfiguredState;
const package_state_probes_js_1 = require("./package-state-probes.js");
function listBundledChannelIdsWithConfiguredState() {
    return (0, package_state_probes_js_1.listBundledChannelIdsForPackageState)("configuredState");
}
function hasBundledChannelConfiguredState(params) {
    return (0, package_state_probes_js_1.hasBundledChannelPackageState)({
        metadataKey: "configuredState",
        channelId: params.channelId,
        cfg: params.cfg,
        env: params.env,
    });
}
