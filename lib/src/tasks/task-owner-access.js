"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaskByIdForOwner = getTaskByIdForOwner;
exports.findTaskByRunIdForOwner = findTaskByRunIdForOwner;
exports.updateTaskNotifyPolicyForOwner = updateTaskNotifyPolicyForOwner;
exports.cancelTaskByIdForOwner = cancelTaskByIdForOwner;
exports.listTasksForRelatedSessionKeyForOwner = listTasksForRelatedSessionKeyForOwner;
exports.buildTaskStatusSnapshotForRelatedSessionKeyForOwner = buildTaskStatusSnapshotForRelatedSessionKeyForOwner;
exports.findLatestTaskForRelatedSessionKeyForOwner = findLatestTaskForRelatedSessionKeyForOwner;
exports.resolveTaskForLookupTokenForOwner = resolveTaskForLookupTokenForOwner;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const task_registry_js_1 = require("./task-registry.js");
const task_status_js_1 = require("./task-status.js");
function canOwnerAccessTask(task, callerOwnerKey) {
    return (task.scopeKind === "session" &&
        (0, string_coerce_js_1.normalizeOptionalString)(task.ownerKey) === (0, string_coerce_js_1.normalizeOptionalString)(callerOwnerKey));
}
function getTaskByIdForOwner(params) {
    const task = (0, task_registry_js_1.getTaskById)(params.taskId);
    return task && canOwnerAccessTask(task, params.callerOwnerKey) ? task : undefined;
}
function findTaskByRunIdForOwner(params) {
    const task = (0, task_registry_js_1.findTaskByRunId)(params.runId);
    return task && canOwnerAccessTask(task, params.callerOwnerKey) ? task : undefined;
}
/** Update an owner-visible task's notification policy. */
function updateTaskNotifyPolicyForOwner(params) {
    const task = getTaskByIdForOwner({
        taskId: params.taskId,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (!task) {
        return null;
    }
    return (0, task_registry_js_1.updateTaskNotifyPolicyById)({
        taskId: task.taskId,
        notifyPolicy: params.notifyPolicy,
    });
}
/** Mark an owner-visible task as cancelled with a caller-provided summary. */
function cancelTaskByIdForOwner(params) {
    const task = getTaskByIdForOwner({
        taskId: params.taskId,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (!task) {
        return null;
    }
    return (0, task_registry_js_1.markTaskTerminalById)({
        taskId: task.taskId,
        status: "cancelled",
        endedAt: params.endedAt,
        terminalSummary: params.terminalSummary,
    });
}
function listTasksForRelatedSessionKeyForOwner(params) {
    return (0, task_registry_js_1.listTasksForRelatedSessionKey)(params.relatedSessionKey).filter((task) => canOwnerAccessTask(task, params.callerOwnerKey));
}
function buildTaskStatusSnapshotForRelatedSessionKeyForOwner(params) {
    return (0, task_status_js_1.buildTaskStatusSnapshot)(listTasksForRelatedSessionKeyForOwner({
        relatedSessionKey: params.relatedSessionKey,
        callerOwnerKey: params.callerOwnerKey,
    }));
}
function findLatestTaskForRelatedSessionKeyForOwner(params) {
    return listTasksForRelatedSessionKeyForOwner(params)[0];
}
function resolveTaskForLookupTokenForOwner(params) {
    const direct = getTaskByIdForOwner({
        taskId: params.token,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (direct) {
        return direct;
    }
    const byRun = findTaskByRunIdForOwner({
        runId: params.token,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (byRun) {
        return byRun;
    }
    const related = findLatestTaskForRelatedSessionKeyForOwner({
        relatedSessionKey: params.token,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (related) {
        return related;
    }
    const raw = (0, task_registry_js_1.resolveTaskForLookupToken)(params.token);
    return raw && canOwnerAccessTask(raw, params.callerOwnerKey) ? raw : undefined;
}
