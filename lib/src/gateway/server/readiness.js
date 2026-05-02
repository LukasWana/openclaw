"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createReadinessChecker = createReadinessChecker;
const index_js_1 = require("../../channels/plugins/index.js");
const channel_health_policy_js_1 = require("../channel-health-policy.js");
const DEFAULT_READINESS_CACHE_TTL_MS = 1000;
function shouldIgnoreReadinessFailure(accountSnapshot, health) {
    if (health.reason === "unmanaged" || health.reason === "stale-socket") {
        return true;
    }
    // Channel restarts spend time in backoff with running=false before the next
    // lifecycle re-enters startup grace. Keep readiness green during that handoff
    // window, but still surface hard failures once restart attempts are exhausted.
    return health.reason === "not-running" && accountSnapshot.restartPending === true;
}
function createReadinessChecker(deps) {
    const { channelManager, startedAt } = deps;
    const cacheTtlMs = Math.max(0, deps.cacheTtlMs ?? DEFAULT_READINESS_CACHE_TTL_MS);
    let cachedAt = 0;
    let cachedState = null;
    return () => {
        const now = Date.now();
        const uptimeMs = now - startedAt;
        if (cachedState && now - cachedAt < cacheTtlMs) {
            return { ...cachedState, uptimeMs };
        }
        const snapshot = channelManager.getRuntimeSnapshot();
        const failing = [];
        for (const [channelId, accounts] of Object.entries(snapshot.channelAccounts)) {
            if (!accounts) {
                continue;
            }
            for (const accountSnapshot of Object.values(accounts)) {
                if (!accountSnapshot) {
                    continue;
                }
                const policy = {
                    now,
                    staleEventThresholdMs: channel_health_policy_js_1.DEFAULT_CHANNEL_STALE_EVENT_THRESHOLD_MS,
                    channelConnectGraceMs: channel_health_policy_js_1.DEFAULT_CHANNEL_CONNECT_GRACE_MS,
                    channelId,
                    skipStaleSocketCheck: (0, index_js_1.getChannelPlugin)(channelId)?.status?.skipStaleSocketHealthCheck,
                };
                const health = (0, channel_health_policy_js_1.evaluateChannelHealth)(accountSnapshot, policy);
                if (!health.healthy && !shouldIgnoreReadinessFailure(accountSnapshot, health)) {
                    failing.push(channelId);
                    break;
                }
            }
        }
        cachedAt = now;
        cachedState = { ready: failing.length === 0, failing };
        return { ...cachedState, uptimeMs };
    };
}
