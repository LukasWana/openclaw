"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeTaskFlow = createRuntimeTaskFlow;
const task_executor_js_1 = require("../../tasks/task-executor.js");
const task_flow_owner_access_js_1 = require("../../tasks/task-flow-owner-access.js");
const task_flow_runtime_internal_js_1 = require("../../tasks/task-flow-runtime-internal.js");
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
function assertSessionKey(sessionKey, errorMessage) {
    const normalized = sessionKey?.trim();
    if (!normalized) {
        throw new Error(errorMessage);
    }
    return normalized;
}
function asManagedTaskFlowRecord(flow) {
    if (!flow || flow.syncMode !== "managed" || !flow.controllerId) {
        return undefined;
    }
    return flow;
}
function resolveManagedFlowForOwner(params) {
    const flow = (0, task_flow_owner_access_js_1.getTaskFlowByIdForOwner)({
        flowId: params.flowId,
        callerOwnerKey: params.ownerKey,
    });
    if (!flow) {
        return { ok: false, code: "not_found" };
    }
    const managed = asManagedTaskFlowRecord(flow);
    if (!managed) {
        return { ok: false, code: "not_managed", current: flow };
    }
    return { ok: true, flow: managed };
}
function mapFlowUpdateResult(result) {
    if (result.applied) {
        const managed = asManagedTaskFlowRecord(result.flow);
        if (!managed) {
            return {
                applied: false,
                code: "not_managed",
                current: result.flow,
            };
        }
        return {
            applied: true,
            flow: managed,
        };
    }
    return {
        applied: false,
        code: result.reason,
        ...(result.current ? { current: result.current } : {}),
    };
}
function createBoundTaskFlowRuntime(params) {
    const ownerKey = assertSessionKey(params.sessionKey, "TaskFlow runtime requires a bound sessionKey.");
    const requesterOrigin = params.requesterOrigin
        ? (0, delivery_context_shared_js_1.normalizeDeliveryContext)(params.requesterOrigin)
        : undefined;
    return {
        sessionKey: ownerKey,
        ...(requesterOrigin ? { requesterOrigin } : {}),
        createManaged: (input) => (0, task_flow_runtime_internal_js_1.createManagedTaskFlow)({
            ownerKey,
            controllerId: input.controllerId,
            requesterOrigin,
            status: input.status,
            notifyPolicy: input.notifyPolicy,
            goal: input.goal,
            currentStep: input.currentStep,
            stateJson: input.stateJson,
            waitJson: input.waitJson,
            cancelRequestedAt: input.cancelRequestedAt,
            createdAt: input.createdAt,
            updatedAt: input.updatedAt,
            endedAt: input.endedAt,
        }),
        get: (flowId) => (0, task_flow_owner_access_js_1.getTaskFlowByIdForOwner)({
            flowId,
            callerOwnerKey: ownerKey,
        }),
        list: () => (0, task_flow_owner_access_js_1.listTaskFlowsForOwner)({
            callerOwnerKey: ownerKey,
        }),
        findLatest: () => (0, task_flow_owner_access_js_1.findLatestTaskFlowForOwner)({
            callerOwnerKey: ownerKey,
        }),
        resolve: (token) => (0, task_flow_owner_access_js_1.resolveTaskFlowForLookupTokenForOwner)({
            token,
            callerOwnerKey: ownerKey,
        }),
        getTaskSummary: (flowId) => {
            const flow = (0, task_flow_owner_access_js_1.getTaskFlowByIdForOwner)({
                flowId,
                callerOwnerKey: ownerKey,
            });
            return flow ? (0, task_executor_js_1.getFlowTaskSummary)(flow.flowId) : undefined;
        },
        setWaiting: (input) => {
            const flow = resolveManagedFlowForOwner({
                flowId: input.flowId,
                ownerKey,
            });
            if (!flow.ok) {
                return {
                    applied: false,
                    code: flow.code,
                    ...(flow.current ? { current: flow.current } : {}),
                };
            }
            return mapFlowUpdateResult((0, task_flow_runtime_internal_js_1.setFlowWaiting)({
                flowId: flow.flow.flowId,
                expectedRevision: input.expectedRevision,
                currentStep: input.currentStep,
                stateJson: input.stateJson,
                waitJson: input.waitJson,
                blockedTaskId: input.blockedTaskId,
                blockedSummary: input.blockedSummary,
                updatedAt: input.updatedAt,
            }));
        },
        resume: (input) => {
            const flow = resolveManagedFlowForOwner({
                flowId: input.flowId,
                ownerKey,
            });
            if (!flow.ok) {
                return {
                    applied: false,
                    code: flow.code,
                    ...(flow.current ? { current: flow.current } : {}),
                };
            }
            return mapFlowUpdateResult((0, task_flow_runtime_internal_js_1.resumeFlow)({
                flowId: flow.flow.flowId,
                expectedRevision: input.expectedRevision,
                status: input.status,
                currentStep: input.currentStep,
                stateJson: input.stateJson,
                updatedAt: input.updatedAt,
            }));
        },
        finish: (input) => {
            const flow = resolveManagedFlowForOwner({
                flowId: input.flowId,
                ownerKey,
            });
            if (!flow.ok) {
                return {
                    applied: false,
                    code: flow.code,
                    ...(flow.current ? { current: flow.current } : {}),
                };
            }
            return mapFlowUpdateResult((0, task_flow_runtime_internal_js_1.finishFlow)({
                flowId: flow.flow.flowId,
                expectedRevision: input.expectedRevision,
                stateJson: input.stateJson,
                updatedAt: input.updatedAt,
                endedAt: input.endedAt,
            }));
        },
        fail: (input) => {
            const flow = resolveManagedFlowForOwner({
                flowId: input.flowId,
                ownerKey,
            });
            if (!flow.ok) {
                return {
                    applied: false,
                    code: flow.code,
                    ...(flow.current ? { current: flow.current } : {}),
                };
            }
            return mapFlowUpdateResult((0, task_flow_runtime_internal_js_1.failFlow)({
                flowId: flow.flow.flowId,
                expectedRevision: input.expectedRevision,
                stateJson: input.stateJson,
                blockedTaskId: input.blockedTaskId,
                blockedSummary: input.blockedSummary,
                updatedAt: input.updatedAt,
                endedAt: input.endedAt,
            }));
        },
        requestCancel: (input) => {
            const flow = resolveManagedFlowForOwner({
                flowId: input.flowId,
                ownerKey,
            });
            if (!flow.ok) {
                return {
                    applied: false,
                    code: flow.code,
                    ...(flow.current ? { current: flow.current } : {}),
                };
            }
            return mapFlowUpdateResult((0, task_flow_runtime_internal_js_1.requestFlowCancel)({
                flowId: flow.flow.flowId,
                expectedRevision: input.expectedRevision,
                cancelRequestedAt: input.cancelRequestedAt,
            }));
        },
        cancel: ({ flowId, cfg }) => (0, task_executor_js_1.cancelFlowByIdForOwner)({
            cfg,
            flowId,
            callerOwnerKey: ownerKey,
        }),
        runTask: (input) => {
            const created = (0, task_executor_js_1.runTaskInFlowForOwner)({
                flowId: input.flowId,
                callerOwnerKey: ownerKey,
                runtime: input.runtime,
                sourceId: input.sourceId,
                childSessionKey: input.childSessionKey,
                parentTaskId: input.parentTaskId,
                agentId: input.agentId,
                runId: input.runId,
                label: input.label,
                task: input.task,
                preferMetadata: input.preferMetadata,
                notifyPolicy: input.notifyPolicy,
                deliveryStatus: input.deliveryStatus,
                status: input.status,
                startedAt: input.startedAt,
                lastEventAt: input.lastEventAt,
                progressSummary: input.progressSummary,
            });
            if (!created.created) {
                return {
                    created: false,
                    found: created.found,
                    reason: created.reason ?? "Task was not created.",
                    ...(created.flow ? { flow: created.flow } : {}),
                };
            }
            const managed = asManagedTaskFlowRecord(created.flow);
            if (!managed) {
                return {
                    created: false,
                    found: true,
                    reason: "TaskFlow does not accept managed child tasks.",
                    flow: created.flow,
                };
            }
            if (!created.task) {
                return {
                    created: false,
                    found: true,
                    reason: "Task was not created.",
                    flow: created.flow,
                };
            }
            return {
                created: true,
                flow: managed,
                task: created.task,
            };
        },
    };
}
function createRuntimeTaskFlow() {
    return {
        bindSession: (params) => createBoundTaskFlowRuntime({
            sessionKey: params.sessionKey,
            requesterOrigin: params.requesterOrigin,
        }),
        fromToolContext: (ctx) => createBoundTaskFlowRuntime({
            sessionKey: assertSessionKey(ctx.sessionKey, "TaskFlow runtime requires tool context with a sessionKey."),
            requesterOrigin: ctx.deliveryContext,
        }),
    };
}
