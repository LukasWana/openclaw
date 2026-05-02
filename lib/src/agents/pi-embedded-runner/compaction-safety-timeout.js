"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EMBEDDED_COMPACTION_TIMEOUT_MS = void 0;
exports.resolveCompactionTimeoutMs = resolveCompactionTimeoutMs;
exports.compactWithSafetyTimeout = compactWithSafetyTimeout;
const with_timeout_js_1 = require("../../node-host/with-timeout.js");
exports.EMBEDDED_COMPACTION_TIMEOUT_MS = 900000;
const MAX_SAFE_TIMEOUT_MS = 2147000000;
function createAbortError(signal) {
    const reason = "reason" in signal ? signal.reason : undefined;
    if (reason instanceof Error) {
        return reason;
    }
    const err = reason ? new Error("aborted", { cause: reason }) : new Error("aborted");
    err.name = "AbortError";
    return err;
}
function resolveCompactionTimeoutMs(cfg) {
    const raw = cfg?.agents?.defaults?.compaction?.timeoutSeconds;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.min(Math.floor(raw) * 1000, MAX_SAFE_TIMEOUT_MS);
    }
    return exports.EMBEDDED_COMPACTION_TIMEOUT_MS;
}
async function compactWithSafetyTimeout(compact, timeoutMs = exports.EMBEDDED_COMPACTION_TIMEOUT_MS, opts) {
    let canceled = false;
    const cancel = () => {
        if (canceled) {
            return;
        }
        canceled = true;
        try {
            opts?.onCancel?.();
        }
        catch {
            // Best-effort cancellation hook. Keep the timeout/abort path intact even
            // if the underlying compaction cancel operation throws.
        }
    };
    return await (0, with_timeout_js_1.withTimeout)(async (timeoutSignal) => {
        let timeoutListener;
        let externalAbortListener;
        let externalAbortPromise;
        const abortSignal = opts?.abortSignal;
        if (timeoutSignal) {
            timeoutListener = () => {
                cancel();
            };
            timeoutSignal.addEventListener("abort", timeoutListener, { once: true });
        }
        if (abortSignal) {
            if (abortSignal.aborted) {
                cancel();
                throw createAbortError(abortSignal);
            }
            externalAbortPromise = new Promise((_, reject) => {
                externalAbortListener = () => {
                    cancel();
                    reject(createAbortError(abortSignal));
                };
                abortSignal.addEventListener("abort", externalAbortListener, { once: true });
            });
        }
        try {
            if (externalAbortPromise) {
                return await Promise.race([compact(), externalAbortPromise]);
            }
            return await compact();
        }
        finally {
            if (timeoutListener) {
                timeoutSignal?.removeEventListener("abort", timeoutListener);
            }
            if (externalAbortListener) {
                abortSignal?.removeEventListener("abort", externalAbortListener);
            }
        }
    }, timeoutMs, "Compaction");
}
