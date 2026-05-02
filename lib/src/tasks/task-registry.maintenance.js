"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stopTaskRegistryMaintenanceForTests = void 0;
exports.reconcileTaskRecordForOperatorInspection = reconcileTaskRecordForOperatorInspection;
exports.reconcileInspectableTasks = reconcileInspectableTasks;
exports.getInspectableTaskRegistrySummary = getInspectableTaskRegistrySummary;
exports.getInspectableTaskAuditSummary = getInspectableTaskAuditSummary;
exports.reconcileTaskLookupToken = reconcileTaskLookupToken;
exports.previewTaskRegistryMaintenance = previewTaskRegistryMaintenance;
exports.runTaskRegistryMaintenance = runTaskRegistryMaintenance;
exports.sweepTaskRegistry = sweepTaskRegistry;
exports.startTaskRegistryMaintenance = startTaskRegistryMaintenance;
exports.stopTaskRegistryMaintenance = stopTaskRegistryMaintenance;
exports.setTaskRegistryMaintenanceRuntimeForTests = setTaskRegistryMaintenanceRuntimeForTests;
exports.resetTaskRegistryMaintenanceRuntimeForTests = resetTaskRegistryMaintenanceRuntimeForTests;
exports.getReconciledTaskById = getReconciledTaskById;
const session_meta_js_1 = require("../acp/runtime/session-meta.js");
const sessions_js_1 = require("../config/sessions.js");
const active_jobs_js_1 = require("../cron/active-jobs.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_chat_type_js_1 = require("../sessions/session-chat-type.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_internal_js_1 = require("./runtime-internal.js");
const task_registry_audit_js_1 = require("./task-registry.audit.js");
const task_registry_summary_js_1 = require("./task-registry.summary.js");
const TASK_RECONCILE_GRACE_MS = 5 * 60000;
const TASK_RETENTION_MS = 7 * 24 * 60 * 60000;
const TASK_SWEEP_INTERVAL_MS = 60000;
/**
 * Number of tasks to process before yielding to the event loop.
 * Keeps the main thread responsive during large sweeps.
 */
const SWEEP_YIELD_BATCH_SIZE = 25;
let sweeper = null;
let deferredSweep = null;
let sweepInProgress = false;
const defaultTaskRegistryMaintenanceRuntime = {
    readAcpSessionEntry: session_meta_js_1.readAcpSessionEntry,
    loadSessionStore: sessions_js_1.loadSessionStore,
    resolveStorePath: sessions_js_1.resolveStorePath,
    isCronJobActive: active_jobs_js_1.isCronJobActive,
    getAgentRunContext: agent_events_js_1.getAgentRunContext,
    parseAgentSessionKey: session_key_js_1.parseAgentSessionKey,
    deleteTaskRecordById: runtime_internal_js_1.deleteTaskRecordById,
    ensureTaskRegistryReady: runtime_internal_js_1.ensureTaskRegistryReady,
    getTaskById: runtime_internal_js_1.getTaskById,
    listTaskRecords: runtime_internal_js_1.listTaskRecords,
    markTaskLostById: runtime_internal_js_1.markTaskLostById,
    maybeDeliverTaskTerminalUpdate: runtime_internal_js_1.maybeDeliverTaskTerminalUpdate,
    resolveTaskForLookupToken: runtime_internal_js_1.resolveTaskForLookupToken,
    setTaskCleanupAfterById: runtime_internal_js_1.setTaskCleanupAfterById,
};
let taskRegistryMaintenanceRuntime = defaultTaskRegistryMaintenanceRuntime;
function findSessionEntryByKey(store, sessionKey) {
    const direct = store[sessionKey];
    if (direct) {
        return direct;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    for (const [key, entry] of Object.entries(store)) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key) === normalized) {
            return entry;
        }
    }
    return undefined;
}
function isActiveTask(task) {
    return task.status === "queued" || task.status === "running";
}
function isTerminalTask(task) {
    return !isActiveTask(task);
}
function hasLostGraceExpired(task, now) {
    const referenceAt = task.lastEventAt ?? task.startedAt ?? task.createdAt;
    return now - referenceAt >= TASK_RECONCILE_GRACE_MS;
}
function hasActiveCliRun(task) {
    const candidateRunIds = [task.sourceId, task.runId];
    for (const candidate of candidateRunIds) {
        const runId = candidate?.trim();
        if (runId && taskRegistryMaintenanceRuntime.getAgentRunContext(runId)) {
            return true;
        }
    }
    return false;
}
function hasBackingSession(task) {
    if (task.runtime === "cron") {
        const jobId = task.sourceId?.trim();
        return jobId ? taskRegistryMaintenanceRuntime.isCronJobActive(jobId) : false;
    }
    if (task.runtime === "cli" && hasActiveCliRun(task)) {
        return true;
    }
    const childSessionKey = task.childSessionKey?.trim();
    if (!childSessionKey) {
        return true;
    }
    if (task.runtime === "acp") {
        const acpEntry = taskRegistryMaintenanceRuntime.readAcpSessionEntry({
            sessionKey: childSessionKey,
        });
        if (!acpEntry || acpEntry.storeReadFailed) {
            return true;
        }
        return Boolean(acpEntry.entry);
    }
    if (task.runtime === "subagent" || task.runtime === "cli") {
        if (task.runtime === "cli") {
            const chatType = (0, session_chat_type_js_1.deriveSessionChatType)(childSessionKey);
            if (chatType === "channel" || chatType === "group" || chatType === "direct") {
                return false;
            }
        }
        const agentId = taskRegistryMaintenanceRuntime.parseAgentSessionKey(childSessionKey)?.agentId;
        const storePath = taskRegistryMaintenanceRuntime.resolveStorePath(undefined, { agentId });
        const store = taskRegistryMaintenanceRuntime.loadSessionStore(storePath);
        return Boolean(findSessionEntryByKey(store, childSessionKey));
    }
    return true;
}
function shouldMarkLost(task, now) {
    if (!isActiveTask(task)) {
        return false;
    }
    if (!hasLostGraceExpired(task, now)) {
        return false;
    }
    return !hasBackingSession(task);
}
function shouldPruneTerminalTask(task, now) {
    if (!isTerminalTask(task)) {
        return false;
    }
    if (typeof task.cleanupAfter === "number") {
        return now >= task.cleanupAfter;
    }
    const terminalAt = task.endedAt ?? task.lastEventAt ?? task.createdAt;
    return now - terminalAt >= TASK_RETENTION_MS;
}
function shouldStampCleanupAfter(task) {
    return isTerminalTask(task) && typeof task.cleanupAfter !== "number";
}
function resolveCleanupAfter(task) {
    const terminalAt = task.endedAt ?? task.lastEventAt ?? task.createdAt;
    return terminalAt + TASK_RETENTION_MS;
}
function markTaskLost(task, now) {
    const cleanupAfter = task.cleanupAfter ?? projectTaskLost(task, now).cleanupAfter;
    const updated = taskRegistryMaintenanceRuntime.markTaskLostById({
        taskId: task.taskId,
        endedAt: task.endedAt ?? now,
        lastEventAt: now,
        error: task.error ?? "backing session missing",
        cleanupAfter,
    }) ?? task;
    void taskRegistryMaintenanceRuntime.maybeDeliverTaskTerminalUpdate(updated.taskId);
    return updated;
}
function projectTaskLost(task, now) {
    const projected = {
        ...task,
        status: "lost",
        endedAt: task.endedAt ?? now,
        lastEventAt: now,
        error: task.error ?? "backing session missing",
    };
    return {
        ...projected,
        ...(typeof projected.cleanupAfter === "number"
            ? {}
            : { cleanupAfter: resolveCleanupAfter(projected) }),
    };
}
function reconcileTaskRecordForOperatorInspection(task) {
    const now = Date.now();
    if (!shouldMarkLost(task, now)) {
        return task;
    }
    return projectTaskLost(task, now);
}
function reconcileInspectableTasks() {
    taskRegistryMaintenanceRuntime.ensureTaskRegistryReady();
    return taskRegistryMaintenanceRuntime
        .listTaskRecords()
        .map((task) => reconcileTaskRecordForOperatorInspection(task));
}
(0, task_registry_audit_js_1.configureTaskAuditTaskProvider)(reconcileInspectableTasks);
function getInspectableTaskRegistrySummary() {
    return (0, task_registry_summary_js_1.summarizeTaskRecords)(reconcileInspectableTasks());
}
function getInspectableTaskAuditSummary() {
    const tasks = reconcileInspectableTasks();
    return (0, task_registry_audit_js_1.summarizeTaskAuditFindings)((0, task_registry_audit_js_1.listTaskAuditFindings)({ tasks }));
}
function reconcileTaskLookupToken(token) {
    taskRegistryMaintenanceRuntime.ensureTaskRegistryReady();
    const task = taskRegistryMaintenanceRuntime.resolveTaskForLookupToken(token);
    return task ? reconcileTaskRecordForOperatorInspection(task) : undefined;
}
function previewTaskRegistryMaintenance() {
    taskRegistryMaintenanceRuntime.ensureTaskRegistryReady();
    const now = Date.now();
    let reconciled = 0;
    let cleanupStamped = 0;
    let pruned = 0;
    for (const task of taskRegistryMaintenanceRuntime.listTaskRecords()) {
        if (shouldMarkLost(task, now)) {
            reconciled += 1;
            continue;
        }
        if (shouldPruneTerminalTask(task, now)) {
            pruned += 1;
            continue;
        }
        if (shouldStampCleanupAfter(task)) {
            cleanupStamped += 1;
        }
    }
    return { reconciled, cleanupStamped, pruned };
}
/**
 * Yield control back to the event loop so that pending I/O callbacks,
 * timers, and incoming requests can be processed between batches of
 * synchronous task-registry maintenance work.
 */
