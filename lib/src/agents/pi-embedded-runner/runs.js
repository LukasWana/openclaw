"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.queueEmbeddedPiMessage = queueEmbeddedPiMessage;
exports.abortEmbeddedPiRun = abortEmbeddedPiRun;
exports.isEmbeddedPiRunActive = isEmbeddedPiRunActive;
exports.isEmbeddedPiRunStreaming = isEmbeddedPiRunStreaming;
exports.resolveActiveEmbeddedRunSessionId = resolveActiveEmbeddedRunSessionId;
exports.getActiveEmbeddedRunCount = getActiveEmbeddedRunCount;
exports.getActiveEmbeddedRunSnapshot = getActiveEmbeddedRunSnapshot;
exports.requestEmbeddedRunModelSwitch = requestEmbeddedRunModelSwitch;
exports.consumeEmbeddedRunModelSwitch = consumeEmbeddedRunModelSwitch;
exports.waitForActiveEmbeddedRuns = waitForActiveEmbeddedRuns;
exports.waitForEmbeddedPiRunEnd = waitForEmbeddedPiRunEnd;
exports.setActiveEmbeddedRun = setActiveEmbeddedRun;
exports.updateActiveEmbeddedRunSnapshot = updateActiveEmbeddedRunSnapshot;
exports.clearActiveEmbeddedRun = clearActiveEmbeddedRun;
const reply_run_registry_js_1 = require("../../auto-reply/reply/reply-run-registry.js");
const diagnostic_js_1 = require("../../logging/diagnostic.js");
const global_singleton_js_1 = require("../../shared/global-singleton.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
/**
 * Use global singleton state so busy/streaming checks stay consistent even
 * when the bundler emits multiple copies of this module into separate chunks.
 */
const EMBEDDED_RUN_STATE_KEY = Symbol.for("openclaw.embeddedRunState");
const embeddedRunState = (0, global_singleton_js_1.resolveGlobalSingleton)(EMBEDDED_RUN_STATE_KEY, () => ({
    activeRuns: new Map(),
    snapshots: new Map(),
    sessionIdsByKey: new Map(),
    waiters: new Map(),
    modelSwitchRequests: new Map(),
}));
const ACTIVE_EMBEDDED_RUNS = embeddedRunState.activeRuns ??
    (embeddedRunState.activeRuns = new Map());
const ACTIVE_EMBEDDED_RUN_SNAPSHOTS = embeddedRunState.snapshots ??
    (embeddedRunState.snapshots = new Map());
const ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY = embeddedRunState.sessionIdsByKey ??
    (embeddedRunState.sessionIdsByKey = new Map());
const EMBEDDED_RUN_WAITERS = embeddedRunState.waiters ??
    (embeddedRunState.waiters = new Map());
const EMBEDDED_RUN_MODEL_SWITCH_REQUESTS = embeddedRunState.modelSwitchRequests ??
    (embeddedRunState.modelSwitchRequests = new Map());
function setActiveRunSessionKey(sessionKey, sessionId) {
    const normalizedSessionKey = sessionKey?.trim();
    if (!normalizedSessionKey) {
        return;
    }
    ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.set(normalizedSessionKey, sessionId);
}
function clearActiveRunSessionKeys(sessionId, sessionKey) {
    const normalizedSessionKey = sessionKey?.trim();
    if (normalizedSessionKey) {
        if (ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.get(normalizedSessionKey) === sessionId) {
            ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.delete(normalizedSessionKey);
        }
        return;
    }
    for (const [key, activeSessionId] of ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY) {
        if (activeSessionId === sessionId) {
            ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.delete(key);
        }
    }
}
function queueEmbeddedPiMessage(sessionId, text) {
    const handle = ACTIVE_EMBEDDED_RUNS.get(sessionId);
    if (!handle) {
        const queuedReplyRunMessage = (0, reply_run_registry_js_1.queueReplyRunMessage)(sessionId, text);
        if (queuedReplyRunMessage) {
            (0, diagnostic_js_1.logMessageQueued)({ sessionId, source: "pi-embedded-runner" });
            return true;
        }
        diagnostic_js_1.diagnosticLogger.debug(`queue message failed: sessionId=${sessionId} reason=no_active_run`);
        return false;
    }
    if (!handle.isStreaming()) {
        diagnostic_js_1.diagnosticLogger.debug(`queue message failed: sessionId=${sessionId} reason=not_streaming`);
        return false;
    }
    if (handle.isCompacting()) {
        diagnostic_js_1.diagnosticLogger.debug(`queue message failed: sessionId=${sessionId} reason=compacting`);
        return false;
    }
    (0, diagnostic_js_1.logMessageQueued)({ sessionId, source: "pi-embedded-runner" });
    void handle.queueMessage(text);
    return true;
}
function abortEmbeddedPiRun(sessionId, opts) {
    if (typeof sessionId === "string" && sessionId.length > 0) {
        const handle = ACTIVE_EMBEDDED_RUNS.get(sessionId);
        if (!handle) {
            if ((0, reply_run_registry_js_1.abortReplyRunBySessionId)(sessionId)) {
                return true;
            }
            diagnostic_js_1.diagnosticLogger.debug(`abort failed: sessionId=${sessionId} reason=no_active_run`);
            return false;
        }
        diagnostic_js_1.diagnosticLogger.debug(`aborting run: sessionId=${sessionId}`);
        try {
            handle.abort();
        }
        catch (err) {
            diagnostic_js_1.diagnosticLogger.warn(`abort failed: sessionId=${sessionId} err=${String(err)}`);
            return false;
        }
        return true;
    }
    const mode = opts?.mode;
    if (mode === "compacting") {
        let aborted = false;
        for (const [id, handle] of ACTIVE_EMBEDDED_RUNS) {
            if (!handle.isCompacting()) {
                continue;
            }
            diagnostic_js_1.diagnosticLogger.debug(`aborting compacting run: sessionId=${id}`);
            try {
                handle.abort();
                aborted = true;
            }
            catch (err) {
                diagnostic_js_1.diagnosticLogger.warn(`abort failed: sessionId=${id} err=${String(err)}`);
            }
        }
        return (0, reply_run_registry_js_1.abortActiveReplyRuns)({ mode }) || aborted;
    }
    if (mode === "all") {
        let aborted = false;
        for (const [id, handle] of ACTIVE_EMBEDDED_RUNS) {
            diagnostic_js_1.diagnosticLogger.debug(`aborting run: sessionId=${id}`);
            try {
                handle.abort();
                aborted = true;
            }
            catch (err) {
                diagnostic_js_1.diagnosticLogger.warn(`abort failed: sessionId=${id} err=${String(err)}`);
            }
        }
        return (0, reply_run_registry_js_1.abortActiveReplyRuns)({ mode }) || aborted;
    }
    return false;
}
function isEmbeddedPiRunActive(sessionId) {
    const active = ACTIVE_EMBEDDED_RUNS.has(sessionId) || (0, reply_run_registry_js_1.isReplyRunActiveForSessionId)(sessionId);
    if (active) {
        diagnostic_js_1.diagnosticLogger.debug(`run active check: sessionId=${sessionId} active=true`);
    }
    return active;
}
function isEmbeddedPiRunStreaming(sessionId) {
    const handle = ACTIVE_EMBEDDED_RUNS.get(sessionId);
    if (!handle) {
        return (0, reply_run_registry_js_1.isReplyRunStreamingForSessionId)(sessionId);
    }
    return handle.isStreaming();
}
function resolveActiveEmbeddedRunSessionId(sessionKey) {
    const normalizedSessionKey = sessionKey.trim();
    if (!normalizedSessionKey) {
        return undefined;
    }
    return ((0, reply_run_registry_js_1.resolveActiveReplyRunSessionId)(normalizedSessionKey) ??
        ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.get(normalizedSessionKey));
}
function getActiveEmbeddedRunCount() {
    let activeCount = ACTIVE_EMBEDDED_RUNS.size;
    for (const sessionId of (0, reply_run_registry_js_1.listActiveReplyRunSessionIds)()) {
        if (!ACTIVE_EMBEDDED_RUNS.has(sessionId)) {
            activeCount += 1;
        }
    }
    return Math.max(activeCount, (0, reply_run_registry_js_1.getActiveReplyRunCount)());
}
function getActiveEmbeddedRunSnapshot(sessionId) {
    return ACTIVE_EMBEDDED_RUN_SNAPSHOTS.get(sessionId);
}
function requestEmbeddedRunModelSwitch(sessionId, request) {
    const normalizedSessionId = sessionId.trim();
    const provider = request.provider.trim();
    const model = request.model.trim();
    if (!normalizedSessionId || !provider || !model) {
        return false;
    }
    EMBEDDED_RUN_MODEL_SWITCH_REQUESTS.set(normalizedSessionId, {
        provider,
        model,
        authProfileId: (0, string_coerce_js_1.normalizeOptionalString)(request.authProfileId),
        authProfileIdSource: (0, string_coerce_js_1.normalizeOptionalString)(request.authProfileId)
            ? request.authProfileIdSource
            : undefined,
    });
    diagnostic_js_1.diagnosticLogger.debug(`model switch requested: sessionId=${normalizedSessionId} provider=${provider} model=${model}`);
    return true;
}
function consumeEmbeddedRunModelSwitch(sessionId) {
    const normalizedSessionId = sessionId.trim();
    if (!normalizedSessionId) {
        return undefined;
    }
    const request = EMBEDDED_RUN_MODEL_SWITCH_REQUESTS.get(normalizedSessionId);
    if (request) {
        EMBEDDED_RUN_MODEL_SWITCH_REQUESTS.delete(normalizedSessionId);
    }
    return request;
}
/**
 * Wait for active embedded runs to drain.
 *
 * Used during restarts so in-flight compaction runs can release session write
 * locks before the next lifecycle starts.
 */
async function waitForActiveEmbeddedRuns(timeoutMs = 15000, opts) {
    const pollMsRaw = opts?.pollMs ?? 250;
    const pollMs = Math.max(10, Math.floor(pollMsRaw));
    const maxWaitMs = Math.max(pollMs, Math.floor(timeoutMs));
    const startedAt = Date.now();
    while (true) {
        if (getActiveEmbeddedRunCount() === 0) {
            return { drained: true };
        }
        const elapsedMs = Date.now() - startedAt;
        if (elapsedMs >= maxWaitMs) {
            diagnostic_js_1.diagnosticLogger.warn(`wait for active embedded runs timed out: activeRuns=${getActiveEmbeddedRunCount()} timeoutMs=${maxWaitMs}`);
            return { drained: false };
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
}
function waitForEmbeddedPiRunEnd(sessionId, timeoutMs = 15000) {
    if (!sessionId) {
        return Promise.resolve(true);
    }
    if (!ACTIVE_EMBEDDED_RUNS.has(sessionId)) {
        return (0, reply_run_registry_js_1.waitForReplyRunEndBySessionId)(sessionId, timeoutMs);
    }
    diagnostic_js_1.diagnosticLogger.debug(`waiting for run end: sessionId=${sessionId} timeoutMs=${timeoutMs}`);
    return new Promise((resolve) => {
        const waiters = EMBEDDED_RUN_WAITERS.get(sessionId) ?? new Set();
        const waiter = {
            resolve,
            timer: setTimeout(() => {
                waiters.delete(waiter);
                if (waiters.size === 0) {
                    EMBEDDED_RUN_WAITERS.delete(sessionId);
                }
                diagnostic_js_1.diagnosticLogger.warn(`wait timeout: sessionId=${sessionId} timeoutMs=${timeoutMs}`);
                resolve(false);
            }, Math.max(100, timeoutMs)),
        };
        waiters.add(waiter);
        EMBEDDED_RUN_WAITERS.set(sessionId, waiters);
        if (!ACTIVE_EMBEDDED_RUNS.has(sessionId)) {
            waiters.delete(waiter);
            if (waiters.size === 0) {
                EMBEDDED_RUN_WAITERS.delete(sessionId);
            }
            clearTimeout(waiter.timer);
            resolve(true);
        }
    });
}
function notifyEmbeddedRunEnded(sessionId) {
    const waiters = EMBEDDED_RUN_WAITERS.get(sessionId);
    if (!waiters || waiters.size === 0) {
        return;
    }
    EMBEDDED_RUN_WAITERS.delete(sessionId);
    diagnostic_js_1.diagnosticLogger.debug(`notifying waiters: sessionId=${sessionId} waiterCount=${waiters.size}`);
    for (const waiter of waiters) {
        clearTimeout(waiter.timer);
        waiter.resolve(true);
    }
}
function setActiveEmbeddedRun(sessionId, handle, sessionKey) {
    const wasActive = ACTIVE_EMBEDDED_RUNS.has(sessionId);
    ACTIVE_EMBEDDED_RUNS.set(sessionId, handle);
    setActiveRunSessionKey(sessionKey, sessionId);
    (0, diagnostic_js_1.logSessionStateChange)({
        sessionId,
        sessionKey,
        state: "processing",
        reason: wasActive ? "run_replaced" : "run_started",
    });
    if (!sessionId.startsWith("probe-")) {
        diagnostic_js_1.diagnosticLogger.debug(`run registered: sessionId=${sessionId} totalActive=${ACTIVE_EMBEDDED_RUNS.size}`);
    }
}
function updateActiveEmbeddedRunSnapshot(sessionId, snapshot) {
    if (!ACTIVE_EMBEDDED_RUNS.has(sessionId)) {
        return;
    }
    ACTIVE_EMBEDDED_RUN_SNAPSHOTS.set(sessionId, snapshot);
}
function clearActiveEmbeddedRun(sessionId, handle, sessionKey) {
    if (ACTIVE_EMBEDDED_RUNS.get(sessionId) === handle) {
        ACTIVE_EMBEDDED_RUNS.delete(sessionId);
        ACTIVE_EMBEDDED_RUN_SNAPSHOTS.delete(sessionId);
        EMBEDDED_RUN_MODEL_SWITCH_REQUESTS.delete(sessionId);
        clearActiveRunSessionKeys(sessionId, sessionKey);
        (0, diagnostic_js_1.logSessionStateChange)({ sessionId, sessionKey, state: "idle", reason: "run_completed" });
        if (!sessionId.startsWith("probe-")) {
            diagnostic_js_1.diagnosticLogger.debug(`run cleared: sessionId=${sessionId} totalActive=${ACTIVE_EMBEDDED_RUNS.size}`);
        }
        notifyEmbeddedRunEnded(sessionId);
    }
    else {
        diagnostic_js_1.diagnosticLogger.debug(`run clear skipped: sessionId=${sessionId} reason=handle_mismatch`);
    }
}
exports.__testing = {
    resetActiveEmbeddedRuns() {
        for (const waiters of EMBEDDED_RUN_WAITERS.values()) {
            for (const waiter of waiters) {
                clearTimeout(waiter.timer);
                waiter.resolve(true);
            }
        }
        EMBEDDED_RUN_WAITERS.clear();
        ACTIVE_EMBEDDED_RUNS.clear();
        ACTIVE_EMBEDDED_RUN_SNAPSHOTS.clear();
        ACTIVE_EMBEDDED_RUN_SESSION_IDS_BY_KEY.clear();
        EMBEDDED_RUN_MODEL_SWITCH_REQUESTS.clear();
    },
};
