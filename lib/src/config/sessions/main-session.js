"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentIdFromSessionKey = void 0;
exports.resolveMainSessionKey = resolveMainSessionKey;
exports.resolveAgentMainSessionKey = resolveAgentMainSessionKey;
exports.resolveExplicitAgentSessionKey = resolveExplicitAgentSessionKey;
exports.canonicalizeMainSessionAlias = canonicalizeMainSessionAlias;
const session_key_js_1 = require("../../routing/session-key.js");
Object.defineProperty(exports, "resolveAgentIdFromSessionKey", { enumerable: true, get: function () { return session_key_js_1.resolveAgentIdFromSessionKey; } });
const FALLBACK_DEFAULT_AGENT_ID = "main";
function buildMainSessionKey(agentId, mainKey) {
    return `agent:${(0, session_key_js_1.normalizeAgentId)(agentId)}:${(0, session_key_js_1.normalizeMainKey)(mainKey)}`;
}
function resolveMainSessionKey(cfg) {
    if (cfg?.session?.scope === "global") {
        return "global";
    }
    const agents = cfg?.agents?.list ?? [];
    const defaultAgentId = agents.find((agent) => agent?.default)?.id ?? agents[0]?.id ?? FALLBACK_DEFAULT_AGENT_ID;
    return buildMainSessionKey(defaultAgentId, cfg?.session?.mainKey);
}
function resolveAgentMainSessionKey(params) {
    return buildMainSessionKey(params.agentId, params.cfg?.session?.mainKey);
}
function resolveExplicitAgentSessionKey(params) {
    const agentId = params.agentId?.trim();
    if (!agentId) {
        return undefined;
    }
    return resolveAgentMainSessionKey({ cfg: params.cfg, agentId });
}
function canonicalizeMainSessionAlias(params) {
    const raw = params.sessionKey.trim();
    if (!raw) {
        return raw;
    }
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    const mainKey = (0, session_key_js_1.normalizeMainKey)(params.cfg?.session?.mainKey);
    const agentMainSessionKey = buildMainSessionKey(agentId, mainKey);
    const agentMainAliasKey = buildMainSessionKey(agentId, "main");
    // Also recognize legacy keys built with the hardcoded DEFAULT_AGENT_ID ("main")
    // when the configured agent differs. resolveSessionKey() historically used
    // DEFAULT_AGENT_ID="main" for all write paths, producing "agent:main:<mainKey>"
    // even when the configured agent is e.g. "ops". See #29683.
    const legacyMainKey = buildMainSessionKey(FALLBACK_DEFAULT_AGENT_ID, mainKey);
    const legacyMainAliasKey = buildMainSessionKey(FALLBACK_DEFAULT_AGENT_ID, "main");
    const isMainAlias = raw === "main" ||
        raw === mainKey ||
        raw === agentMainSessionKey ||
        raw === agentMainAliasKey ||
        raw === legacyMainKey ||
        raw === legacyMainAliasKey;
    if (params.cfg?.session?.scope === "global" && isMainAlias) {
        return "global";
    }
    if (isMainAlias) {
        return agentMainSessionKey;
    }
    return raw;
}
