"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSubagentRunManager = createSubagentRunManager;
const subsystem_js_1 = require("../logging/subsystem.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const task_executor_js_1 = require("../tasks/task-executor.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const run_wait_js_1 = require("./run-wait.js");
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
const subagent_registry_completion_js_1 = require("./subagent-registry-completion.js");
const subagent_registry_helpers_js_1 = require("./subagent-registry-helpers.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/subagent-registry");
function shouldDeleteAttachments(entry) {
    return entry.cleanup === "delete" || !entry.retainAttachmentsOnKeep;
}
function createSubagentRunManager(params) {
    const waitForSubagentCompletion = async (runId, waitTimeoutMs, expectedEntry) => {
        try {
            const wait = await (0, run_wait_js_1.waitForAgentRun)({
                runId,
                timeoutMs: Math.max(1, Math.floor(waitTimeoutMs)),
                callGateway: params.callGateway,
            });
            const entry = params.runs.get(runId);
            if (!entry || (expectedEntry && entry !== expectedEntry)) {
                return;
            }
            if (wait.status === "pending") {
                return;
            }
            let mutated = false;
            if (typeof wait.startedAt === "number") {
                entry.startedAt = wait.startedAt;
                if (typeof entry.sessionStartedAt !== "number") {
                    entry.sessionStartedAt = wait.startedAt;
                }
                mutated = true;
            }
            if (typeof wait.endedAt === "number") {
                entry.endedAt = wait.endedAt;
                mutated = true;
            }
            if (!entry.endedAt) {
                entry.endedAt = Date.now();
                mutated = true;
            }
            const waitError = typeof wait.error === "string" ? wait.error : undefined;
            const outcome = wait.status === "error"
                ? { status: "error", error: waitError }
                : wait.status === "timeout"
                    ? { status: "timeout" }
                    : { status: "ok" };
            if (!(0, subagent_registry_completion_js_1.runOutcomesEqual)(entry.outcome, outcome)) {
                entry.outcome = outcome;
                mutated = true;
            }
            if (mutated) {
                params.persist();
            }
            await params.completeSubagentRun({
                runId,
                endedAt: entry.endedAt,
                outcome,
                reason: wait.status === "error" ? subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_ERROR : subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE,
                sendFarewell: true,
                accountId: entry.requesterOrigin?.accountId,
                triggerCleanup: true,
            });
        }
        catch {
            // ignore
        }
    };
    const markSubagentRunForSteerRestart = (runId) => {
        const key = runId.trim();
        if (!key) {
            return false;
        }
        const entry = params.runs.get(key);
        if (!entry) {
            return false;
        }
        if (entry.suppressAnnounceReason === "steer-restart") {
            return true;
        }
        entry.suppressAnnounceReason = "steer-restart";
        params.persist();
        return true;
    };
    const clearSubagentRunSteerRestart = (runId) => {
        const key = runId.trim();
        if (!key) {
            return false;
        }
        const entry = params.runs.get(key);
        if (!entry) {
            return false;
        }
        if (entry.suppressAnnounceReason !== "steer-restart") {
            return true;
        }
        entry.suppressAnnounceReason = undefined;
        params.persist();
        // If the interrupted run already finished while suppression was active, retry
        // cleanup now so completion output is not lost when restart dispatch fails.
        params.resumedRuns.delete(key);
        if (typeof entry.endedAt === "number" && !entry.cleanupCompletedAt) {
            params.resumeSubagentRun(key);
        }
        return true;
    };
    const replaceSubagentRunAfterSteer = (replaceParams) => {
        const previousRunId = replaceParams.previousRunId.trim();
        const nextRunId = replaceParams.nextRunId.trim();
        if (!previousRunId || !nextRunId) {
            return false;
        }
        const previous = params.runs.get(previousRunId);
        const source = previous ?? replaceParams.fallback;
        if (!source) {
            return false;
        }
        if (previousRunId !== nextRunId) {
            params.clearPendingLifecycleError(previousRunId);
            if (shouldDeleteAttachments(source)) {
                void (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(source);
            }
            params.runs.delete(previousRunId);
            params.resumedRuns.delete(previousRunId);
        }
        const now = Date.now();
        const cfg = params.loadConfig();
        const archiveAfterMs = (0, subagent_registry_helpers_js_1.resolveArchiveAfterMs)(cfg);
        const spawnMode = source.spawnMode === "session" ? "session" : "run";
        const archiveAtMs = spawnMode === "session" || source.cleanup === "keep"
            ? undefined
            : archiveAfterMs
                ? now + archiveAfterMs
                : undefined;
        const runTimeoutSeconds = replaceParams.runTimeoutSeconds ?? source.runTimeoutSeconds ?? 0;
        const waitTimeoutMs = params.resolveSubagentWaitTimeoutMs(cfg, runTimeoutSeconds);
        const preserveFrozenResultFallback = replaceParams.preserveFrozenResultFallback === true;
        const sessionStartedAt = (0, subagent_registry_helpers_js_1.getSubagentSessionStartedAt)(source) ?? now;
        const accumulatedRuntimeMs = (0, subagent_registry_helpers_js_1.getSubagentSessionRuntimeMs)(source, typeof source.endedAt === "number" ? source.endedAt : now) ?? 0;
        const next = {
            ...source,
            runId: nextRunId,
            createdAt: now,
            startedAt: now,
            sessionStartedAt,
            accumulatedRuntimeMs,
            endedAt: undefined,
            endedReason: undefined,
            endedHookEmittedAt: undefined,
            wakeOnDescendantSettle: undefined,
            outcome: undefined,
            frozenResultText: undefined,
            frozenResultCapturedAt: undefined,
            fallbackFrozenResultText: preserveFrozenResultFallback ? source.frozenResultText : undefined,
            fallbackFrozenResultCapturedAt: preserveFrozenResultFallback
                ? source.frozenResultCapturedAt
                : undefined,
            cleanupCompletedAt: undefined,
            cleanupHandled: false,
            completionAnnouncedAt: undefined,
            suppressAnnounceReason: undefined,
            announceRetryCount: undefined,
            lastAnnounceRetryAt: undefined,
            spawnMode,
            archiveAtMs,
            runTimeoutSeconds,
        };
        params.runs.set(nextRunId, next);
        params.ensureListener();
        params.persist();
        // Always start sweeper — session-mode runs (no archiveAtMs) also need TTL cleanup.
        params.startSweeper();
        void waitForSubagentCompletion(nextRunId, waitTimeoutMs, next);
        return true;
    };
    const registerSubagentRun = (registerParams) => {
        const runId = registerParams.runId.trim();
        const childSessionKey = registerParams.childSessionKey.trim();
        const requesterSessionKey = registerParams.requesterSessionKey.trim();
        const controllerSessionKey = registerParams.controllerSessionKey?.trim() || requesterSessionKey;
        if (!runId || !childSessionKey || !requesterSessionKey) {
            return;
        }
        const now = Date.now();
        const cfg = params.loadConfig();
        const archiveAfterMs = (0, subagent_registry_helpers_js_1.resolveArchiveAfterMs)(cfg);
        const spawnMode = registerParams.spawnMode === "session" ? "session" : "run";
        const archiveAtMs = spawnMode === "session" || registerParams.cleanup === "keep"
            ? undefined
            : archiveAfterMs
                ? now + archiveAfterMs
                : undefined;
        const runTimeoutSeconds = registerParams.runTimeoutSeconds ?? 0;
        const waitTimeoutMs = params.resolveSubagentWaitTimeoutMs(cfg, runTimeoutSeconds);
        const requesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(registerParams.requesterOrigin);
        const entry = {
            runId,
            childSessionKey,
            controllerSessionKey,
            requesterSessionKey,
            requesterOrigin,
            requesterDisplayKey: registerParams.requesterDisplayKey,
            task: registerParams.task,
            cleanup: registerParams.cleanup,
            expectsCompletionMessage: registerParams.expectsCompletionMessage,
            spawnMode,
            label: registerParams.label,
            model: registerParams.model,
            workspaceDir: registerParams.workspaceDir,
            runTimeoutSeconds,
            createdAt: now,
            startedAt: now,
            sessionStartedAt: now,
            accumulatedRuntimeMs: 0,
            archiveAtMs,
            cleanupHandled: false,
            completionAnnouncedAt: undefined,
            wakeOnDescendantSettle: undefined,
            attachmentsDir: registerParams.attachmentsDir,
            attachmentsRootDir: registerParams.attachmentsRootDir,
            retainAttachmentsOnKeep: registerParams.retainAttachmentsOnKeep,
        };
        params.runs.set(runId, entry);
        try {
            (0, task_executor_js_1.createRunningTaskRun)({
                runtime: "subagent",
                sourceId: runId,
                ownerKey: requesterSessionKey,
                scopeKind: "session",
                requesterOrigin,
                childSessionKey,
                runId,
                label: registerParams.label,
                task: registerParams.task,
                deliveryStatus: registerParams.expectsCompletionMessage === false ? "not_applicable" : "pending",
                startedAt: now,
                lastEventAt: now,
            });
        }
        catch (error) {
            log.warn("Failed to create background task for subagent run", {
                runId: registerParams.runId,
                error,
            });
        }
        params.ensureListener();
        params.persist();
        // Always start sweeper — session-mode runs (no archiveAtMs) also need TTL cleanup.
        params.startSweeper();
        // Wait for subagent completion via gateway RPC (cross-process).
        // The in-process lifecycle listener is a fallback for embedded runs.
        void waitForSubagentCompletion(runId, waitTimeoutMs, entry);
    };
    const releaseSubagentRun = (runId) => {
        params.clearPendingLifecycleError(runId);
        const entry = params.runs.get(runId);
        if (entry) {
            if (shouldDeleteAttachments(entry)) {
                void (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
            }
            void params.notifyContextEngineSubagentEnded({
                childSessionKey: entry.childSessionKey,
                reason: "released",
                workspaceDir: entry.workspaceDir,
            });
        }
        const didDelete = params.runs.delete(runId);
        if (didDelete) {
            params.persist();
        }
        if (params.runs.size === 0) {
            params.stopSweeper();
        }
    };
    const markSubagentRunTerminated = (markParams) => {
        const runIds = new Set();
        if (typeof markParams.runId === "string" && markParams.runId.trim()) {
            runIds.add(markParams.runId.trim());
        }
        if (typeof markParams.childSessionKey === "string" && markParams.childSessionKey.trim()) {
            for (const [runId, entry] of params.runs.entries()) {
                if (entry.childSessionKey === markParams.childSessionKey.trim()) {
                    runIds.add(runId);
                }
            }
        }
        if (runIds.size === 0) {
            return 0;
        }
        const now = Date.now();
        const reason = markParams.reason?.trim() || "killed";
        let updated = 0;
        const entriesByChildSessionKey = new Map();
        for (const runId of runIds) {
            params.clearPendingLifecycleError(runId);
            const entry = params.runs.get(runId);
            if (!entry) {
                continue;
            }
            if (typeof entry.endedAt === "number") {
                continue;
            }
            entry.endedAt = now;
            entry.outcome = { status: "error", error: reason };
            entry.endedReason = subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_KILLED;
            entry.cleanupHandled = true;
            entry.cleanupCompletedAt = now;
            entry.suppressAnnounceReason = "killed";
            if (!entriesByChildSessionKey.has(entry.childSessionKey)) {
                entriesByChildSessionKey.set(entry.childSessionKey, entry);
            }
            updated += 1;
        }
        if (updated > 0) {
            params.persist();
            for (const entry of entriesByChildSessionKey.values()) {
                const emitEndedHook = () => (0, subagent_registry_completion_js_1.emitSubagentEndedHookOnce)({
                    entry,
                    reason: subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_KILLED,
                    sendFarewell: true,
                    accountId: entry.requesterOrigin?.accountId,
                    outcome: subagent_lifecycle_events_js_1.SUBAGENT_ENDED_OUTCOME_KILLED,
                    error: reason,
                    inFlightRunIds: params.endedHookInFlightRunIds,
                    persist: () => params.persist(),
                });
                void (0, subagent_registry_helpers_js_1.persistSubagentSessionTiming)(entry).catch((err) => {
                    log.warn("failed to persist killed subagent session timing", {
                        err,
                        runId: entry.runId,
                        childSessionKey: entry.childSessionKey,
                    });
                });
                if (shouldDeleteAttachments(entry)) {
                    void (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
                }
                params.completeCleanupBookkeeping({
                    runId: entry.runId,
                    entry,
                    cleanup: entry.cleanup,
                    completedAt: now,
                });
                if ((0, hook_runner_global_js_1.getGlobalHookRunner)()) {
                    void emitEndedHook().catch(() => {
                        // Hook failures should not break termination flow.
                    });
                    continue;
                }
                const cfg = params.loadConfig();
                void Promise.resolve(params.ensureRuntimePluginsLoaded({
                    config: cfg,
                    workspaceDir: entry.workspaceDir,
                    allowGatewaySubagentBinding: true,
                }))
                    .then(emitEndedHook)
                    .catch(() => {
                    // Hook failures should not break termination flow.
                });
            }
        }
        return updated;
    };
    return {
        clearSubagentRunSteerRestart,
        markSubagentRunForSteerRestart,
        markSubagentRunTerminated,
        registerSubagentRun,
        releaseSubagentRun,
        replaceSubagentRunAfterSteer,
        waitForSubagentCompletion,
    };
}
