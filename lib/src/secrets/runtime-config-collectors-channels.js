"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectChannelConfigAssignments = collectChannelConfigAssignments;
const bootstrap_registry_js_1 = require("../channels/plugins/bootstrap-registry.js");
const channel_contract_api_js_1 = require("./channel-contract-api.js");
function collectChannelConfigAssignments(params) {
    const channelIds = Object.keys(params.config.channels ?? {});
    if (channelIds.length === 0) {
        return;
    }
    for (const channelId of channelIds) {
        const contract = (0, channel_contract_api_js_1.loadBundledChannelSecretContractApi)(channelId);
        const collectRuntimeConfigAssignments = contract?.collectRuntimeConfigAssignments ??
            (0, bootstrap_registry_js_1.getBootstrapChannelSecrets)(channelId)?.collectRuntimeConfigAssignments;
        collectRuntimeConfigAssignments?.(params);
    }
}
