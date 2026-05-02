"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionKeyForRun = resolveSessionKeyForRun;
exports.resetResolvedSessionKeyForRunCacheForTest = resetResolvedSessionKeyForRunCacheForTest;
const config_js_1 = require("../config/config.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_id_resolution_js_1 = require("../sessions/session-id-resolution.js");
const session_utils_js_1 = require("./session-utils.js");
const RUN_LOOKUP_CACHE_LIMIT = 256;
const RUN_LOOKUP_MISS_TTL_MS = 1000;
const resolvedSessionKeyByRunId = new Map();
function setResolvedSessionKeyCache(runId, sessionKey) {
    if (!runId) {
        return;
    }
    if (!resolvedSessionKeyByRunId.has(runId) &&
        resolvedSessionKeyByRunId.size >= RUN_LOOKUP_CACHE_LIMIT) {
        const oldest = resolvedSessionKeyByRunId.keys().next().value;
        if (oldest) {
            resolvedSessionKeyByRunId.delete(oldest);
        }
    }
    resolvedSessionKeyByRunId.set(runId, {
        sessionKey,
        expiresAt: sessionKey === null ? Date.now() + RUN_LOOKUP_MISS_TTL_MS : null,
    });
}
function resolveSessionKeyForRun(runId) {
    const cached = (0, agent_events_js_1.getAgentRunContext)(runId)?.sessionKey;
    if (cached) {
        return cached;
    }
    const cachedLookup = resolvedSessionKeyByRunId.get(runId);
    if (cachedLookup !== undefined) {
        if (cachedLookup.sessionKey !== null) {
            return cachedLookup.sessionKey;
        }
        if ((cachedLookup.expiresAt ?? 0) > Date.now()) {
            return undefined;
        }
        resolvedSessionKeyByRunId.delete(runId);
    }
    const cfg = (0, config_js_1.loadConfig)();
    const { store } = (0, session_utils_js_1.loadCombinedSessionStoreForGateway)(cfg);
    const matches = Object.entries(store).filter((entry) => entry[1]?.sessionId === runId);
    const storeKey = (0, session_id_resolution_js_1.resolvePreferredSessionKeyForSessionIdMatches)(matches, runId);
    if (storeKey) {
        const sessionKey = (0, session_key_js_1.toAgentRequestSessionKey)(storeKey) ?? storeKey;
        (0, agent_events_js_1.registerAgentRunContext)(runId, { sessionKey });
        setResolvedSessionKeyCache(runId, sessionKey);
        return sessionKey;
    }
    setResolvedSessionKeyCache(runId, null);
    return undefined;
}
function resetResolvedSessionKeyForRunCacheForTest() {
    resolvedSessionKeyByRunId.clear();
}
