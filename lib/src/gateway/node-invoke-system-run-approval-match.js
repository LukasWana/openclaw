"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toSystemRunApprovalMismatchError = void 0;
exports.evaluateSystemRunApprovalMatch = evaluateSystemRunApprovalMatch;
const system_run_approval_binding_js_1 = require("../infra/system-run-approval-binding.js");
function requestMismatch() {
    return {
        ok: false,
        code: "APPROVAL_REQUEST_MISMATCH",
        message: "approval id does not match request",
    };
}
var system_run_approval_binding_js_2 = require("../infra/system-run-approval-binding.js");
Object.defineProperty(exports, "toSystemRunApprovalMismatchError", { enumerable: true, get: function () { return system_run_approval_binding_js_2.toSystemRunApprovalMismatchError; } });
function evaluateSystemRunApprovalMatch(params) {
    if (params.request.host !== "node") {
        return requestMismatch();
    }
    const actualBinding = (0, system_run_approval_binding_js_1.buildSystemRunApprovalBinding)({
        argv: params.argv,
        cwd: params.binding.cwd,
        agentId: params.binding.agentId,
        sessionKey: params.binding.sessionKey,
        env: params.binding.env,
    });
    const expectedBinding = params.request.systemRunBinding;
    if (!expectedBinding) {
        return (0, system_run_approval_binding_js_1.missingSystemRunApprovalBinding)({
            actualEnvKeys: actualBinding.envKeys,
        });
    }
    return (0, system_run_approval_binding_js_1.matchSystemRunApprovalBinding)({
        expected: expectedBinding,
        actual: actualBinding.binding,
        actualEnvKeys: actualBinding.envKeys,
    });
}
