"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSubagentRegistryLifecycleController = createSubagentRegistryLifecycleController;
const tokens_js_1 = require("../auto-reply/tokens.js");
const browser_lifecycle_cleanup_js_1 = require("../browser-lifecycle-cleanup.js");
const errors_js_1 = require("../infra/errors.js");
const runtime_js_1 = require("../runtime.js");
const session_lifecycle_events_js_1 = require("../sessions/session-lifecycle-events.js");
const task_executor_js_1 = require("../tasks/task-executor.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const subagent_announce_js_1 = require("./subagent-announce.js");
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
const subagent_registry_cleanup_js_1 = require("./subagent-registry-cleanup.js");
const subagent_registry_completion_js_1 = require("./subagent-registry-completion.js");
const subagent_registry_helpers_js_1 = require("./subagent-registry-helpers.js");
function createSubagentRegistryLifecycleController(params) {
    const scheduledResumeTimers = new Set();
    const scheduleResumeSubagentRun = (runId, entry, delayMs) => {
        const timer = setTimeout(() => {
            scheduledResumeTimers.delete(timer);
            if (params.runs.get(runId) !== entry) {
                return;
            }
            params.resumeSubagentRun(runId);
        }, delayMs);
        timer.unref?.();
        scheduledResumeTimers.add(timer);
    };
    const clearScheduledResumeTimers = () => {
        for (const timer of scheduledResumeTimers) {
            clearTimeout(timer);
        }
        scheduledResumeTimers.clear();
    };
    const maskRunId = (runId) => {
        const trimmed = runId.trim();
        if (!trimmed) {
            return "unknown";
        }
        if (trimmed.length <= 8) {
            return "***";
        }
        return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
    };
    const maskSessionKey = (sessionKey) => {
        const trimmed = sessionKey.trim();
        if (!trimmed) {
            return "unknown";
        }
        const prefix = trimmed.split(":").slice(0, 2).join(":") || "session";
        return `${prefix}:…`;
    };
    const buildSafeLifecycleErrorMeta = (err) => {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        const name = (0, errors_js_1.readErrorName)(err);
        return name ? { name, message } : { message };
    };
    const safeSetSubagentTaskDeliveryStatus = (args) => {
        try {
            (0, task_executor_js_1.setDetachedTaskDeliveryStatusByRunId)({
                runId: args.runId,
                runtime: "subagent",
                sessionKey: args.childSessionKey,
                deliveryStatus: args.deliveryStatus,
            });
        }
        catch (err) {
            params.warn("failed to update subagent background task delivery state", {
                error: buildSafeLifecycleErrorMeta(err),
                runId: maskRunId(args.runId),
                childSessionKey: maskSessionKey(args.childSessionKey),
                deliveryStatus: args.deliveryStatus,
            });
        }
    };
    const safeFinalizeSubagentTaskRun = (args) => {
        const endedAt = args.entry.endedAt ?? Date.now();
        const lastEventAt = endedAt;
        try {
            if (args.outcome.status === "ok") {
                (0, task_executor_js_1.completeTaskRunByRunId)({
                    runId: args.entry.runId,
                    runtime: "subagent",
                    sessionKey: args.entry.childSessionKey,
                    endedAt,
                    lastEventAt,
                    progressSummary: args.entry.frozenResultText ?? undefined,
                    terminalSummary: null,
                });
                return;
            }
            (0, task_executor_js_1.failTaskRunByRunId)({
                runId: args.entry.runId,
                runtime: "subagent",
                sessionKey: args.entry.childSessionKey,
                status: args.outcome.status === "timeout" ? "timed_out" : "failed",
                endedAt,
                lastEventAt,
                error: args.outcome.status === "error" ? args.outcome.error : undefined,
                progressSummary: args.entry.frozenResultText ?? undefined,
                terminalSummary: null,
            });
        }
        catch (err) {
            params.warn("failed to finalize subagent background task state", {
                error: buildSafeLifecycleErrorMeta(err),
                runId: maskRunId(args.entry.runId),
                childSessionKey: maskSessionKey(args.entry.childSessionKey),
                outcomeStatus: args.outcome.status,
            });
        }
    };
    const freezeRunResultAtCompletion = async (entry) => {
        if (entry.frozenResultText !== undefined) {
            return false;
        }
        try {
            const captured = await params.captureSubagentCompletionReply(entry.childSessionKey, {
                waitForReply: entry.expectsCompletionMessage === true,
            });
            entry.frozenResultText = captured?.trim() ? (0, subagent_registry_helpers_js_1.capFrozenResultText)(captured) : null;
        }
        catch {
            entry.frozenResultText = null;
        }
        entry.frozenResultCapturedAt = Date.now();
        return true;
    };
    const listPendingCompletionRunsForSession = (sessionKey) => {
        const key = sessionKey.trim();
        if (!key) {
            return [];
        }
        const out = [];
        for (const entry of params.runs.values()) {
            if (entry.childSessionKey !== key) {
                continue;
            }
            if (entry.expectsCompletionMessage !== true) {
                continue;
            }
            if (typeof entry.endedAt !== "number") {
                continue;
            }
            if (typeof entry.cleanupCompletedAt === "number") {
                continue;
            }
            out.push(entry);
        }
        return out;
    };
    const refreshFrozenResultFromSession = async (sessionKey) => {
        const candidates = listPendingCompletionRunsForSession(sessionKey);
        if (candidates.length === 0) {
            return false;
        }
        let captured;
        try {
            captured = await (0, subagent_announce_js_1.captureSubagentCompletionReply)(sessionKey);
        }
        catch {
            return false;
        }
        const trimmed = captured?.trim();
        if (!trimmed || (0, tokens_js_1.isSilentReplyText)(trimmed, tokens_js_1.SILENT_REPLY_TOKEN)) {
            return false;
        }
        const nextFrozen = (0, subagent_registry_helpers_js_1.capFrozenResultText)(trimmed);
        const capturedAt = Date.now();
        let changed = false;
        for (const entry of candidates) {
            if (entry.frozenResultText === nextFrozen) {
                continue;
            }
            entry.frozenResultText = nextFrozen;
            entry.frozenResultCapturedAt = capturedAt;
            changed = true;
        }
        if (changed) {
            params.persist();
        }
        return changed;
    };
    const emitCompletionEndedHookIfNeeded = async (entry, reason) => {
        if (entry.expectsCompletionMessage === true &&
            params.shouldEmitEndedHookForRun({
                entry,
                reason,
            })) {
            await params.emitSubagentEndedHookForRun({
                entry,
                reason,
                sendFarewell: true,
            });
        }
    };
    const finalizeResumedAnnounceGiveUp = async (giveUpParams) => {
        safeSetSubagentTaskDeliveryStatus({
            runId: giveUpParams.runId,
            childSessionKey: giveUpParams.entry.childSessionKey,
            deliveryStatus: "failed",
        });
        giveUpParams.entry.wakeOnDescendantSettle = undefined;
        giveUpParams.entry.fallbackFrozenResultText = undefined;
        giveUpParams.entry.fallbackFrozenResultCapturedAt = undefined;
        const shouldDeleteAttachments = giveUpParams.entry.cleanup === "delete" || !giveUpParams.entry.retainAttachmentsOnKeep;
        if (shouldDeleteAttachments) {
            await (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(giveUpParams.entry);
        }
        const completionReason = (0, subagent_registry_cleanup_js_1.resolveCleanupCompletionReason)(giveUpParams.entry);
        (0, subagent_registry_helpers_js_1.logAnnounceGiveUp)(giveUpParams.entry, giveUpParams.reason);
        // Retry-limit / expiry give-up should not leave cleanup stuck behind the
        // best-effort ended hook. Mark the run cleaned first, then fire the hook.
        completeCleanupBookkeeping({
            runId: giveUpParams.runId,
            entry: giveUpParams.entry,
            cleanup: giveUpParams.entry.cleanup,
            completedAt: Date.now(),
        });
        await emitCompletionEndedHookIfNeeded(giveUpParams.entry, completionReason);
    };
    const beginSubagentCleanup = (runId) => {
        const entry = params.runs.get(runId);
        if (!entry) {
            return false;
        }
        if (entry.cleanupCompletedAt || entry.cleanupHandled) {
            return false;
        }
        entry.cleanupHandled = true;
        params.persist();
        return true;
    };
    const retryDeferredCompletedAnnounces = (excludeRunId) => {
        const now = Date.now();
        for (const [runId, entry] of params.runs.entries()) {
            if (excludeRunId && runId === excludeRunId) {
                continue;
            }
            if (typeof entry.endedAt !== "number") {
                continue;
            }
            if (entry.cleanupCompletedAt || entry.cleanupHandled) {
                continue;
            }
            if (params.suppressAnnounceForSteerRestart(entry)) {
                continue;
            }
            const endedAgo = now - (entry.endedAt ?? now);
            if (entry.expectsCompletionMessage !== true && endedAgo > subagent_registry_helpers_js_1.ANNOUNCE_EXPIRY_MS) {
                if (!beginSubagentCleanup(runId)) {
                    continue;
                }
                void finalizeResumedAnnounceGiveUp({
                    runId,
                    entry,
                    reason: "expiry",
                }).catch((error) => {
                    runtime_js_1.defaultRuntime.log(`[warn] Subagent expiry finalize failed during deferred retry for run ${runId}: ${String(error)}`);
                    const current = params.runs.get(runId);
                    if (!current || current.cleanupCompletedAt) {
                        return;
                    }
                    current.cleanupHandled = false;
                    params.persist();
                });
                continue;
            }
            params.resumedRuns.delete(runId);
            params.resumeSubagentRun(runId);
        }
    };
    const completeCleanupBookkeeping = (cleanupParams) => {
        if (cleanupParams.cleanup === "delete") {
            params.clearPendingLifecycleError(cleanupParams.runId);
            void params.notifyContextEngineSubagentEnded({
                childSessionKey: cleanupParams.entry.childSessionKey,
                reason: "deleted",
                workspaceDir: cleanupParams.entry.workspaceDir,
            });
            params.runs.delete(cleanupParams.runId);
            params.persist();
            retryDeferredCompletedAnnounces(cleanupParams.runId);
            return;
        }
        void params.notifyContextEngineSubagentEnded({
            childSessionKey: cleanupParams.entry.childSessionKey,
            reason: "completed",
            workspaceDir: cleanupParams.entry.workspaceDir,
        });
        cleanupParams.entry.cleanupCompletedAt = cleanupParams.completedAt;
        params.persist();
        retryDeferredCompletedAnnounces(cleanupParams.runId);
    };
    const finalizeSubagentCleanup = async (runId, cleanup, didAnnounce, options) => {
        const entry = params.runs.get(runId);
        if (!entry) {
            return;
        }
        if (didAnnounce) {
            if (!options?.skipAnnounce) {
                entry.completionAnnouncedAt = Date.now();
                params.persist();
            }
            safeSetSubagentTaskDeliveryStatus({
                runId,
                childSessionKey: entry.childSessionKey,
                deliveryStatus: "delivered",
            });
            entry.wakeOnDescendantSettle = undefined;
            entry.fallbackFrozenResultText = undefined;
            entry.fallbackFrozenResultCapturedAt = undefined;
            const completionReason = (0, subagent_registry_cleanup_js_1.resolveCleanupCompletionReason)(entry);
            await emitCompletionEndedHookIfNeeded(entry, completionReason);
            const shouldDeleteAttachments = cleanup === "delete" || !entry.retainAttachmentsOnKeep;
            if (shouldDeleteAttachments) {
                await (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
            }
            if (cleanup === "delete") {
                entry.frozenResultText = undefined;
                entry.frozenResultCapturedAt = undefined;
            }
            completeCleanupBookkeeping({
                runId,
                entry,
                cleanup,
                completedAt: Date.now(),
            });
            return;
        }
        const now = Date.now();
        const deferredDecision = (0, subagent_registry_cleanup_js_1.resolveDeferredCleanupDecision)({
            entry,
            now,
            activeDescendantRuns: Math.max(0, params.countPendingDescendantRuns(entry.childSessionKey)),
            announceExpiryMs: subagent_registry_helpers_js_1.ANNOUNCE_EXPIRY_MS,
            announceCompletionHardExpiryMs: subagent_registry_helpers_js_1.ANNOUNCE_COMPLETION_HARD_EXPIRY_MS,
            maxAnnounceRetryCount: subagent_registry_helpers_js_1.MAX_ANNOUNCE_RETRY_COUNT,
            deferDescendantDelayMs: subagent_registry_helpers_js_1.MIN_ANNOUNCE_RETRY_DELAY_MS,
            resolveAnnounceRetryDelayMs: subagent_registry_helpers_js_1.resolveAnnounceRetryDelayMs,
        });
        if (deferredDecision.kind === "defer-descendants") {
            entry.lastAnnounceRetryAt = now;
            entry.wakeOnDescendantSettle = true;
            entry.cleanupHandled = false;
            params.resumedRuns.delete(runId);
            params.persist();
            scheduleResumeSubagentRun(runId, entry, deferredDecision.delayMs);
            return;
        }
        if (deferredDecision.retryCount != null) {
            entry.announceRetryCount = deferredDecision.retryCount;
            entry.lastAnnounceRetryAt = now;
        }
        if (deferredDecision.kind === "give-up") {
            safeSetSubagentTaskDeliveryStatus({
                runId,
                childSessionKey: entry.childSessionKey,
                deliveryStatus: "failed",
            });
            entry.wakeOnDescendantSettle = undefined;
            entry.fallbackFrozenResultText = undefined;
            entry.fallbackFrozenResultCapturedAt = undefined;
            const shouldDeleteAttachments = cleanup === "delete" || !entry.retainAttachmentsOnKeep;
            if (shouldDeleteAttachments) {
                await (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
            }
            const completionReason = (0, subagent_registry_cleanup_js_1.resolveCleanupCompletionReason)(entry);
            (0, subagent_registry_helpers_js_1.logAnnounceGiveUp)(entry, deferredDecision.reason);
            // Giving up on announce delivery is terminal for cleanup even if the
            // best-effort hook is still resolving.
            completeCleanupBookkeeping({
                runId,
                entry,
                cleanup,
                completedAt: now,
            });
            await emitCompletionEndedHookIfNeeded(entry, completionReason);
            return;
        }
        entry.cleanupHandled = false;
        params.resumedRuns.delete(runId);
        params.persist();
        if (deferredDecision.resumeDelayMs == null) {
            return;
        }
        scheduleResumeSubagentRun(runId, entry, deferredDecision.resumeDelayMs);
    };
    const startSubagentAnnounceCleanupFlow = (runId, entry) => {
        if (typeof entry.completionAnnouncedAt === "number") {
            if (!beginSubagentCleanup(runId)) {
                return false;
            }
            void finalizeSubagentCleanup(runId, entry.cleanup, true, {
                skipAnnounce: true,
            }).catch((err) => {
                runtime_js_1.defaultRuntime.log(`[warn] subagent cleanup finalize failed (${runId}): ${String(err)}`);
                const current = params.runs.get(runId);
                if (!current || current.cleanupCompletedAt) {
                    return;
                }
                current.cleanupHandled = false;
                params.persist();
            });
            return true;
        }
        if (!beginSubagentCleanup(runId)) {
            return false;
        }
        const requesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(entry.requesterOrigin);
        const finalizeAnnounceCleanup = (didAnnounce) => {
            void finalizeSubagentCleanup(runId, entry.cleanup, didAnnounce).catch((err) => {
                runtime_js_1.defaultRuntime.log(`[warn] subagent cleanup finalize failed (${runId}): ${String(err)}`);
                const current = params.runs.get(runId);
                if (!current || current.cleanupCompletedAt) {
                    return;
                }
                current.cleanupHandled = false;
                params.persist();
            });
        };
        void params
            .runSubagentAnnounceFlow({
            childSessionKey: entry.childSessionKey,
            childRunId: entry.runId,
            requesterSessionKey: entry.requesterSessionKey,
            requesterOrigin,
            requesterDisplayKey: entry.requesterDisplayKey,
            task: entry.task,
            timeoutMs: params.subagentAnnounceTimeoutMs,
            cleanup: entry.cleanup,
            roundOneReply: entry.frozenResultText ?? undefined,
            fallbackReply: entry.fallbackFrozenResultText ?? undefined,
            waitForCompletion: false,
            startedAt: entry.startedAt,
            endedAt: entry.endedAt,
            label: entry.label,
            outcome: entry.outcome,
            spawnMode: entry.spawnMode,
            expectsCompletionMessage: entry.expectsCompletionMessage,
            wakeOnDescendantSettle: entry.wakeOnDescendantSettle === true,
        })
            .then((didAnnounce) => {
            finalizeAnnounceCleanup(didAnnounce);
        })
            .catch((error) => {
            runtime_js_1.defaultRuntime.log(`[warn] Subagent announce flow failed during cleanup for run ${runId}: ${String(error)}`);
            finalizeAnnounceCleanup(false);
        });
        return true;
    };
    const completeSubagentRun = async (completeParams) => {
        params.clearPendingLifecycleError(completeParams.runId);
        const entry = params.runs.get(completeParams.runId);
        if (!entry) {
            return;
        }
        let mutated = false;
        if (completeParams.reason === subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE &&
            entry.suppressAnnounceReason === "killed" &&
            (entry.cleanupHandled || typeof entry.cleanupCompletedAt === "number")) {
            entry.suppressAnnounceReason = undefined;
            entry.cleanupHandled = false;
            entry.cleanupCompletedAt = undefined;
            entry.completionAnnouncedAt = undefined;
            mutated = true;
        }
        const endedAt = typeof completeParams.endedAt === "number" ? completeParams.endedAt : Date.now();
        if (entry.endedAt !== endedAt) {
            entry.endedAt = endedAt;
            mutated = true;
        }
        if (!(0, subagent_registry_completion_js_1.runOutcomesEqual)(entry.outcome, completeParams.outcome)) {
            entry.outcome = completeParams.outcome;
            mutated = true;
        }
        if (entry.endedReason !== completeParams.reason) {
            entry.endedReason = completeParams.reason;
            mutated = true;
        }
        if (await freezeRunResultAtCompletion(entry)) {
            mutated = true;
        }
        if (mutated) {
            params.persist();
        }
        safeFinalizeSubagentTaskRun({
            entry,
            outcome: completeParams.outcome,
        });
        try {
            await (0, subagent_registry_helpers_js_1.persistSubagentSessionTiming)(entry);
        }
        catch (err) {
            params.warn("failed to persist subagent session timing", {
                err,
                runId: entry.runId,
                childSessionKey: entry.childSessionKey,
            });
        }
        const suppressedForSteerRestart = params.suppressAnnounceForSteerRestart(entry);
        if (mutated && !suppressedForSteerRestart) {
            (0, session_lifecycle_events_js_1.emitSessionLifecycleEvent)({
                sessionKey: entry.childSessionKey,
                reason: "subagent-status",
                parentSessionKey: entry.requesterSessionKey,
                label: entry.label,
            });
        }
        const shouldEmitEndedHook = !suppressedForSteerRestart &&
            params.shouldEmitEndedHookForRun({
                entry,
                reason: completeParams.reason,
            });
        const shouldDeferEndedHook = shouldEmitEndedHook &&
            completeParams.triggerCleanup &&
            entry.expectsCompletionMessage === true &&
            !suppressedForSteerRestart;
        if (!shouldDeferEndedHook && shouldEmitEndedHook) {
            await params.emitSubagentEndedHookForRun({
                entry,
                reason: completeParams.reason,
                sendFarewell: completeParams.sendFarewell,
                accountId: completeParams.accountId,
            });
        }
        if (!completeParams.triggerCleanup || suppressedForSteerRestart) {
            return;
        }
        await (params.cleanupBrowserSessionsForLifecycleEnd ?? browser_lifecycle_cleanup_js_1.cleanupBrowserSessionsForLifecycleEnd)({
            sessionKeys: [entry.childSessionKey],
            onWarn: (msg) => params.warn(msg, { runId: entry.runId }),
        });
        startSubagentAnnounceCleanupFlow(completeParams.runId, entry);
    };
    return {
        clearScheduledResumeTimers,
        completeCleanupBookkeeping,
        completeSubagentRun,
        finalizeResumedAnnounceGiveUp,
        refreshFrozenResultFromSession,
        startSubagentAnnounceCleanupFlow,
    };
}
