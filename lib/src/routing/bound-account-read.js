"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveFirstBoundAccountId = resolveFirstBoundAccountId;
const ids_js_1 = require("../channels/ids.js");
const bindings_js_1 = require("../config/bindings.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const session_key_js_1 = require("./session-key.js");
function normalizeBindingChannelId(raw) {
    const normalized = (0, ids_js_1.normalizeChatChannelId)(raw);
    if (normalized) {
        return normalized;
    }
    const fallback = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    return fallback || null;
}
function resolveNormalizedBindingMatch(binding) {
    if (!binding || typeof binding !== "object") {
        return null;
    }
    const match = binding.match;
    if (!match || typeof match !== "object") {
        return null;
    }
    const channelId = normalizeBindingChannelId(match.channel);
    if (!channelId) {
        return null;
    }
    const accountId = typeof match.accountId === "string" ? match.accountId.trim() : "";
    if (!accountId || accountId === "*") {
        return null;
    }
    return {
        agentId: (0, session_key_js_1.normalizeAgentId)(binding.agentId),
        accountId: (0, session_key_js_1.normalizeAccountId)(accountId),
        channelId,
    };
}
function resolveFirstBoundAccountId(params) {
    const normalizedChannel = normalizeBindingChannelId(params.channelId);
    if (!normalizedChannel) {
        return undefined;
    }
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    for (const binding of (0, bindings_js_1.listRouteBindings)(params.cfg)) {
        const resolved = resolveNormalizedBindingMatch(binding);
        if (resolved &&
            resolved.channelId === normalizedChannel &&
            resolved.agentId === normalizedAgentId) {
            return resolved.accountId;
        }
    }
    return undefined;
}
