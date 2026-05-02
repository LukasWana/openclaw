"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_LLM_IDLE_TIMEOUT_MS = void 0;
exports.resolveLlmIdleTimeoutMs = resolveLlmIdleTimeoutMs;
exports.streamWithIdleTimeout = streamWithIdleTimeout;
const agent_timeout_defaults_js_1 = require("../../../config/agent-timeout-defaults.js");
/**
 * Default idle timeout for LLM streaming responses in milliseconds.
 */
exports.DEFAULT_LLM_IDLE_TIMEOUT_MS = agent_timeout_defaults_js_1.DEFAULT_LLM_IDLE_TIMEOUT_SECONDS * 1000;
/**
 * Maximum safe timeout value (approximately 24.8 days).
 */
const MAX_SAFE_TIMEOUT_MS = 2147000000;
/**
 * Resolves the LLM idle timeout from configuration.
 * @returns Idle timeout in milliseconds, or 0 to disable
 */
function resolveLlmIdleTimeoutMs(params) {
    const clampTimeoutMs = (valueMs) => Math.min(Math.floor(valueMs), MAX_SAFE_TIMEOUT_MS);
    const raw = params?.cfg?.agents?.defaults?.llm?.idleTimeoutSeconds;
    // 0 means explicitly disabled (no timeout).
    if (raw === 0) {
        return 0;
    }
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return clampTimeoutMs(raw * 1000);
    }
    const runTimeoutMs = params?.runTimeoutMs;
    if (typeof runTimeoutMs === "number" && Number.isFinite(runTimeoutMs) && runTimeoutMs > 0) {
        if (runTimeoutMs >= MAX_SAFE_TIMEOUT_MS) {
            return 0;
        }
        return clampTimeoutMs(runTimeoutMs);
    }
    const agentTimeoutSeconds = params?.cfg?.agents?.defaults?.timeoutSeconds;
    if (typeof agentTimeoutSeconds === "number" &&
        Number.isFinite(agentTimeoutSeconds) &&
        agentTimeoutSeconds > 0) {
        return clampTimeoutMs(agentTimeoutSeconds * 1000);
    }
    if (params?.trigger === "cron") {
        return 0;
    }
    return exports.DEFAULT_LLM_IDLE_TIMEOUT_MS;
}
/**
 * Wraps a stream function with idle timeout detection.
 * If no token is received within the specified timeout, the request is aborted.
 *
 * @param baseFn - The base stream function to wrap
 * @param timeoutMs - Idle timeout in milliseconds
 * @param onIdleTimeout - Optional callback invoked when idle timeout triggers
 * @returns A wrapped stream function with idle timeout detection
 */
function streamWithIdleTimeout(baseFn, timeoutMs, onIdleTimeout) {
    return (model, context, options) => {
        const maybeStream = baseFn(model, context, options);
        const wrapStream = (stream) => {
            const originalAsyncIterator = stream[Symbol.asyncIterator].bind(stream);
            stream[Symbol.asyncIterator] =
                function () {
                    const iterator = originalAsyncIterator();
                    let idleTimer = null;
                    const createTimeoutPromise = () => {
                        return new Promise((_, reject) => {
                            idleTimer = setTimeout(() => {
                                const error = new Error(`LLM idle timeout (${Math.floor(timeoutMs / 1000)}s): no response from model`);
                                onIdleTimeout?.(error);
                                reject(error);
                            }, timeoutMs);
                        });
                    };
                    const clearTimer = () => {
                        if (idleTimer) {
                            clearTimeout(idleTimer);
                            idleTimer = null;
                        }
                    };
                    return {
                        async next() {
                            clearTimer();
                            try {
                                // Race between the actual next() and the timeout
                                const result = await Promise.race([iterator.next(), createTimeoutPromise()]);
                                if (result.done) {
                                    clearTimer();
                                    return result;
                                }
                                clearTimer();
                                return result;
                            }
                            catch (error) {
                                clearTimer();
                                throw error;
                            }
                        },
                        return() {
                            clearTimer();
                            return iterator.return?.() ?? Promise.resolve({ done: true, value: undefined });
                        },
                        throw(error) {
                            clearTimer();
                            return iterator.throw?.(error) ?? Promise.reject(error);
                        },
                    };
                };
            return stream;
        };
        if (maybeStream && typeof maybeStream === "object" && "then" in maybeStream) {
            return Promise.resolve(maybeStream).then(wrapStream);
        }
        return wrapStream(maybeStream);
    };
}
