"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canonicalizeSessionKeyForAgent = canonicalizeSessionKeyForAgent;
exports.resolveSessionStoreKey = resolveSessionStoreKey;
exports.resolveSessionStoreAgentId = resolveSessionStoreAgentId;
exports.canonicalizeSpawnedByForAgent = canonicalizeSpawnedByForAgent;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const main_session_js_1 = require("../config/sessions/main-session.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function canonicalizeSessionKeyForAgent(agentId, key) {
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key);
    if (lowered === "global" || lowered === "unknown") {
        return lowered;
    }
    if (lowered.startsWith("agent:")) {
        return lowered;
    }
    return `agent:${(0, session_key_js_1.normalizeAgentId)(agentId)}:${lowered}`;
}
function resolveDefaultStoreAgentId(cfg) {
    return (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
}
function resolveSessionStoreKey(params) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey) ?? "";
    if (!raw) {
        return raw;
    }
    const rawLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (rawLower === "global" || rawLower === "unknown") {
        return rawLower;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(raw);
    if (parsed) {
        const agentId = (0, session_key_js_1.normalizeAgentId)(parsed.agentId);
        const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
        const canonical = (0, main_session_js_1.canonicalizeMainSessionAlias)({
            cfg: params.cfg,
            agentId,
            sessionKey: lowered,
        });
        if (canonical !== lowered) {
            return canonical;
        }
        return lowered;
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    const rawMainKey = (0, session_key_js_1.normalizeMainKey)(params.cfg.session?.mainKey);
    if (lowered === "main" || lowered === rawMainKey) {
        return (0, main_session_js_1.resolveMainSessionKey)(params.cfg);
    }
    const agentId = resolveDefaultStoreAgentId(params.cfg);
    return canonicalizeSessionKeyForAgent(agentId, lowered);
}
function resolveSessionStoreAgentId(cfg, canonicalKey) {
    if (canonicalKey === "global" || canonicalKey === "unknown") {
        return resolveDefaultStoreAgentId(cfg);
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(canonicalKey);
    if (parsed?.agentId) {
        return (0, session_key_js_1.normalizeAgentId)(parsed.agentId);
    }
    return resolveDefaultStoreAgentId(cfg);
}
function canonicalizeSpawnedByForAgent(cfg, agentId, spawnedBy) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(spawnedBy) ?? "";
    if (!raw) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (lower === "global" || lower === "unknown") {
        return lower;
    }
    let result;
    if (lower.startsWith("agent:")) {
        result = lower;
    }
    else {
        result = `agent:${(0, session_key_js_1.normalizeAgentId)(agentId)}:${lower}`;
    }
    // Resolve main-alias references (e.g. agent:ops:main -> configured main key).
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(result);
    const resolvedAgent = parsed?.agentId ? (0, session_key_js_1.normalizeAgentId)(parsed.agentId) : agentId;
    return (0, main_session_js_1.canonicalizeMainSessionAlias)({ cfg, agentId: resolvedAgent, sessionKey: result });
}
