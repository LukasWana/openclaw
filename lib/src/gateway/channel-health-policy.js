"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CHANNEL_CONNECT_GRACE_MS = exports.DEFAULT_CHANNEL_STALE_EVENT_THRESHOLD_MS = void 0;
exports.evaluateChannelHealth = evaluateChannelHealth;
exports.resolveChannelRestartReason = resolveChannelRestartReason;
function isManagedAccount(snapshot) {
    return snapshot.enabled !== false && snapshot.configured !== false;
}
const BUSY_ACTIVITY_STALE_THRESHOLD_MS = 25 * 60000;
// Keep these shared between the background health monitor and on-demand readiness
// probes so both surfaces evaluate channel lifecycle windows consistently.
exports.DEFAULT_CHANNEL_STALE_EVENT_THRESHOLD_MS = 30 * 60000;
exports.DEFAULT_CHANNEL_CONNECT_GRACE_MS = 120000;
function evaluateChannelHealth(snapshot, policy) {
    if (!isManagedAccount(snapshot)) {
        return { healthy: true, reason: "unmanaged" };
    }
    if (!snapshot.running) {
        return { healthy: false, reason: "not-running" };
    }
    const activeRuns = typeof snapshot.activeRuns === "number" && Number.isFinite(snapshot.activeRuns)
        ? Math.max(0, Math.trunc(snapshot.activeRuns))
        : 0;
    const isBusy = snapshot.busy === true || activeRuns > 0;
    const lastStartAt = typeof snapshot.lastStartAt === "number" && Number.isFinite(snapshot.lastStartAt)
        ? snapshot.lastStartAt
        : null;
    const lastRunActivityAt = typeof snapshot.lastRunActivityAt === "number" && Number.isFinite(snapshot.lastRunActivityAt)
        ? snapshot.lastRunActivityAt
        : null;
    const busyStateInitializedForLifecycle = lastStartAt == null || (lastRunActivityAt != null && lastRunActivityAt >= lastStartAt);
    // Runtime snapshots are patch-merged, so a restarted lifecycle can temporarily
    // inherit stale busy fields from the previous instance. Ignore busy short-circuit
    // until run activity is known to belong to the current lifecycle.
    if (isBusy) {
        if (!busyStateInitializedForLifecycle) {
            // Fall through to normal startup/disconnect checks below.
        }
        else {
            const runActivityAge = lastRunActivityAt == null
                ? Number.POSITIVE_INFINITY
                : Math.max(0, policy.now - lastRunActivityAt);
            if (runActivityAge < BUSY_ACTIVITY_STALE_THRESHOLD_MS) {
                return { healthy: true, reason: "busy" };
            }
            return { healthy: false, reason: "stuck" };
        }
    }
    if (snapshot.lastStartAt != null) {
        const upDuration = policy.now - snapshot.lastStartAt;
        if (upDuration < policy.channelConnectGraceMs) {
            return { healthy: true, reason: "startup-connect-grace" };
        }
    }
    if (snapshot.connected === false) {
        return { healthy: false, reason: "disconnected" };
    }
    // Skip stale-socket checks for channels that declare this health policy and
    // any channel explicitly operating in webhook mode. In these cases, there is
    // no persistent outgoing socket that can go half-dead, so the lack of
    // incoming events does not necessarily indicate a connection failure.
    if (policy.skipStaleSocketCheck !== true &&
        snapshot.mode !== "webhook" &&
        snapshot.connected === true &&
        snapshot.lastEventAt != null) {
        if (lastStartAt != null && snapshot.lastEventAt < lastStartAt) {
            const lifecycleEventGap = Math.max(0, policy.now - lastStartAt);
            if (lifecycleEventGap <= policy.staleEventThresholdMs) {
                return { healthy: true, reason: "healthy" };
            }
            return { healthy: false, reason: "stale-socket" };
        }
        const eventAge = policy.now - snapshot.lastEventAt;
        if (eventAge > policy.staleEventThresholdMs) {
            return { healthy: false, reason: "stale-socket" };
        }
    }
    return { healthy: true, reason: "healthy" };
}
function resolveChannelRestartReason(snapshot, evaluation) {
    if (evaluation.reason === "stale-socket") {
        return "stale-socket";
    }
    if (evaluation.reason === "not-running") {
        return snapshot.reconnectAttempts && snapshot.reconnectAttempts >= 10 ? "gave-up" : "stopped";
    }
    if (evaluation.reason === "disconnected") {
        return "disconnected";
    }
    return "stuck";
}
