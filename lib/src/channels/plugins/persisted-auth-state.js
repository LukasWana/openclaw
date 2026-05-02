"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelIdsWithPersistedAuthState = listBundledChannelIdsWithPersistedAuthState;
exports.hasBundledChannelPersistedAuthState = hasBundledChannelPersistedAuthState;
const package_state_probes_js_1 = require("./package-state-probes.js");
function listBundledChannelIdsWithPersistedAuthState() {
    return (0, package_state_probes_js_1.listBundledChannelIdsForPackageState)("persistedAuthState");
}
function hasBundledChannelPersistedAuthState(params) {
    return (0, package_state_probes_js_1.hasBundledChannelPackageState)({
        metadataKey: "persistedAuthState",
        channelId: params.channelId,
        cfg: params.cfg,
        env: params.env,
    });
}
