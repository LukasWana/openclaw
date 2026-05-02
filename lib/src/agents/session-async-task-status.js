"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findActiveSessionTask = findActiveSessionTask;
exports.buildSessionAsyncTaskStatusDetails = buildSessionAsyncTaskStatusDetails;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_internal_js_1 = require("../tasks/runtime-internal.js");
const DEFAULT_ACTIVE_STATUSES = new Set(["queued", "running"]);
function findActiveSessionTask(params) {
    const normalizedSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey);
    if (!normalizedSessionKey) {
        return undefined;
    }
    const statuses = params.statuses ?? DEFAULT_ACTIVE_STATUSES;
    const taskKind = (0, string_coerce_js_1.normalizeOptionalString)(params.taskKind);
    const sourceIdPrefix = (0, string_coerce_js_1.normalizeOptionalString)(params.sourceIdPrefix);
    const matches = (0, runtime_internal_js_1.listTasksForOwnerKey)(normalizedSessionKey).filter((task) => {
        if (task.scopeKind !== "session") {
            return false;
        }
        if (params.runtime && task.runtime !== params.runtime) {
            return false;
        }
        if (!statuses.has(task.status)) {
            return false;
        }
        if (taskKind && task.taskKind !== taskKind) {
            return false;
        }
        if (sourceIdPrefix) {
            const sourceId = (0, string_coerce_js_1.normalizeOptionalString)(task.sourceId) ?? "";
            if (sourceId !== sourceIdPrefix && !sourceId.startsWith(`${sourceIdPrefix}:`)) {
                return false;
            }
        }
        return true;
    });
    if (matches.length === 0) {
        return undefined;
    }
    return matches.find((task) => task.status === "running") ?? matches[0];
}
function buildSessionAsyncTaskStatusDetails(task) {
    return {
        async: true,
        active: true,
        existingTask: true,
        status: task.status,
        task: {
            taskId: task.taskId,
            ...(task.runId ? { runId: task.runId } : {}),
        },
        ...(task.taskKind ? { taskKind: task.taskKind } : {}),
        ...(task.progressSummary ? { progressSummary: task.progressSummary } : {}),
        ...(task.sourceId ? { sourceId: task.sourceId } : {}),
    };
}
