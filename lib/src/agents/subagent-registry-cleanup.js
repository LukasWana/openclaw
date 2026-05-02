"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCleanupCompletionReason = resolveCleanupCompletionReason;
exports.resolveDeferredCleanupDecision = resolveDeferredCleanupDecision;
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
function resolveCleanupCompletionReason(entry) {
    return entry.endedReason ?? subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE;
}
function resolveEndedAgoMs(entry, now) {
    return typeof entry.endedAt === "number" ? now - entry.endedAt : 0;
}
function resolveDeferredCleanupDecision(params) {
    const endedAgo = resolveEndedAgoMs(params.entry, params.now);
    const isCompletionMessageFlow = params.entry.expectsCompletionMessage === true;
    const completionHardExpiryExceeded = isCompletionMessageFlow && endedAgo > params.announceCompletionHardExpiryMs;
    if (isCompletionMessageFlow && params.activeDescendantRuns > 0) {
        if (completionHardExpiryExceeded) {
            return { kind: "give-up", reason: "expiry" };
        }
        return { kind: "defer-descendants", delayMs: params.deferDescendantDelayMs };
    }
    const retryCount = (params.entry.announceRetryCount ?? 0) + 1;
    const expiryExceeded = isCompletionMessageFlow
        ? completionHardExpiryExceeded
        : endedAgo > params.announceExpiryMs;
    if (retryCount >= params.maxAnnounceRetryCount || expiryExceeded) {
        return {
            kind: "give-up",
            reason: retryCount >= params.maxAnnounceRetryCount ? "retry-limit" : "expiry",
            retryCount,
        };
    }
    return {
        kind: "retry",
        retryCount,
        resumeDelayMs: params.resolveAnnounceRetryDelayMs(retryCount),
    };
}
