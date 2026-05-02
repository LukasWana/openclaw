"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapTaskRunAggregateSummary = mapTaskRunAggregateSummary;
exports.mapTaskRunView = mapTaskRunView;
exports.mapTaskRunDetail = mapTaskRunDetail;
exports.mapTaskFlowView = mapTaskFlowView;
exports.mapTaskFlowDetail = mapTaskFlowDetail;
const task_registry_summary_js_1 = require("./task-registry.summary.js");
function mapTaskRunAggregateSummary(summary) {
    return {
        total: summary.total,
        active: summary.active,
        terminal: summary.terminal,
        failures: summary.failures,
        byStatus: { ...summary.byStatus },
        byRuntime: { ...summary.byRuntime },
    };
}
function mapTaskRunView(task) {
    return {
        id: task.taskId,
        runtime: task.runtime,
        ...(task.sourceId ? { sourceId: task.sourceId } : {}),
        sessionKey: task.requesterSessionKey,
        ownerKey: task.ownerKey,
        scope: task.scopeKind,
        ...(task.childSessionKey ? { childSessionKey: task.childSessionKey } : {}),
        ...(task.parentFlowId ? { flowId: task.parentFlowId } : {}),
        ...(task.parentTaskId ? { parentTaskId: task.parentTaskId } : {}),
        ...(task.agentId ? { agentId: task.agentId } : {}),
        ...(task.runId ? { runId: task.runId } : {}),
        ...(task.label ? { label: task.label } : {}),
        title: task.task,
        status: task.status,
        deliveryStatus: task.deliveryStatus,
        notifyPolicy: task.notifyPolicy,
        createdAt: task.createdAt,
        ...(task.startedAt !== undefined ? { startedAt: task.startedAt } : {}),
        ...(task.endedAt !== undefined ? { endedAt: task.endedAt } : {}),
        ...(task.lastEventAt !== undefined ? { lastEventAt: task.lastEventAt } : {}),
        ...(task.cleanupAfter !== undefined ? { cleanupAfter: task.cleanupAfter } : {}),
        ...(task.error ? { error: task.error } : {}),
        ...(task.progressSummary ? { progressSummary: task.progressSummary } : {}),
        ...(task.terminalSummary ? { terminalSummary: task.terminalSummary } : {}),
        ...(task.terminalOutcome ? { terminalOutcome: task.terminalOutcome } : {}),
    };
}
function mapTaskRunDetail(task) {
    return mapTaskRunView(task);
}
function mapTaskFlowView(flow) {
    return {
        id: flow.flowId,
        ownerKey: flow.ownerKey,
        ...(flow.requesterOrigin ? { requesterOrigin: { ...flow.requesterOrigin } } : {}),
        status: flow.status,
        notifyPolicy: flow.notifyPolicy,
        goal: flow.goal,
        ...(flow.currentStep ? { currentStep: flow.currentStep } : {}),
        ...(flow.cancelRequestedAt !== undefined ? { cancelRequestedAt: flow.cancelRequestedAt } : {}),
        createdAt: flow.createdAt,
        updatedAt: flow.updatedAt,
        ...(flow.endedAt !== undefined ? { endedAt: flow.endedAt } : {}),
    };
}
function mapTaskFlowDetail(params) {
    const summary = params.summary ?? (0, task_registry_summary_js_1.summarizeTaskRecords)(params.tasks);
    const base = mapTaskFlowView(params.flow);
    return {
        ...base,
        ...(params.flow.stateJson !== undefined ? { state: params.flow.stateJson } : {}),
        ...(params.flow.waitJson !== undefined ? { wait: params.flow.waitJson } : {}),
        ...(params.flow.blockedTaskId || params.flow.blockedSummary
            ? {
                blocked: {
                    ...(params.flow.blockedTaskId ? { taskId: params.flow.blockedTaskId } : {}),
                    ...(params.flow.blockedSummary ? { summary: params.flow.blockedSummary } : {}),
                },
            }
            : {}),
        tasks: params.tasks.map((task) => mapTaskRunView(task)),
        taskSummary: mapTaskRunAggregateSummary(summary),
    };
}
