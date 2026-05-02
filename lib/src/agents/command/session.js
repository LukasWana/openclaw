"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStoredSessionKeyForSessionId = resolveStoredSessionKeyForSessionId;
exports.resolveSessionKeyForRequest = resolveSessionKeyForRequest;
exports.resolveSession = resolveSession;
const node_crypto_1 = __importDefault(require("node:crypto"));
const thinking_js_1 = require("../../auto-reply/thinking.js");
const main_session_js_1 = require("../../config/sessions/main-session.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const reset_policy_js_1 = require("../../config/sessions/reset-policy.js");
const reset_js_1 = require("../../config/sessions/reset.js");
const session_key_js_1 = require("../../config/sessions/session-key.js");
const store_load_js_1 = require("../../config/sessions/store-load.js");
const session_key_js_2 = require("../../routing/session-key.js");
const session_id_resolution_js_1 = require("../../sessions/session-id-resolution.js");
const agent_scope_js_1 = require("../agent-scope.js");
const bootstrap_cache_js_1 = require("../bootstrap-cache.js");
function buildExplicitSessionIdSessionKey(params) {
    return `agent:${(0, session_key_js_2.normalizeAgentId)(params.agentId)}:explicit:${params.sessionId.trim()}`;
}
function collectSessionIdMatchesForRequest(opts) {
    const matches = [];
    const primaryStoreMatches = [];
    const storeByKey = new Map();
    const addMatches = (candidateStore, candidateStorePath, options) => {
        for (const [candidateKey, candidateEntry] of Object.entries(candidateStore)) {
            if (candidateEntry?.sessionId !== opts.sessionId) {
                continue;
            }
            matches.push([candidateKey, candidateEntry]);
            if (options?.primary) {
                primaryStoreMatches.push([candidateKey, candidateEntry]);
            }
            storeByKey.set(candidateKey, {
                sessionKey: candidateKey,
                sessionStore: candidateStore,
                storePath: candidateStorePath,
            });
        }
    };
    addMatches(opts.sessionStore, opts.storePath, { primary: true });
    for (const agentId of (0, agent_scope_js_1.listAgentIds)(opts.cfg)) {
        if (agentId === opts.storeAgentId) {
            continue;
        }
        const candidateStorePath = (0, paths_js_1.resolveStorePath)(opts.cfg.session?.store, { agentId });
        addMatches((0, store_load_js_1.loadSessionStore)(candidateStorePath), candidateStorePath);
    }
    return { matches, primaryStoreMatches, storeByKey };
}
/**
 * Resolve an existing stored session key for a session id from a specific agent store.
 * This scopes the lookup to the target store without implicitly converting `agentId`
 * into that agent's main session key.
 */
function resolveStoredSessionKeyForSessionId(opts) {
    const sessionId = opts.sessionId.trim();
    const storeAgentId = opts.agentId?.trim() ? (0, session_key_js_2.normalizeAgentId)(opts.agentId) : undefined;
    const storePath = (0, paths_js_1.resolveStorePath)(opts.cfg.session?.store, {
        agentId: storeAgentId,
    });
    const sessionStore = (0, store_load_js_1.loadSessionStore)(storePath);
    if (!sessionId) {
        return { sessionKey: undefined, sessionStore, storePath };
    }
    const selection = (0, session_id_resolution_js_1.resolveSessionIdMatchSelection)(Object.entries(sessionStore).filter(([, entry]) => entry?.sessionId === sessionId), sessionId);
    return {
        sessionKey: selection.kind === "selected" ? selection.sessionKey : undefined,
        sessionStore,
        storePath,
    };
}
function resolveSessionKeyForRequest(opts) {
    const sessionCfg = opts.cfg.session;
    const scope = sessionCfg?.scope ?? "per-sender";
    const mainKey = (0, session_key_js_2.normalizeMainKey)(sessionCfg?.mainKey);
    const explicitSessionKey = opts.sessionKey?.trim() ||
        (0, main_session_js_1.resolveExplicitAgentSessionKey)({
            cfg: opts.cfg,
            agentId: opts.agentId,
        });
    const storeAgentId = (0, main_session_js_1.resolveAgentIdFromSessionKey)(explicitSessionKey);
    const storePath = (0, paths_js_1.resolveStorePath)(sessionCfg?.store, {
        agentId: storeAgentId,
    });
    const sessionStore = (0, store_load_js_1.loadSessionStore)(storePath);
    const ctx = opts.to?.trim() ? { From: opts.to } : undefined;
    let sessionKey = explicitSessionKey ?? (ctx ? (0, session_key_js_1.resolveSessionKey)(scope, ctx, mainKey) : undefined);
    // If a session id was provided, prefer to re-use its existing entry (by id) even when no key was
    // derived. When duplicates exist across agent stores, pick the same deterministic best match used
    // by the shared gateway/session resolver helpers instead of whichever store happens to be scanned
    // first.
    if (opts.sessionId &&
        !explicitSessionKey &&
        (!sessionKey || sessionStore[sessionKey]?.sessionId !== opts.sessionId)) {
        const { matches, primaryStoreMatches, storeByKey } = collectSessionIdMatchesForRequest({
            cfg: opts.cfg,
            sessionStore,
            storePath,
            storeAgentId,
            sessionId: opts.sessionId,
        });
        const preferredSelection = (0, session_id_resolution_js_1.resolveSessionIdMatchSelection)(matches, opts.sessionId);
        const currentStoreSelection = preferredSelection.kind === "selected"
            ? preferredSelection
            : (0, session_id_resolution_js_1.resolveSessionIdMatchSelection)(primaryStoreMatches, opts.sessionId);
        if (currentStoreSelection.kind === "selected") {
            const preferred = storeByKey.get(currentStoreSelection.sessionKey);
            if (preferred) {
                return preferred;
            }
            sessionKey = currentStoreSelection.sessionKey;
        }
    }
    if (opts.sessionId && !sessionKey) {
        sessionKey = buildExplicitSessionIdSessionKey({
            sessionId: opts.sessionId,
            agentId: opts.agentId,
        });
    }
    return { sessionKey, sessionStore, storePath };
}
function resolveSession(opts) {
    const sessionCfg = opts.cfg.session;
    const { sessionKey, sessionStore, storePath } = resolveSessionKeyForRequest({
        cfg: opts.cfg,
        to: opts.to,
        sessionId: opts.sessionId,
        sessionKey: opts.sessionKey,
        agentId: opts.agentId,
    });
    const now = Date.now();
    const sessionEntry = sessionKey ? sessionStore[sessionKey] : undefined;
    const resetType = (0, reset_js_1.resolveSessionResetType)({ sessionKey });
    const channelReset = (0, reset_js_1.resolveChannelResetConfig)({
        sessionCfg,
        channel: sessionEntry?.lastChannel ?? sessionEntry?.channel ?? sessionEntry?.origin?.provider,
    });
    const resetPolicy = (0, reset_policy_js_1.resolveSessionResetPolicy)({
        sessionCfg,
        resetType,
        resetOverride: channelReset,
    });
    const fresh = sessionEntry
        ? (0, reset_policy_js_1.evaluateSessionFreshness)({ updatedAt: sessionEntry.updatedAt, now, policy: resetPolicy })
            .fresh
        : false;
    const sessionId = opts.sessionId?.trim() || (fresh ? sessionEntry?.sessionId : undefined) || node_crypto_1.default.randomUUID();
    const isNewSession = !fresh && !opts.sessionId;
    (0, bootstrap_cache_js_1.clearBootstrapSnapshotOnSessionRollover)({
        sessionKey,
        previousSessionId: isNewSession ? sessionEntry?.sessionId : undefined,
    });
    const persistedThinking = fresh && sessionEntry?.thinkingLevel
        ? (0, thinking_js_1.normalizeThinkLevel)(sessionEntry.thinkingLevel)
        : undefined;
    const persistedVerbose = fresh && sessionEntry?.verboseLevel
        ? (0, thinking_js_1.normalizeVerboseLevel)(sessionEntry.verboseLevel)
        : undefined;
    return {
        sessionId,
        sessionKey,
        sessionEntry,
        sessionStore,
        storePath,
        isNewSession,
        persistedThinking,
        persistedVerbose,
    };
}
