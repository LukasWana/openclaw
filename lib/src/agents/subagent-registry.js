"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.resolveSubagentSessionStatus = exports.getSubagentSessionStartedAt = exports.getSubagentSessionRuntimeMs = void 0;
exports.scheduleSubagentOrphanRecovery = scheduleSubagentOrphanRecovery;
exports.markSubagentRunForSteerRestart = markSubagentRunForSteerRestart;
exports.clearSubagentRunSteerRestart = clearSubagentRunSteerRestart;
exports.replaceSubagentRunAfterSteer = replaceSubagentRunAfterSteer;
exports.registerSubagentRun = registerSubagentRun;
exports.resetSubagentRegistryForTests = resetSubagentRegistryForTests;
exports.addSubagentRunForTests = addSubagentRunForTests;
exports.releaseSubagentRun = releaseSubagentRun;
exports.resolveRequesterForChildSession = resolveRequesterForChildSession;
exports.isSubagentSessionRunActive = isSubagentSessionRunActive;
exports.shouldIgnorePostCompletionAnnounceForSession = shouldIgnorePostCompletionAnnounceForSession;
exports.markSubagentRunTerminated = markSubagentRunTerminated;
exports.listSubagentRunsForRequester = listSubagentRunsForRequester;
exports.listSubagentRunsForController = listSubagentRunsForController;
exports.countActiveRunsForSession = countActiveRunsForSession;
exports.countActiveDescendantRuns = countActiveDescendantRuns;
exports.countPendingDescendantRuns = countPendingDescendantRuns;
exports.countPendingDescendantRunsExcludingRun = countPendingDescendantRunsExcludingRun;
exports.listDescendantRunsForRequester = listDescendantRunsForRequester;
exports.getSubagentRunByChildSessionKey = getSubagentRunByChildSessionKey;
exports.getLatestSubagentRunByChildSessionKey = getLatestSubagentRunByChildSessionKey;
exports.initSubagentRegistry = initSubagentRegistry;
const browser_lifecycle_cleanup_js_1 = require("../browser-lifecycle-cleanup.js");
const config_js_1 = require("../config/config.js");
const call_js_1 = require("../gateway/call.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const runtime_import_js_1 = require("../shared/runtime-import.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const subagent_announce_queue_js_1 = require("./subagent-announce-queue.js");
const subagentAnnounceModule = __importStar(require("./subagent-announce.js"));
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
const subagent_registry_completion_js_1 = require("./subagent-registry-completion.js");
const subagent_registry_helpers_js_1 = require("./subagent-registry-helpers.js");
const subagent_registry_lifecycle_js_1 = require("./subagent-registry-lifecycle.js");
const subagent_registry_memory_js_1 = require("./subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("./subagent-registry-queries.js");
const subagent_registry_run_manager_js_1 = require("./subagent-registry-run-manager.js");
const subagent_registry_state_js_1 = require("./subagent-registry-state.js");
const subagent_registry_steer_runtime_js_1 = require("./subagent-registry-steer-runtime.js");
const timeout_js_1 = require("./timeout.js");
var subagent_registry_helpers_js_2 = require("./subagent-registry-helpers.js");
Object.defineProperty(exports, "getSubagentSessionRuntimeMs", { enumerable: true, get: function () { return subagent_registry_helpers_js_2.getSubagentSessionRuntimeMs; } });
Object.defineProperty(exports, "getSubagentSessionStartedAt", { enumerable: true, get: function () { return subagent_registry_helpers_js_2.getSubagentSessionStartedAt; } });
Object.defineProperty(exports, "resolveSubagentSessionStatus", { enumerable: true, get: function () { return subagent_registry_helpers_js_2.resolveSubagentSessionStatus; } });
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/subagent-registry");
const defaultSubagentRegistryDeps = {
    callGateway: call_js_1.callGateway,
    captureSubagentCompletionReply: (sessionKey) => subagentAnnounceModule.captureSubagentCompletionReply(sessionKey),
    cleanupBrowserSessionsForLifecycleEnd: browser_lifecycle_cleanup_js_1.cleanupBrowserSessionsForLifecycleEnd,
    getSubagentRunsSnapshotForRead: subagent_registry_state_js_1.getSubagentRunsSnapshotForRead,
    loadConfig: config_js_1.loadConfig,
    onAgentEvent: agent_events_js_1.onAgentEvent,
    persistSubagentRunsToDisk: subagent_registry_state_js_1.persistSubagentRunsToDisk,
    resolveAgentTimeoutMs: timeout_js_1.resolveAgentTimeoutMs,
    restoreSubagentRunsFromDisk: subagent_registry_state_js_1.restoreSubagentRunsFromDisk,
    runSubagentAnnounceFlow: (params) => subagentAnnounceModule.runSubagentAnnounceFlow(params),
};
let subagentRegistryDeps = defaultSubagentRegistryDeps;
const SUBAGENT_REGISTRY_RUNTIME_SPEC = ["./subagent-registry.runtime", ".js"];
let contextEngineInitPromise = null;
let contextEngineRegistryPromise = null;
let runtimePluginsPromise = null;
let sweeper = null;
const resumeRetryTimers = new Set();
let sweepInProgress = false;
let listenerStarted = false;
let listenerStop = null;
// Use var to avoid TDZ when init runs across circular imports during bootstrap.
var restoreAttempted = false;
const ORPHAN_RECOVERY_DEBOUNCE_MS = 1000;
let lastOrphanRecoveryScheduleAt = 0;
const SUBAGENT_ANNOUNCE_TIMEOUT_MS = 120000;
/**
 * Embedded runs can emit transient lifecycle `error` events while provider/model
 * retry is still in progress. Defer terminal error cleanup briefly so a
 * subsequent lifecycle `start` / `end` can cancel premature failure announces.
 */
const LIFECYCLE_ERROR_RETRY_GRACE_MS = 15000;
/** Absolute TTL for session-mode runs after cleanup completes (no archiveAtMs). */
const SESSION_RUN_TTL_MS = 5 * 60000; // 5 minutes
/** Absolute TTL for orphaned pendingLifecycleError entries. */
const PENDING_ERROR_TTL_MS = 5 * 60000; // 5 minutes
function loadContextEngineInitModule() {
    contextEngineInitPromise ?? (contextEngineInitPromise = (0, runtime_import_js_1.importRuntimeModule)(import.meta.url, SUBAGENT_REGISTRY_RUNTIME_SPEC));
    return contextEngineInitPromise;
}
function loadContextEngineRegistryModule() {
    contextEngineRegistryPromise ?? (contextEngineRegistryPromise = (0, runtime_import_js_1.importRuntimeModule)(import.meta.url, SUBAGENT_REGISTRY_RUNTIME_SPEC));
    return contextEngineRegistryPromise;
}
function loadRuntimePluginsModule() {
    runtimePluginsPromise ?? (runtimePluginsPromise = (0, runtime_import_js_1.importRuntimeModule)(import.meta.url, SUBAGENT_REGISTRY_RUNTIME_SPEC));
    return runtimePluginsPromise;
}
async function ensureSubagentRegistryPluginRuntimeLoaded(params) {
    const ensureRuntimePluginsLoaded = subagentRegistryDeps.ensureRuntimePluginsLoaded;
    if (ensureRuntimePluginsLoaded) {
        ensureRuntimePluginsLoaded(params);
        return;
    }
    (await loadRuntimePluginsModule()).ensureRuntimePluginsLoaded(params);
}
async function resolveSubagentRegistryContextEngine(cfg) {
    const initModule = await loadContextEngineInitModule();
    const registryModule = await loadContextEngineRegistryModule();
    const ensureContextEnginesInitialized = subagentRegistryDeps.ensureContextEnginesInitialized ??
        initModule.ensureContextEnginesInitialized;
    const resolveContextEngine = subagentRegistryDeps.resolveContextEngine ?? registryModule.resolveContextEngine;
    ensureContextEnginesInitialized();
    return await resolveContextEngine(cfg);
}
function persistSubagentRuns() {
    subagentRegistryDeps.persistSubagentRunsToDisk(subagent_registry_memory_js_1.subagentRuns);
}
function scheduleSubagentOrphanRecovery(params) {
    const now = Date.now();
    if (now - lastOrphanRecoveryScheduleAt < ORPHAN_RECOVERY_DEBOUNCE_MS) {
        return;
    }
    lastOrphanRecoveryScheduleAt = now;
    void Promise.resolve().then(() => __importStar(require("./subagent-orphan-recovery.js"))).then(({ scheduleOrphanRecovery }) => {
        scheduleOrphanRecovery({
            getActiveRuns: () => subagent_registry_memory_js_1.subagentRuns,
            delayMs: params?.delayMs,
            maxRetries: params?.maxRetries,
        });
    }, () => {
        // Ignore import failures — orphan recovery is best-effort.
    });
}
const resumedRuns = new Set();
const endedHookInFlightRunIds = new Set();
const pendingLifecycleErrorByRunId = new Map();
function clearPendingLifecycleError(runId) {
    const pending = pendingLifecycleErrorByRunId.get(runId);
    if (!pending) {
        return;
    }
    clearTimeout(pending.timer);
    pendingLifecycleErrorByRunId.delete(runId);
}
function clearAllPendingLifecycleErrors() {
    for (const pending of pendingLifecycleErrorByRunId.values()) {
        clearTimeout(pending.timer);
    }
    pendingLifecycleErrorByRunId.clear();
}
function schedulePendingLifecycleError(params) {
    clearPendingLifecycleError(params.runId);
    const timer = setTimeout(() => {
        const pending = pendingLifecycleErrorByRunId.get(params.runId);
        if (!pending || pending.timer !== timer) {
            return;
        }
        pendingLifecycleErrorByRunId.delete(params.runId);
        const entry = subagent_registry_memory_js_1.subagentRuns.get(params.runId);
        if (!entry) {
            return;
        }
        if (entry.endedReason === subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE || entry.outcome?.status === "ok") {
            return;
        }
        void completeSubagentRun({
            runId: params.runId,
            endedAt: pending.endedAt,
            outcome: {
                status: "error",
                error: pending.error,
            },
            reason: subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_ERROR,
            sendFarewell: true,
            accountId: entry.requesterOrigin?.accountId,
            triggerCleanup: true,
        });
    }, LIFECYCLE_ERROR_RETRY_GRACE_MS);
    timer.unref?.();
    pendingLifecycleErrorByRunId.set(params.runId, {
        timer,
        endedAt: params.endedAt,
        error: params.error,
    });
}
async function notifyContextEngineSubagentEnded(params) {
    try {
        const cfg = subagentRegistryDeps.loadConfig();
        await ensureSubagentRegistryPluginRuntimeLoaded({
            config: cfg,
            workspaceDir: params.workspaceDir,
            allowGatewaySubagentBinding: true,
        });
        const engine = await resolveSubagentRegistryContextEngine(cfg);
        if (!engine.onSubagentEnded) {
            return;
        }
        await engine.onSubagentEnded(params);
    }
    catch (err) {
        log.warn("context-engine onSubagentEnded failed (best-effort)", { err });
    }
}
function suppressAnnounceForSteerRestart(entry) {
    return entry?.suppressAnnounceReason === "steer-restart";
}
function shouldKeepThreadBindingAfterRun(params) {
    if (params.reason === subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_KILLED) {
        return false;
    }
    return params.entry.spawnMode === "session";
}
function shouldEmitEndedHookForRun(params) {
    return !shouldKeepThreadBindingAfterRun(params);
}
async function emitSubagentEndedHookForRun(params) {
    if (params.entry.endedHookEmittedAt) {
        return;
    }
    const cfg = subagentRegistryDeps.loadConfig();
    await ensureSubagentRegistryPluginRuntimeLoaded({
        config: cfg,
        workspaceDir: params.entry.workspaceDir,
        allowGatewaySubagentBinding: true,
    });
    const reason = params.reason ?? params.entry.endedReason ?? subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE;
    const outcome = (0, subagent_registry_completion_js_1.resolveLifecycleOutcomeFromRunOutcome)(params.entry.outcome);
    const error = params.entry.outcome?.status === "error" ? params.entry.outcome.error : undefined;
    await (0, subagent_registry_completion_js_1.emitSubagentEndedHookOnce)({
        entry: params.entry,
        reason,
        sendFarewell: params.sendFarewell,
        accountId: params.accountId ?? params.entry.requesterOrigin?.accountId,
        outcome,
        error,
        inFlightRunIds: endedHookInFlightRunIds,
        persist: persistSubagentRuns,
    });
}
const subagentLifecycleController = (0, subagent_registry_lifecycle_js_1.createSubagentRegistryLifecycleController)({
    runs: subagent_registry_memory_js_1.subagentRuns,
    resumedRuns,
    subagentAnnounceTimeoutMs: SUBAGENT_ANNOUNCE_TIMEOUT_MS,
    persist: persistSubagentRuns,
    clearPendingLifecycleError,
    countPendingDescendantRuns,
    suppressAnnounceForSteerRestart,
    shouldEmitEndedHookForRun,
    emitSubagentEndedHookForRun,
    notifyContextEngineSubagentEnded,
    resumeSubagentRun,
    captureSubagentCompletionReply: (sessionKey) => subagentRegistryDeps.captureSubagentCompletionReply(sessionKey),
    cleanupBrowserSessionsForLifecycleEnd: (args) => subagentRegistryDeps.cleanupBrowserSessionsForLifecycleEnd(args),
    runSubagentAnnounceFlow: (params) => subagentRegistryDeps.runSubagentAnnounceFlow(params),
    warn: (message, meta) => log.warn(message, meta),
});
const { clearScheduledResumeTimers, completeCleanupBookkeeping, completeSubagentRun, finalizeResumedAnnounceGiveUp, refreshFrozenResultFromSession, startSubagentAnnounceCleanupFlow, } = subagentLifecycleController;
function resumeSubagentRun(runId) {
    if (!runId || resumedRuns.has(runId)) {
        return;
    }
    const entry = subagent_registry_memory_js_1.subagentRuns.get(runId);
    if (!entry) {
        return;
    }
    if (entry.cleanupCompletedAt) {
        return;
    }
    // Skip entries that have exhausted their retry budget or expired (#18264).
    if ((entry.announceRetryCount ?? 0) >= subagent_registry_helpers_js_1.MAX_ANNOUNCE_RETRY_COUNT) {
        void finalizeResumedAnnounceGiveUp({
            runId,
            entry,
            reason: "retry-limit",
        });
        return;
    }
    if (entry.expectsCompletionMessage !== true &&
        typeof entry.endedAt === "number" &&
        Date.now() - entry.endedAt > subagent_registry_helpers_js_1.ANNOUNCE_EXPIRY_MS) {
        void finalizeResumedAnnounceGiveUp({
            runId,
            entry,
            reason: "expiry",
        });
        return;
    }
    const now = Date.now();
    const delayMs = (0, subagent_registry_helpers_js_1.resolveAnnounceRetryDelayMs)(entry.announceRetryCount ?? 0);
    const earliestRetryAt = (entry.lastAnnounceRetryAt ?? 0) + delayMs;
    if (entry.expectsCompletionMessage === true &&
        entry.lastAnnounceRetryAt &&
        now < earliestRetryAt) {
        const waitMs = Math.max(1, earliestRetryAt - now);
        const scheduledEntry = entry;
        const timer = setTimeout(() => {
            resumeRetryTimers.delete(timer);
            if (subagent_registry_memory_js_1.subagentRuns.get(runId) !== scheduledEntry) {
                return;
            }
            resumedRuns.delete(runId);
            resumeSubagentRun(runId);
        }, waitMs);
        timer.unref?.();
        resumeRetryTimers.add(timer);
        resumedRuns.add(runId);
        return;
    }
    if (typeof entry.endedAt === "number" && entry.endedAt > 0) {
        const orphanReason = (0, subagent_registry_helpers_js_1.resolveSubagentRunOrphanReason)({ entry });
        if (orphanReason) {
            if ((0, subagent_registry_helpers_js_1.reconcileOrphanedRun)({
                runId,
                entry,
                reason: orphanReason,
                source: "resume",
                runs: subagent_registry_memory_js_1.subagentRuns,
                resumedRuns,
            })) {
                persistSubagentRuns();
            }
            return;
        }
        if (suppressAnnounceForSteerRestart(entry)) {
            resumedRuns.add(runId);
            return;
        }
        if (!startSubagentAnnounceCleanupFlow(runId, entry)) {
            return;
        }
        resumedRuns.add(runId);
        return;
    }
    // Wait for completion again after restart.
    const cfg = subagentRegistryDeps.loadConfig();
    const waitTimeoutMs = resolveSubagentWaitTimeoutMs(cfg, entry.runTimeoutSeconds);
    void subagentRunManager.waitForSubagentCompletion(runId, waitTimeoutMs, entry);
    resumedRuns.add(runId);
}
function restoreSubagentRunsOnce() {
    if (restoreAttempted) {
        return;
    }
    restoreAttempted = true;
    try {
        const restoredCount = subagentRegistryDeps.restoreSubagentRunsFromDisk({
            runs: subagent_registry_memory_js_1.subagentRuns,
            mergeOnly: true,
        });
        if (restoredCount === 0) {
            return;
        }
        if ((0, subagent_registry_helpers_js_1.reconcileOrphanedRestoredRuns)({
            runs: subagent_registry_memory_js_1.subagentRuns,
            resumedRuns,
        })) {
            persistSubagentRuns();
        }
        if (subagent_registry_memory_js_1.subagentRuns.size === 0) {
            return;
        }
        // Resume pending work.
        ensureListener();
        // Always start sweeper — session-mode runs (no archiveAtMs) also need TTL cleanup.
        startSweeper();
        for (const runId of subagent_registry_memory_js_1.subagentRuns.keys()) {
            resumeSubagentRun(runId);
        }
        // Cold-start restore path: queue the same recovery pass that restart
        // startup also uses so resumed children are handled through one seam.
        scheduleSubagentOrphanRecovery();
    }
    catch {
        // ignore restore failures
    }
}
function resolveSubagentWaitTimeoutMs(cfg, runTimeoutSeconds) {
    return subagentRegistryDeps.resolveAgentTimeoutMs({
        cfg,
        overrideSeconds: runTimeoutSeconds ?? 0,
    });
}
function startSweeper() {
    if (sweeper) {
        return;
    }
    sweeper = setInterval(() => {
        if (sweepInProgress) {
            return;
        }
        void sweepSubagentRuns();
    }, 60000);
    sweeper.unref?.();
}
function stopSweeper() {
    if (!sweeper) {
        return;
    }
    clearInterval(sweeper);
    sweeper = null;
}
async function sweepSubagentRuns() {
    if (sweepInProgress) {
        return;
    }
    sweepInProgress = true;
    try {
        const now = Date.now();
        let mutated = false;
        for (const [runId, entry] of subagent_registry_memory_js_1.subagentRuns.entries()) {
            // Session-mode runs have no archiveAtMs — apply absolute TTL after cleanup completes.
            // Use cleanupCompletedAt (not endedAt) to avoid interrupting deferred cleanup flows.
            if (!entry.archiveAtMs) {
                if (typeof entry.cleanupCompletedAt === "number" &&
                    now - entry.cleanupCompletedAt > SESSION_RUN_TTL_MS) {
                    clearPendingLifecycleError(runId);
                    void notifyContextEngineSubagentEnded({
                        childSessionKey: entry.childSessionKey,
                        reason: "swept",
                        workspaceDir: entry.workspaceDir,
                    });
                    subagent_registry_memory_js_1.subagentRuns.delete(runId);
                    mutated = true;
                    if (!entry.retainAttachmentsOnKeep) {
                        await (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
                    }
                }
                continue;
            }
            if (entry.archiveAtMs > now) {
                continue;
            }
            clearPendingLifecycleError(runId);
            try {
                await subagentRegistryDeps.callGateway({
                    method: "sessions.delete",
                    params: {
                        key: entry.childSessionKey,
                        deleteTranscript: true,
                        emitLifecycleHooks: false,
                    },
                    timeoutMs: 10000,
                });
            }
            catch (err) {
                log.warn("sessions.delete failed during subagent sweep; keeping run for retry", {
                    runId,
                    childSessionKey: entry.childSessionKey,
                    err,
                });
                continue;
            }
            subagent_registry_memory_js_1.subagentRuns.delete(runId);
            mutated = true;
            // Archive/purge is terminal for the run record; remove any retained attachments too.
            await (0, subagent_registry_helpers_js_1.safeRemoveAttachmentsDir)(entry);
            void notifyContextEngineSubagentEnded({
                childSessionKey: entry.childSessionKey,
                reason: "swept",
                workspaceDir: entry.workspaceDir,
            });
        }
        // Sweep orphaned pendingLifecycleError entries (absolute TTL).
        for (const [runId, pending] of pendingLifecycleErrorByRunId.entries()) {
            if (now - pending.endedAt > PENDING_ERROR_TTL_MS) {
                clearPendingLifecycleError(runId);
            }
        }
        if (mutated) {
            persistSubagentRuns();
        }
        if (subagent_registry_memory_js_1.subagentRuns.size === 0) {
            stopSweeper();
        }
    }
    finally {
        sweepInProgress = false;
    }
}
function ensureListener() {
    if (listenerStarted) {
        return;
    }
    listenerStarted = true;
    listenerStop = subagentRegistryDeps.onAgentEvent((evt) => {
        void (async () => {
            if (!evt || evt.stream !== "lifecycle") {
                return;
            }
            const phase = evt.data?.phase;
            const entry = subagent_registry_memory_js_1.subagentRuns.get(evt.runId);
            if (!entry) {
                if (phase === "end" && typeof evt.sessionKey === "string") {
                    await refreshFrozenResultFromSession(evt.sessionKey);
                }
                return;
            }
            if (phase === "start") {
                clearPendingLifecycleError(evt.runId);
                const startedAt = typeof evt.data?.startedAt === "number" ? evt.data.startedAt : undefined;
                if (startedAt) {
                    entry.startedAt = startedAt;
                    if (typeof entry.sessionStartedAt !== "number") {
                        entry.sessionStartedAt = startedAt;
                    }
                    persistSubagentRuns();
                }
                return;
            }
            if (phase !== "end" && phase !== "error") {
                return;
            }
            const endedAt = typeof evt.data?.endedAt === "number" ? evt.data.endedAt : Date.now();
            const error = typeof evt.data?.error === "string" ? evt.data.error : undefined;
            if (phase === "error") {
                schedulePendingLifecycleError({
                    runId: evt.runId,
                    endedAt,
                    error,
                });
                return;
            }
            clearPendingLifecycleError(evt.runId);
            const outcome = evt.data?.aborted
                ? { status: "timeout" }
                : { status: "ok" };
            await completeSubagentRun({
                runId: evt.runId,
                endedAt,
                outcome,
                reason: subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_COMPLETE,
                sendFarewell: true,
                accountId: entry.requesterOrigin?.accountId,
                triggerCleanup: true,
            });
        })();
    });
}
const subagentRunManager = (0, subagent_registry_run_manager_js_1.createSubagentRunManager)({
    runs: subagent_registry_memory_js_1.subagentRuns,
    resumedRuns,
    endedHookInFlightRunIds,
    persist: persistSubagentRuns,
    callGateway: (request) => subagentRegistryDeps.callGateway(request),
    loadConfig: () => subagentRegistryDeps.loadConfig(),
    ensureRuntimePluginsLoaded: (args) => ensureSubagentRegistryPluginRuntimeLoaded(args),
    ensureListener,
    startSweeper,
    stopSweeper,
    resumeSubagentRun,
    clearPendingLifecycleError,
    resolveSubagentWaitTimeoutMs,
    notifyContextEngineSubagentEnded,
    completeCleanupBookkeeping,
    completeSubagentRun,
});
(0, subagent_registry_steer_runtime_js_1.configureSubagentRegistrySteerRuntime)({
    replaceSubagentRunAfterSteer: (params) => subagentRunManager.replaceSubagentRunAfterSteer(params),
});
function markSubagentRunForSteerRestart(runId) {
    return subagentRunManager.markSubagentRunForSteerRestart(runId);
}
function clearSubagentRunSteerRestart(runId) {
    return subagentRunManager.clearSubagentRunSteerRestart(runId);
}
function replaceSubagentRunAfterSteer(params) {
    return subagentRunManager.replaceSubagentRunAfterSteer(params);
}
function registerSubagentRun(params) {
    subagentRunManager.registerSubagentRun(params);
}
function resetSubagentRegistryForTests(opts) {
    clearScheduledResumeTimers();
    for (const timer of resumeRetryTimers) {
        clearTimeout(timer);
    }
    resumeRetryTimers.clear();
    subagent_registry_memory_js_1.subagentRuns.clear();
    resumedRuns.clear();
    endedHookInFlightRunIds.clear();
    clearAllPendingLifecycleErrors();
    contextEngineInitPromise = null;
    contextEngineRegistryPromise = null;
    runtimePluginsPromise = null;
    (0, subagent_announce_queue_js_1.resetAnnounceQueuesForTests)();
    stopSweeper();
    sweepInProgress = false;
    restoreAttempted = false;
    if (listenerStop) {
        listenerStop();
        listenerStop = null;
    }
    listenerStarted = false;
    if (opts?.persist !== false) {
        persistSubagentRuns();
    }
}
exports.__testing = {
    setDepsForTest(overrides) {
        subagentRegistryDeps = overrides
            ? {
                ...defaultSubagentRegistryDeps,
                ...overrides,
            }
            : defaultSubagentRegistryDeps;
    },
};
function addSubagentRunForTests(entry) {
    subagent_registry_memory_js_1.subagentRuns.set(entry.runId, entry);
}
function releaseSubagentRun(runId) {
    subagentRunManager.releaseSubagentRun(runId);
}
function findRunIdsByChildSessionKey(childSessionKey) {
    return (0, subagent_registry_queries_js_1.findRunIdsByChildSessionKeyFromRuns)(subagent_registry_memory_js_1.subagentRuns, childSessionKey);
}
function resolveRequesterForChildSession(childSessionKey) {
    const resolved = (0, subagent_registry_queries_js_1.resolveRequesterForChildSessionFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), childSessionKey);
    if (!resolved) {
        return null;
    }
    return {
        requesterSessionKey: resolved.requesterSessionKey,
        requesterOrigin: (0, delivery_context_js_1.normalizeDeliveryContext)(resolved.requesterOrigin),
    };
}
function isSubagentSessionRunActive(childSessionKey) {
    const runIds = findRunIdsByChildSessionKey(childSessionKey);
    let latest;
    for (const runId of runIds) {
        const entry = subagent_registry_memory_js_1.subagentRuns.get(runId);
        if (!entry) {
            continue;
        }
        if (!latest || entry.createdAt > latest.createdAt) {
            latest = entry;
        }
    }
    return Boolean(latest && typeof latest.endedAt !== "number");
}
function shouldIgnorePostCompletionAnnounceForSession(childSessionKey) {
    return (0, subagent_registry_queries_js_1.shouldIgnorePostCompletionAnnounceForSessionFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), childSessionKey);
}
function markSubagentRunTerminated(params) {
    return subagentRunManager.markSubagentRunTerminated(params);
}
function listSubagentRunsForRequester(requesterSessionKey, options) {
    return (0, subagent_registry_queries_js_1.listRunsForRequesterFromRuns)(subagent_registry_memory_js_1.subagentRuns, requesterSessionKey, options);
}
function listSubagentRunsForController(controllerSessionKey) {
    return (0, subagent_registry_queries_js_1.listRunsForControllerFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), controllerSessionKey);
}
function countActiveRunsForSession(requesterSessionKey) {
    return (0, subagent_registry_queries_js_1.countActiveRunsForSessionFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), requesterSessionKey);
}
function countActiveDescendantRuns(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.countActiveDescendantRunsFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function countPendingDescendantRuns(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function countPendingDescendantRunsExcludingRun(rootSessionKey, excludeRunId) {
    return (0, subagent_registry_queries_js_1.countPendingDescendantRunsExcludingRunFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), rootSessionKey, excludeRunId);
}
function listDescendantRunsForRequester(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.listDescendantRunsForRequesterFromRuns)(subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function getSubagentRunByChildSessionKey(childSessionKey) {
    const key = childSessionKey.trim();
    if (!key) {
        return null;
    }
    let latestActive = null;
    let latestEnded = null;
    for (const entry of subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns).values()) {
        if (entry.childSessionKey !== key) {
            continue;
        }
        if (typeof entry.endedAt !== "number") {
            if (!latestActive || entry.createdAt > latestActive.createdAt) {
                latestActive = entry;
            }
            continue;
        }
        if (!latestEnded || entry.createdAt > latestEnded.createdAt) {
            latestEnded = entry;
        }
    }
    return latestActive ?? latestEnded;
}
function getLatestSubagentRunByChildSessionKey(childSessionKey) {
    const key = childSessionKey.trim();
    if (!key) {
        return null;
    }
    let latest = null;
    for (const entry of subagentRegistryDeps.getSubagentRunsSnapshotForRead(subagent_registry_memory_js_1.subagentRuns).values()) {
        if (entry.childSessionKey !== key) {
            continue;
        }
        if (!latest || entry.createdAt > latest.createdAt) {
            latest = entry;
        }
    }
    return latest;
}
function initSubagentRegistry() {
    restoreSubagentRunsOnce();
}
