"use strict";
/**
 * Utility for checking AbortSignal state and throwing a standard AbortError.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.throwIfAborted = throwIfAborted;
/**
 * Throws an AbortError if the given signal has been aborted.
 * Use at async checkpoints to support cancellation.
 */
function throwIfAborted(abortSignal) {
    if (abortSignal?.aborted) {
        const err = new Error("Operation aborted");
        err.name = "AbortError";
        throw err;
    }
}
