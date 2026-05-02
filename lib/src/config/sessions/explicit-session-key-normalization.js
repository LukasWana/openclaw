"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeExplicitSessionKey = normalizeExplicitSessionKey;
const index_js_1 = require("../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
function resolveExplicitSessionKeyNormalizerCandidates(sessionKey, ctx) {
    const normalizedProvider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Provider);
    const normalizedSurface = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Surface);
    const normalizedFrom = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.From);
    const candidates = new Set();
    const maybeAdd = (value) => {
        const normalized = (0, message_channel_js_1.normalizeMessageChannel)(value);
        if (normalized) {
            candidates.add(normalized);
        }
    };
    maybeAdd(normalizedSurface);
    maybeAdd(normalizedProvider);
    maybeAdd(normalizedFrom.split(":", 1)[0]);
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const pluginId = (0, message_channel_js_1.normalizeMessageChannel)(plugin.id);
        if (!pluginId) {
            continue;
        }
        if (sessionKey.startsWith(`${pluginId}:`) || sessionKey.includes(`:${pluginId}:`)) {
            candidates.add(pluginId);
        }
    }
    return [...candidates];
}
function normalizeExplicitSessionKey(sessionKey, ctx) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    for (const channelId of resolveExplicitSessionKeyNormalizerCandidates(normalized, ctx)) {
        const normalize = (0, index_js_1.getLoadedChannelPlugin)(channelId)?.messaging?.normalizeExplicitSessionKey;
        const next = normalize?.({ sessionKey: normalized, ctx });
        if (typeof next === "string" && next.trim()) {
            return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(next);
        }
    }
    return normalized;
}