function yieldToEventLoop() {
    return new Promise((resolve) => setImmediate(resolve));
}
function startScheduledSweep() {
    if (sweepInProgress) {
        return;
    }
    sweepInProgress = true;
    const clearSweepInProgress = () => {
        sweepInProgress = false;
    };
    sweepTaskRegistry().then(clearSweepInProgress, clearSweepInProgress);
}
async function runTaskRegistryMaintenance() {
    taskRegistryMaintenanceRuntime.ensureTaskRegistryReady();
    const now = Date.now();
    let reconciled = 0;
    let cleanupStamped = 0;
    let pruned = 0;
    const tasks = taskRegistryMaintenanceRuntime.listTaskRecords();
    let processed = 0;
    for (const task of tasks) {
        const current = taskRegistryMaintenanceRuntime.getTaskById(task.taskId);
        if (!current) {
            continue;
        }
        if (shouldMarkLost(current, now)) {
            const next = markTaskLost(current, now);
            if (next.status === "lost") {
                reconciled += 1;
            }
            processed += 1;
            if (processed % SWEEP_YIELD_BATCH_SIZE === 0) {
                await yieldToEventLoop();
            }
            continue;
        }
        if (shouldPruneTerminalTask(current, now) &&
            taskRegistryMaintenanceRuntime.deleteTaskRecordById(current.taskId)) {
            pruned += 1;
            processed += 1;
            if (processed % SWEEP_YIELD_BATCH_SIZE === 0) {
                await yieldToEventLoop();
            }
            continue;
        }
        if (shouldStampCleanupAfter(current) &&
            taskRegistryMaintenanceRuntime.setTaskCleanupAfterById({
                taskId: current.taskId,
                cleanupAfter: resolveCleanupAfter(current),
            })) {
            cleanupStamped += 1;
        }
        processed += 1;
        if (processed % SWEEP_YIELD_BATCH_SIZE === 0) {
            await yieldToEventLoop();
        }
    }
    return { reconciled, cleanupStamped, pruned };
}
async function sweepTaskRegistry() {
    return runTaskRegistryMaintenance();
}
function startTaskRegistryMaintenance() {
    taskRegistryMaintenanceRuntime.ensureTaskRegistryReady();
    deferredSweep = setTimeout(() => {
        deferredSweep = null;
        startScheduledSweep();
    }, 5000);
    deferredSweep.unref?.();
    if (sweeper) {
        return;
    }
    sweeper = setInterval(startScheduledSweep, TASK_SWEEP_INTERVAL_MS);
    sweeper.unref?.();
}
function stopTaskRegistryMaintenance() {
    if (deferredSweep) {
        clearTimeout(deferredSweep);
        deferredSweep = null;
    }
    if (sweeper) {
        clearInterval(sweeper);
        sweeper = null;
    }
    sweepInProgress = false;
}
exports.stopTaskRegistryMaintenanceForTests = stopTaskRegistryMaintenance;
function setTaskRegistryMaintenanceRuntimeForTests(runtime) {
    taskRegistryMaintenanceRuntime = runtime;
}
function resetTaskRegistryMaintenanceRuntimeForTests() {
    taskRegistryMaintenanceRuntime = defaultTaskRegistryMaintenanceRuntime;
}
function getReconciledTaskById(taskId) {
    const task = (0, runtime_internal_js_1.getTaskById)(taskId);
    return task ? reconcileTaskRecordForOperatorInspection(task) : undefined;
}
