"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildEmbeddedSubscriptionParams = buildEmbeddedSubscriptionParams;
exports.cleanupEmbeddedAttemptResources = cleanupEmbeddedAttemptResources;
function buildEmbeddedSubscriptionParams(params) {
    return params;
}
async function cleanupEmbeddedAttemptResources(params) {
    try {
        try {
            params.removeToolResultContextGuard?.();
        }
        catch {
            /* best-effort */
        }
        try {
            await params.flushPendingToolResultsAfterIdle({
                agent: params.session?.agent,
                sessionManager: params.sessionManager,
                clearPendingOnTimeout: true,
            });
        }
        catch {
            /* best-effort */
        }
        try {
            params.session?.dispose();
        }
        catch {
            /* best-effort */
        }
        try {
            params.releaseWsSession(params.sessionId);
        }
        catch {
            /* best-effort */
        }
        try {
            await params.bundleLspRuntime?.dispose();
        }
        catch {
            /* best-effort */
        }
    }
    finally {
        await params.sessionLock.release();
    }
}
