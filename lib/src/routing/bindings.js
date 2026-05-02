"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBindings = listBindings;
exports.listBoundAccountIds = listBoundAccountIds;
exports.resolveDefaultAgentBoundAccountId = resolveDefaultAgentBoundAccountId;
exports.buildChannelAccountBindings = buildChannelAccountBindings;
exports.resolvePreferredAccountId = resolvePreferredAccountId;
const agent_scope_js_1 = require("../agents/agent-scope.js");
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
function listBindings(cfg) {
    return (0, bindings_js_1.listRouteBindings)(cfg);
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
function listBoundAccountIds(cfg, channelId) {
    const normalizedChannel = normalizeBindingChannelId(channelId);
    if (!normalizedChannel) {
        return [];
    }
    const ids = new Set();
    for (const binding of listBindings(cfg)) {
        const resolved = resolveNormalizedBindingMatch(binding);
        if (!resolved || resolved.channelId !== normalizedChannel) {
            continue;
        }
        ids.add(resolved.accountId);
    }
    return Array.from(ids).toSorted((a, b) => a.localeCompare(b));
}
function resolveDefaultAgentBoundAccountId(cfg, channelId) {
    const normalizedChannel = normalizeBindingChannelId(channelId);
    if (!normalizedChannel) {
        return null;
    }
    const defaultAgentId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    for (const binding of listBindings(cfg)) {
        const resolved = resolveNormalizedBindingMatch(binding);
        if (!resolved ||
            resolved.channelId !== normalizedChannel ||
            resolved.agentId !== defaultAgentId) {
            continue;
        }
        return resolved.accountId;
    }
    return null;
}
function buildChannelAccountBindings(cfg) {
    const map = new Map();
    for (const binding of listBindings(cfg)) {
        const resolved = resolveNormalizedBindingMatch(binding);
        if (!resolved) {
            continue;
        }
        const byAgent = map.get(resolved.channelId) ?? new Map();
        const list = byAgent.get(resolved.agentId) ?? [];
        if (!list.includes(resolved.accountId)) {
            list.push(resolved.accountId);
        }
        byAgent.set(resolved.agentId, list);
        map.set(resolved.channelId, byAgent);
    }
    return map;
}
function resolvePreferredAccountId(params) {
    if (params.boundAccounts.length > 0) {
        return params.boundAccounts[0];
    }
    return params.defaultAccountId;
}
