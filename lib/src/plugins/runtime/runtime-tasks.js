"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeTaskRuns = createRuntimeTaskRuns;
exports.createRuntimeTaskFlows = createRuntimeTaskFlows;
exports.createRuntimeTasks = createRuntimeTasks;
const runtime_internal_js_1 = require("../../tasks/runtime-internal.js");
const task_domain_views_js_1 = require("../../tasks/task-domain-views.js");
const task_executor_js_1 = require("../../tasks/task-executor.js");
const task_flow_owner_access_js_1 = require("../../tasks/task-flow-owner-access.js");
const task_owner_access_js_1 = require("../../tasks/task-owner-access.js");
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
function assertSessionKey(sessionKey, errorMessage) {
    const normalized = sessionKey?.trim();
    if (!normalized) {
        throw new Error(errorMessage);
    }
    return normalized;
}
function mapCancelledTaskResult(result) {
    return {
        found: result.found,
        cancelled: result.cancelled,
        ...(result.reason ? { reason: result.reason } : {}),
        ...(result.task ? { task: (0, task_domain_views_js_1.mapTaskRunDetail)(result.task) } : {}),
    };
}
function createBoundTaskRunsRuntime(params) {
    const ownerKey = assertSessionKey(params.sessionKey, "Tasks runtime requires a bound sessionKey.");
    const requesterOrigin = params.requesterOrigin
        ? (0, delivery_context_shared_js_1.normalizeDeliveryContext)(params.requesterOrigin)
        : undefined;
    return {
        sessionKey: ownerKey,
        ...(requesterOrigin ? { requesterOrigin } : {}),
        get: (taskId) => {
            const task = (0, task_owner_access_js_1.getTaskByIdForOwner)({ taskId, callerOwnerKey: ownerKey });
            return task ? (0, task_domain_views_js_1.mapTaskRunDetail)(task) : undefined;
        },
        list: () => (0, task_owner_access_js_1.listTasksForRelatedSessionKeyForOwner)({
            relatedSessionKey: ownerKey,
            callerOwnerKey: ownerKey,
        }).map((task) => (0, task_domain_views_js_1.mapTaskRunView)(task)),
        findLatest: () => {
            const task = (0, task_owner_access_js_1.findLatestTaskForRelatedSessionKeyForOwner)({
                relatedSessionKey: ownerKey,
                callerOwnerKey: ownerKey,
            });
            return task ? (0, task_domain_views_js_1.mapTaskRunDetail)(task) : undefined;
        },
        resolve: (token) => {
            const task = (0, task_owner_access_js_1.resolveTaskForLookupTokenForOwner)({
                token,
                callerOwnerKey: ownerKey,
            });
            return task ? (0, task_domain_views_js_1.mapTaskRunDetail)(task) : undefined;
        },
        cancel: async ({ taskId, cfg }) => {
            const task = (0, task_owner_access_js_1.getTaskByIdForOwner)({
                taskId,
                callerOwnerKey: ownerKey,
            });
            if (!task) {
                return {
                    found: false,
                    cancelled: false,
                    reason: "Task not found.",
                };
            }
            return mapCancelledTaskResult(await (0, runtime_internal_js_1.cancelTaskById)({
                cfg,
                taskId: task.taskId,
            }));
        },
    };
}
function createBoundTaskFlowsRuntime(params) {
    const ownerKey = assertSessionKey(params.sessionKey, "TaskFlow runtime requires a bound sessionKey.");
    const requesterOrigin = params.requesterOrigin
        ? (0, delivery_context_shared_js_1.normalizeDeliveryContext)(params.requesterOrigin)
        : undefined;
    const getDetail = (flowId) => {
        const flow = (0, task_flow_owner_access_js_1.getTaskFlowByIdForOwner)({
            flowId,
            callerOwnerKey: ownerKey,
        });
        if (!flow) {
            return undefined;
        }
        const tasks = (0, runtime_internal_js_1.listTasksForFlowId)(flow.flowId);
        return (0, task_domain_views_js_1.mapTaskFlowDetail)({
            flow,
            tasks,
            summary: (0, task_executor_js_1.getFlowTaskSummary)(flow.flowId),
        });
    };
    return {
        sessionKey: ownerKey,
        ...(requesterOrigin ? { requesterOrigin } : {}),
        get: (flowId) => getDetail(flowId),
        list: () => (0, task_flow_owner_access_js_1.listTaskFlowsForOwner)({
            callerOwnerKey: ownerKey,
        }).map((flow) => (0, task_domain_views_js_1.mapTaskFlowView)(flow)),
        findLatest: () => {
            const flow = (0, task_flow_owner_access_js_1.findLatestTaskFlowForOwner)({
                callerOwnerKey: ownerKey,
            });
            return flow ? getDetail(flow.flowId) : undefined;
        },
        resolve: (token) => {
            const flow = (0, task_flow_owner_access_js_1.resolveTaskFlowForLookupTokenForOwner)({
                token,
                callerOwnerKey: ownerKey,
            });
            return flow ? getDetail(flow.flowId) : undefined;
        },
        getTaskSummary: (flowId) => {
            const flow = (0, task_flow_owner_access_js_1.getTaskFlowByIdForOwner)({
                flowId,
                callerOwnerKey: ownerKey,
            });
            return flow ? (0, task_domain_views_js_1.mapTaskRunAggregateSummary)((0, task_executor_js_1.getFlowTaskSummary)(flow.flowId)) : undefined;
        },
    };
}
function createRuntimeTaskRuns() {
    return {
        bindSession: (params) => createBoundTaskRunsRuntime({
            sessionKey: params.sessionKey,
            requesterOrigin: params.requesterOrigin,
        }),
        fromToolContext: (ctx) => createBoundTaskRunsRuntime({
            sessionKey: assertSessionKey(ctx.sessionKey, "Tasks runtime requires tool context with a sessionKey."),
            requesterOrigin: ctx.deliveryContext,
        }),
    };
}
function createRuntimeTaskFlows() {
    return {
        bindSession: (params) => createBoundTaskFlowsRuntime({
            sessionKey: params.sessionKey,
            requesterOrigin: params.requesterOrigin,
        }),
        fromToolContext: (ctx) => createBoundTaskFlowsRuntime({
            sessionKey: assertSessionKey(ctx.sessionKey, "TaskFlow runtime requires tool context with a sessionKey."),
            requesterOrigin: ctx.deliveryContext,
        }),
    };
}
function createRuntimeTasks(params) {
    return {
        runs: createRuntimeTaskRuns(),
        flows: createRuntimeTaskFlows(),
        flow: params.legacyTaskFlow,
    };
}
