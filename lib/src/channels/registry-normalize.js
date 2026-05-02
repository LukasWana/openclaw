"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeChannelId = normalizeChannelId;
exports.normalizeAnyChannelId = normalizeAnyChannelId;
const runtime_channel_state_js_1 = require("../plugins/runtime-channel-state.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ids_js_1 = require("./ids.js");
function listRegisteredChannelPluginEntries() {
    const channelRegistry = (0, runtime_channel_state_js_1.getActivePluginChannelRegistryFromState)();
    if (channelRegistry?.channels && channelRegistry.channels.length > 0) {
        return channelRegistry.channels;
    }
    return [];
}
function normalizeChannelId(raw) {
    return (0, ids_js_1.normalizeChatChannelId)(raw);
}
function normalizeAnyChannelId(raw) {
    const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!key) {
        return null;
    }
    return (listRegisteredChannelPluginEntries().find((entry) => {
        const id = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.plugin.id ?? "") ?? "";
        if (id && id === key) {
            return true;
        }
        return (entry.plugin.meta?.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === key);
    })?.plugin.id ?? null);
}
