"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaskFlowByIdForOwner = getTaskFlowByIdForOwner;
exports.listTaskFlowsForOwner = listTaskFlowsForOwner;
exports.findLatestTaskFlowForOwner = findLatestTaskFlowForOwner;
exports.resolveTaskFlowForLookupTokenForOwner = resolveTaskFlowForLookupTokenForOwner;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const task_flow_registry_js_1 = require("./task-flow-registry.js");
function getTaskFlowByIdForOwner(params) {
    const flow = (0, task_flow_registry_js_1.getTaskFlowById)(params.flowId);
    return flow &&
        (0, string_coerce_js_1.normalizeOptionalString)(flow.ownerKey) === (0, string_coerce_js_1.normalizeOptionalString)(params.callerOwnerKey)
        ? flow
        : undefined;
}
function listTaskFlowsForOwner(params) {
    const ownerKey = (0, string_coerce_js_1.normalizeOptionalString)(params.callerOwnerKey);
    return ownerKey ? (0, task_flow_registry_js_1.listTaskFlowsForOwnerKey)(ownerKey) : [];
}
function findLatestTaskFlowForOwner(params) {
    const ownerKey = (0, string_coerce_js_1.normalizeOptionalString)(params.callerOwnerKey);
    return ownerKey ? (0, task_flow_registry_js_1.findLatestTaskFlowForOwnerKey)(ownerKey) : undefined;
}
function resolveTaskFlowForLookupTokenForOwner(params) {
    const direct = getTaskFlowByIdForOwner({
        flowId: params.token,
        callerOwnerKey: params.callerOwnerKey,
    });
    if (direct) {
        return direct;
    }
    const normalizedToken = (0, string_coerce_js_1.normalizeOptionalString)(params.token);
    const normalizedCallerOwnerKey = (0, string_coerce_js_1.normalizeOptionalString)(params.callerOwnerKey);
    if (!normalizedToken || normalizedToken !== normalizedCallerOwnerKey) {
        return undefined;
    }
    return findLatestTaskFlowForOwner({ callerOwnerKey: normalizedCallerOwnerKey });
}
