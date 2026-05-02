"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getInspectableTaskFlowAuditSummary = getInspectableTaskFlowAuditSummary;
exports.previewTaskFlowRegistryMaintenance = previewTaskFlowRegistryMaintenance;
exports.runTaskFlowRegistryMaintenance = runTaskFlowRegistryMaintenance;
const runtime_internal_js_1 = require("./runtime-internal.js");
const task_flow_registry_audit_js_1 = require("./task-flow-registry.audit.js");
const task_flow_registry_js_1 = require("./task-flow-registry.js");
const TASK_FLOW_RETENTION_MS = 7 * 24 * 60 * 60000;
function isTerminalFlow(flow) {
    return (flow.status === "succeeded" ||
        flow.status === "failed" ||
        flow.status === "cancelled" ||
        flow.status === "lost");
}
function hasActiveLinkedTasks(flowId) {
    return (0, runtime_internal_js_1.listTasksForFlowId)(flowId).some((task) => task.status === "queued" || task.status === "running");
}
function resolveTerminalAt(flow) {
    return flow.endedAt ?? flow.updatedAt ?? flow.createdAt;
}
function shouldPruneFlow(flow, now) {
    if (!isTerminalFlow(flow)) {
        return false;
    }
    if (hasActiveLinkedTasks(flow.flowId)) {
        return false;
    }
    return now - resolveTerminalAt(flow) >= TASK_FLOW_RETENTION_MS;
}
function shouldFinalizeCancelledFlow(flow) {
    if (flow.syncMode !== "managed") {
        return false;
    }
    if (flow.cancelRequestedAt == null || isTerminalFlow(flow)) {
        return false;
    }
    return !hasActiveLinkedTasks(flow.flowId);
}
function finalizeCancelledFlow(flow, now) {
    let current = flow;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const endedAt = Math.max(now, current.updatedAt, current.cancelRequestedAt ?? now);
        const result = (0, task_flow_registry_js_1.updateFlowRecordByIdExpectedRevision)({
            flowId: current.flowId,
            expectedRevision: current.revision,
            patch: {
                status: "cancelled",
                blockedTaskId: null,
                blockedSummary: null,
                waitJson: null,
                endedAt,
                updatedAt: endedAt,
            },
        });
        if (result.applied) {
            return true;
        }
        if (result.reason === "not_found" || !result.current) {
            return false;
        }
        current = result.current;
        if (!shouldFinalizeCancelledFlow(current)) {
            return false;
        }
    }
    return false;
}
function getInspectableTaskFlowAuditSummary() {
    return (0, task_flow_registry_audit_js_1.summarizeTaskFlowAuditFindings)((0, task_flow_registry_audit_js_1.listTaskFlowAuditFindings)());
}
function previewTaskFlowRegistryMaintenance() {
    const now = Date.now();
    let reconciled = 0;
    let pruned = 0;
    for (const flow of (0, task_flow_registry_js_1.listTaskFlowRecords)()) {
        if (shouldFinalizeCancelledFlow(flow)) {
            reconciled += 1;
            continue;
        }
        if (shouldPruneFlow(flow, now)) {
            pruned += 1;
        }
    }
    return { reconciled, pruned };
}
async function runTaskFlowRegistryMaintenance() {
    const now = Date.now();
    let reconciled = 0;
    let pruned = 0;
    for (const flow of (0, task_flow_registry_js_1.listTaskFlowRecords)()) {
        const current = (0, task_flow_registry_js_1.getTaskFlowById)(flow.flowId);
        if (!current) {
            continue;
        }
        if (shouldFinalizeCancelledFlow(current)) {
            if (finalizeCancelledFlow(current, now)) {
                reconciled += 1;
            }
            continue;
        }
        if (shouldPruneFlow(current, now) && (0, task_flow_registry_js_1.deleteTaskFlowRecordById)(current.flowId)) {
            pruned += 1;
        }
    }
    return { reconciled, pruned };
}
