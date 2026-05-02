"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronSession = resolveCronSession;
const node_crypto_1 = __importDefault(require("node:crypto"));
const bootstrap_cache_js_1 = require("../../agents/bootstrap-cache.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const reset_policy_js_1 = require("../../config/sessions/reset-policy.js");
const store_load_js_1 = require("../../config/sessions/store-load.js");
function resolveCronSession(params) {
    const sessionCfg = params.cfg.session;
    const storePath = (0, paths_js_1.resolveStorePath)(sessionCfg?.store, {
        agentId: params.agentId,
    });
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    const entry = store[params.sessionKey];
    // Check if we can reuse an existing session
    let sessionId;
    let isNewSession;
    let systemSent;
    if (!params.forceNew && entry?.sessionId) {
        // Evaluate freshness using the configured reset policy
        // Cron/webhook sessions use "direct" reset type (1:1 conversation style)
        const resetPolicy = (0, reset_policy_js_1.resolveSessionResetPolicy)({
            sessionCfg,
            resetType: "direct",
        });
        const freshness = (0, reset_policy_js_1.evaluateSessionFreshness)({
            updatedAt: entry.updatedAt,
            now: params.nowMs,
            policy: resetPolicy,
        });
        if (freshness.fresh) {
            // Reuse existing session
            sessionId = entry.sessionId;
            isNewSession = false;
            systemSent = entry.systemSent ?? false;
        }
        else {
            // Session expired, create new
            sessionId = node_crypto_1.default.randomUUID();
            isNewSession = true;
            systemSent = false;
        }
    }
    else {
        // No existing session or forced new
        sessionId = node_crypto_1.default.randomUUID();
        isNewSession = true;
        systemSent = false;
    }
    (0, bootstrap_cache_js_1.clearBootstrapSnapshotOnSessionRollover)({
        sessionKey: params.sessionKey,
        previousSessionId: isNewSession ? entry?.sessionId : undefined,
    });
    const sessionEntry = {
        // Preserve existing per-session overrides even when rolling to a new sessionId.
        ...entry,
        // Always update these core fields
        sessionId,
        updatedAt: params.nowMs,
        systemSent,
        // When starting a fresh session (forceNew / isolated), clear delivery routing
        // state inherited from prior sessions. Without this, lastThreadId leaks into
        // the new session and causes announce-mode cron deliveries to post as thread
        // replies instead of channel top-level messages.
        // deliveryContext must also be cleared because normalizeSessionEntryDelivery
        // repopulates lastThreadId from deliveryContext.threadId on store writes.
        ...(isNewSession && {
            lastChannel: undefined,
            lastTo: undefined,
            lastAccountId: undefined,
            lastThreadId: undefined,
            deliveryContext: undefined,
            sessionFile: undefined,
        }),
    };
    return { storePath, store, sessionEntry, systemSent, isNewSession };
}
