"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDeferredTurnMaintenanceAbortSignal = createDeferredTurnMaintenanceAbortSignal;
exports.resetDeferredTurnMaintenanceStateForTest = resetDeferredTurnMaintenanceStateForTest;
exports.buildContextEngineMaintenanceRuntimeContext = buildContextEngineMaintenanceRuntimeContext;
exports.runContextEngineMaintenance = runContextEngineMaintenance;
const node_crypto_1 = require("node:crypto");
const backoff_js_1 = require("../../infra/backoff.js");
const errors_js_1 = require("../../infra/errors.js");
const command_queue_js_1 = require("../../process/command-queue.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const task_executor_js_1 = require("../../tasks/task-executor.js");
const task_owner_access_js_1 = require("../../tasks/task-owner-access.js");
const session_async_task_status_js_1 = require("../session-async-task-status.js");
const lanes_js_1 = require("./lanes.js");
const logger_js_1 = require("./logger.js");
const transcript_rewrite_js_1 = require("./transcript-rewrite.js");
const TURN_MAINTENANCE_TASK_KIND = "context_engine_turn_maintenance";
const TURN_MAINTENANCE_TASK_LABEL = "Context engine turn maintenance";
const TURN_MAINTENANCE_TASK_TASK = "Deferred context-engine maintenance after turn.";
const TURN_MAINTENANCE_LANE_PREFIX = "context-engine-turn-maintenance:";
const TURN_MAINTENANCE_WAIT_POLL_MS = 100;
const TURN_MAINTENANCE_LONG_WAIT_MS = 10000;
const DEFERRED_TURN_MAINTENANCE_ABORT_STATE_KEY = Symbol.for("openclaw.contextEngineTurnMaintenanceAbortState");
const activeDeferredTurnMaintenanceRuns = new Map();
function resolveDeferredTurnMaintenanceAbortState(processLike) {
    const existing = processLike[DEFERRED_TURN_MAINTENANCE_ABORT_STATE_KEY];
    if (existing) {
        return existing;
    }
    const created = {
        registered: false,
        controllers: new Set(),
        cleanupHandlers: new Map(),
    };
    processLike[DEFERRED_TURN_MAINTENANCE_ABORT_STATE_KEY] = created;
    return created;
}
function unregisterDeferredTurnMaintenanceAbortSignalHandlers(processLike, state) {
    if (!state.registered) {
        return;
    }
    for (const [signal, handler] of state.cleanupHandlers) {
        processLike.off(signal, handler);
    }
    state.cleanupHandlers.clear();
    state.registered = false;
}
function normalizeSessionKey(sessionKey) {
    return (0, string_coerce_js_1.normalizeOptionalString)(sessionKey) || undefined;
}
function resolveDeferredTurnMaintenanceLane(sessionKey) {
    return `${TURN_MAINTENANCE_LANE_PREFIX}${sessionKey}`;
}
function createDeferredTurnMaintenanceAbortSignal(params) {
    if (typeof AbortController === "undefined") {
        return { abortSignal: undefined, dispose: () => { } };
    }
    const processLike = (params?.processLike ?? process);
    const state = resolveDeferredTurnMaintenanceAbortState(processLike);
    const handleTerminationSignal = (signalName) => {
        const shouldReraise = typeof processLike.listenerCount === "function"
            ? processLike.listenerCount(signalName) === 1
            : false;
        for (const activeController of state.controllers) {
            if (!activeController.signal.aborted) {
                activeController.abort(new Error(`received ${signalName} while waiting for deferred maintenance`));
            }
        }
        state.controllers.clear();
        unregisterDeferredTurnMaintenanceAbortSignalHandlers(processLike, state);
        if (shouldReraise && typeof processLike.kill === "function") {
            try {
                processLike.kill(processLike.pid ?? process.pid, signalName);
            }
            catch {
                // Ignore shutdown-path failures.
            }
        }
    };
    if (!state.registered) {
        state.registered = true;
        const onSigint = () => handleTerminationSignal("SIGINT");
        const onSigterm = () => handleTerminationSignal("SIGTERM");
        state.cleanupHandlers.set("SIGINT", onSigint);
        state.cleanupHandlers.set("SIGTERM", onSigterm);
        processLike.on("SIGINT", onSigint);
        processLike.on("SIGTERM", onSigterm);
    }
    const controller = new AbortController();
    state.controllers.add(controller);
    let disposed = false;
    const cleanup = () => {
        if (disposed) {
            return;
        }
        disposed = true;
        state.controllers.delete(controller);
        if (state.controllers.size === 0) {
            unregisterDeferredTurnMaintenanceAbortSignalHandlers(processLike, state);
        }
    };
    return {
        abortSignal: controller.signal,
        dispose: cleanup,
    };
}
function resetDeferredTurnMaintenanceStateForTest() {
    activeDeferredTurnMaintenanceRuns.clear();
    const processLike = process;
    const state = processLike[DEFERRED_TURN_MAINTENANCE_ABORT_STATE_KEY];
    if (!state) {
        return;
    }
    state.controllers.clear();
    unregisterDeferredTurnMaintenanceAbortSignalHandlers(processLike, state);
    delete processLike[DEFERRED_TURN_MAINTENANCE_ABORT_STATE_KEY];
}
function markDeferredTurnMaintenanceTaskScheduleFailure(params) {
    const errorMessage = (0, errors_js_1.formatErrorMessage)(params.error);
    logger_js_1.log.warn(`failed to schedule deferred context engine maintenance: ${errorMessage}`);
    (0, task_owner_access_js_1.cancelTaskByIdForOwner)({
        taskId: params.taskId,
        callerOwnerKey: params.sessionKey,
        endedAt: Date.now(),
        terminalSummary: `Deferred maintenance could not be scheduled: ${errorMessage}`,
    });
}
function buildTurnMaintenanceTaskDescriptor(params) {
    const runId = `turn-maint:${params.sessionKey}:${Date.now().toString(36)}:${(0, node_crypto_1.randomUUID)().slice(0, 8)}`;
    return (0, task_executor_js_1.createQueuedTaskRun)({
        runtime: "acp",
        taskKind: TURN_MAINTENANCE_TASK_KIND,
        sourceId: TURN_MAINTENANCE_TASK_KIND,
        requesterSessionKey: params.sessionKey,
        ownerKey: params.sessionKey,
        scopeKind: "session",
        runId,
        label: TURN_MAINTENANCE_TASK_LABEL,
        task: TURN_MAINTENANCE_TASK_TASK,
        notifyPolicy: "silent",
        deliveryStatus: "pending",
        preferMetadata: true,
    });
}
function promoteTurnMaintenanceTaskVisibility(params) {
    const task = (0, task_owner_access_js_1.findTaskByRunIdForOwner)({
        runId: params.runId,
        callerOwnerKey: params.sessionKey,
    });
    if (!task) {
        return (0, task_executor_js_1.createQueuedTaskRun)({
            runtime: "acp",
            taskKind: TURN_MAINTENANCE_TASK_KIND,
            sourceId: TURN_MAINTENANCE_TASK_KIND,
            requesterSessionKey: params.sessionKey,
            ownerKey: params.sessionKey,
            scopeKind: "session",
            runId: params.runId,
            label: TURN_MAINTENANCE_TASK_LABEL,
            task: TURN_MAINTENANCE_TASK_TASK,
            notifyPolicy: params.notifyPolicy,
            deliveryStatus: "pending",
            preferMetadata: true,
        });
    }
    (0, task_executor_js_1.setDetachedTaskDeliveryStatusByRunId)({
        runId: params.runId,
        runtime: "acp",
        sessionKey: params.sessionKey,
        deliveryStatus: "pending",
    });
    if (task.notifyPolicy !== params.notifyPolicy) {
        (0, task_owner_access_js_1.updateTaskNotifyPolicyForOwner)({
            taskId: task.taskId,
            callerOwnerKey: params.sessionKey,
            notifyPolicy: params.notifyPolicy,
        });
    }
    return ((0, task_owner_access_js_1.findTaskByRunIdForOwner)({
        runId: params.runId,
        callerOwnerKey: params.sessionKey,
    }) ?? task);
}
/**
 * Attach runtime-owned transcript rewrite helpers to an existing
 * context-engine runtime context payload.
 */
function buildContextEngineMaintenanceRuntimeContext(params) {
    return {
        ...params.runtimeContext,
        ...(params.allowDeferredCompactionExecution ? { allowDeferredCompactionExecution: true } : {}),
        rewriteTranscriptEntries: async (request) => {
            if (params.sessionManager) {
                return (0, transcript_rewrite_js_1.rewriteTranscriptEntriesInSessionManager)({
                    sessionManager: params.sessionManager,
                    replacements: request.replacements,
                });
            }
            const rewriteTranscriptEntriesInFile = async () => await (0, transcript_rewrite_js_1.rewriteTranscriptEntriesInSessionFile)({
                sessionFile: params.sessionFile,
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                request,
            });
            const rewriteSessionKey = normalizeSessionKey(params.sessionKey ?? params.sessionId);
            if (params.deferTranscriptRewriteToSessionLane && rewriteSessionKey) {
                return await (0, command_queue_js_1.enqueueCommandInLane)((0, lanes_js_1.resolveSessionLane)(rewriteSessionKey), async () => await rewriteTranscriptEntriesInFile());
            }
            return await rewriteTranscriptEntriesInFile();
        },
    };
}
async function executeContextEngineMaintenance(params) {
    if (typeof params.contextEngine.maintain !== "function") {
        return undefined;
    }
    const result = await params.contextEngine.maintain({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        sessionFile: params.sessionFile,
        runtimeContext: buildContextEngineMaintenanceRuntimeContext({
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            sessionFile: params.sessionFile,
            sessionManager: params.executionMode === "background" ? undefined : params.sessionManager,
            runtimeContext: params.runtimeContext,
            allowDeferredCompactionExecution: params.executionMode === "background",
            deferTranscriptRewriteToSessionLane: params.executionMode === "background",
        }),
    });
    if (result.changed) {
        logger_js_1.log.info(`[context-engine] maintenance(${params.reason}) changed transcript ` +
            `rewrittenEntries=${result.rewrittenEntries} bytesFreed=${result.bytesFreed} ` +
            `sessionKey=${params.sessionKey ?? params.sessionId ?? "unknown"}`);
    }
    return result;
}
async function runDeferredTurnMaintenanceWorker(params) {
    let surfacedUserNotice = false;
    let longRunningTimer = null;
    const shutdownAbort = createDeferredTurnMaintenanceAbortSignal();
    const surfaceMaintenanceUpdate = (summary, eventSummary) => {
        promoteTurnMaintenanceTaskVisibility({
            sessionKey: params.sessionKey,
            runId: params.runId,
            notifyPolicy: "state_changes",
        });
        surfacedUserNotice = true;
        (0, task_executor_js_1.recordTaskRunProgressByRunId)({
            runId: params.runId,
            runtime: "acp",
            sessionKey: params.sessionKey,
            lastEventAt: Date.now(),
            progressSummary: summary,
            eventSummary,
        });
    };
    try {
        const sessionLane = (0, lanes_js_1.resolveSessionLane)(params.sessionKey);
        const startedWaitingAt = Date.now();
        let lastWaitNoticeAt = 0;
        for (;;) {
            while ((0, command_queue_js_1.getQueueSize)(sessionLane) > 0) {
                const now = Date.now();
                if (now - startedWaitingAt >= TURN_MAINTENANCE_LONG_WAIT_MS &&
                    now - lastWaitNoticeAt >= TURN_MAINTENANCE_LONG_WAIT_MS) {
                    lastWaitNoticeAt = now;
                    surfaceMaintenanceUpdate("Waiting for the session lane to go idle.", surfacedUserNotice
                        ? "Still waiting for the session lane to go idle."
                        : "Deferred maintenance is waiting for the session lane to go idle.");
                }
                await (0, backoff_js_1.sleepWithAbort)(TURN_MAINTENANCE_WAIT_POLL_MS, shutdownAbort.abortSignal);
            }
            await Promise.resolve();
            if ((0, command_queue_js_1.getQueueSize)(sessionLane) === 0) {
                break;
            }
        }
        const runningAt = Date.now();
        (0, task_executor_js_1.startTaskRunByRunId)({
            runId: params.runId,
            runtime: "acp",
            sessionKey: params.sessionKey,
            startedAt: runningAt,
            lastEventAt: runningAt,
            progressSummary: "Running deferred maintenance.",
            eventSummary: "Starting deferred maintenance.",
        });
        longRunningTimer = setTimeout(() => {
            try {
                surfaceMaintenanceUpdate("Deferred maintenance is still running.", "Deferred maintenance is still running.");
            }
            catch (error) {
                logger_js_1.log.warn(`failed to surface deferred maintenance progress: ${String(error)}`);
            }
        }, TURN_MAINTENANCE_LONG_WAIT_MS);
        const result = await executeContextEngineMaintenance({
            contextEngine: params.contextEngine,
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            sessionFile: params.sessionFile,
            reason: "turn",
            sessionManager: params.sessionManager,
            runtimeContext: params.runtimeContext,
            executionMode: "background",
        });
        if (longRunningTimer) {
            clearTimeout(longRunningTimer);
            longRunningTimer = null;
        }
        const endedAt = Date.now();
        (0, task_executor_js_1.completeTaskRunByRunId)({
            runId: params.runId,
            runtime: "acp",
            sessionKey: params.sessionKey,
            endedAt,
            lastEventAt: endedAt,
            progressSummary: result?.changed
                ? "Deferred maintenance completed with transcript changes."
                : "Deferred maintenance completed.",
            terminalSummary: result?.changed
                ? `Rewrote ${result.rewrittenEntries} transcript entr${result.rewrittenEntries === 1 ? "y" : "ies"} and freed ${result.bytesFreed} bytes.`
                : "No transcript changes were needed.",
        });
    }
    catch (err) {
        if (shutdownAbort.abortSignal?.aborted) {
            if (longRunningTimer) {
                clearTimeout(longRunningTimer);
                longRunningTimer = null;
            }
            const task = (0, task_owner_access_js_1.findTaskByRunIdForOwner)({
                runId: params.runId,
                callerOwnerKey: params.sessionKey,
            });
            if (task) {
                (0, task_owner_access_js_1.cancelTaskByIdForOwner)({
                    taskId: task.taskId,
                    callerOwnerKey: params.sessionKey,
                    endedAt: Date.now(),
                    terminalSummary: "Deferred maintenance cancelled during shutdown.",
                });
            }
            return;
        }
        if (longRunningTimer) {
            clearTimeout(longRunningTimer);
            longRunningTimer = null;
        }
        const endedAt = Date.now();
        const reason = (0, errors_js_1.formatErrorMessage)(err);
        if (!surfacedUserNotice) {
            promoteTurnMaintenanceTaskVisibility({
                sessionKey: params.sessionKey,
                runId: params.runId,
                notifyPolicy: "done_only",
            });
        }
        (0, task_executor_js_1.failTaskRunByRunId)({
            runId: params.runId,
            runtime: "acp",
            sessionKey: params.sessionKey,
            endedAt,
            lastEventAt: endedAt,
            error: reason,
            progressSummary: "Deferred maintenance failed.",
            terminalSummary: reason,
        });
        logger_js_1.log.warn(`deferred context engine maintenance failed: ${reason}`);
    }
    finally {
        shutdownAbort.dispose();
    }
}
function scheduleDeferredTurnMaintenance(params) {
    const sessionKey = normalizeSessionKey(params.sessionKey);
    if (!sessionKey) {
        return;
    }
    const activeRun = activeDeferredTurnMaintenanceRuns.get(sessionKey);
    if (activeRun) {
        activeRun.rerunRequested = true;
        activeRun.latestParams = { ...params, sessionKey };
        return;
    }
    const existingTask = (0, session_async_task_status_js_1.findActiveSessionTask)({
        sessionKey,
        runtime: "acp",
        taskKind: TURN_MAINTENANCE_TASK_KIND,
    });
    const reusableTask = existingTask?.runId?.trim() ? existingTask : undefined;
    if (existingTask && !reusableTask) {
        (0, task_owner_access_js_1.updateTaskNotifyPolicyForOwner)({
            taskId: existingTask.taskId,
            callerOwnerKey: sessionKey,
            notifyPolicy: "silent",
        });
        (0, task_owner_access_js_1.cancelTaskByIdForOwner)({
            taskId: existingTask.taskId,
            callerOwnerKey: sessionKey,
            endedAt: Date.now(),
            terminalSummary: "Superseded by refreshed deferred maintenance task.",
        });
    }
    const task = reusableTask ??
        buildTurnMaintenanceTaskDescriptor({
            sessionKey,
        });
    logger_js_1.log.info(`[context-engine] deferred turn maintenance ${reusableTask ? "resuming" : "queued"} ` +
        `taskId=${task.taskId} sessionKey=${sessionKey} lane=${resolveDeferredTurnMaintenanceLane(sessionKey)}`);
    const schedulerAbort = createDeferredTurnMaintenanceAbortSignal();
    let runPromise;
    try {
        runPromise = (0, command_queue_js_1.enqueueCommandInLane)(resolveDeferredTurnMaintenanceLane(sessionKey), async () => runDeferredTurnMaintenanceWorker({
            contextEngine: params.contextEngine,
            sessionId: params.sessionId,
            sessionKey,
            sessionFile: params.sessionFile,
            sessionManager: params.sessionManager,
            runtimeContext: params.runtimeContext,
            runId: task.runId,
        }));
    }
    catch (err) {
        schedulerAbort.dispose();
        markDeferredTurnMaintenanceTaskScheduleFailure({
            sessionKey,
            taskId: task.taskId,
            error: err,
        });
        return;
    }
    let state;
    const trackedPromise = runPromise
        .catch((err) => {
        markDeferredTurnMaintenanceTaskScheduleFailure({
            sessionKey,
            taskId: task.taskId,
            error: err,
        });
    })
        .finally(() => {
        schedulerAbort.dispose();
        const current = activeDeferredTurnMaintenanceRuns.get(sessionKey);
        if (current !== state) {
            return;
        }
        const shutdownTriggered = schedulerAbort.abortSignal?.aborted === true;
        const rerunParams = current.rerunRequested && !shutdownTriggered ? current.latestParams : undefined;
        activeDeferredTurnMaintenanceRuns.delete(sessionKey);
        if (rerunParams) {
            scheduleDeferredTurnMaintenance(rerunParams);
        }
    });
    state = {
        promise: trackedPromise,
        rerunRequested: false,
        latestParams: { ...params, sessionKey },
    };
    activeDeferredTurnMaintenanceRuns.set(sessionKey, state);
    void trackedPromise;
}
/**
 * Run optional context-engine transcript maintenance and normalize the result.
 */
async function runContextEngineMaintenance(params) {
    if (typeof params.contextEngine?.maintain !== "function") {
        return undefined;
    }
    const executionMode = params.executionMode ?? "foreground";
    const shouldDefer = params.reason === "turn" &&
        executionMode !== "background" &&
        params.contextEngine.info.turnMaintenanceMode === "background";
    if (shouldDefer) {
        try {
            scheduleDeferredTurnMaintenance({
                contextEngine: params.contextEngine,
                sessionId: params.sessionId,
                sessionKey: params.sessionKey ?? params.sessionId,
                sessionFile: params.sessionFile,
                sessionManager: params.sessionManager,
                runtimeContext: params.runtimeContext,
            });
        }
        catch (err) {
            logger_js_1.log.warn(`failed to schedule deferred context engine maintenance: ${String(err)}`);
        }
        return undefined;
    }
    try {
        return await executeContextEngineMaintenance({
            contextEngine: params.contextEngine,
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            sessionFile: params.sessionFile,
            reason: params.reason,
            sessionManager: params.sessionManager,
            runtimeContext: params.runtimeContext,
            executionMode,
        });
    }
    catch (err) {
        logger_js_1.log.warn(`context engine maintain failed (${params.reason}): ${String(err)}`);
        return undefined;
    }
}
