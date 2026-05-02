"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMessageChannel = normalizeMessageChannel;
exports.isDeliverableMessageChannel = isDeliverableMessageChannel;
exports.resolveMessageChannel = resolveMessageChannel;
const ids_js_1 = require("../channels/ids.js");
const registry_normalize_js_1 = require("../channels/registry-normalize.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_constants_js_1 = require("./message-channel-constants.js");
function normalizeMessageChannel(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return undefined;
    }
    if (normalized === message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL;
    }
    const builtIn = (0, ids_js_1.normalizeChatChannelId)(normalized);
    if (builtIn) {
        return builtIn;
    }
    return (0, registry_normalize_js_1.normalizeAnyChannelId)(normalized) ?? normalized;
}
function isDeliverableMessageChannel(value) {
    const normalized = normalizeMessageChannel(value);
    return (normalized !== undefined && normalized !== message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL && normalized === value);
}
function resolveMessageChannel(primary, fallback) {
    return normalizeMessageChannel(primary) ?? normalizeMessageChannel(fallback);
}
