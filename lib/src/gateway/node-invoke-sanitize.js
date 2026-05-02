"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeNodeInvokeParamsForForwarding = sanitizeNodeInvokeParamsForForwarding;
const node_invoke_system_run_approval_js_1 = require("./node-invoke-system-run-approval.js");
function sanitizeNodeInvokeParamsForForwarding(opts) {
    if (opts.command === "system.run") {
        return (0, node_invoke_system_run_approval_js_1.sanitizeSystemRunParamsForForwarding)({
            nodeId: opts.nodeId,
            rawParams: opts.rawParams,
            client: opts.client,
            execApprovalManager: opts.execApprovalManager,
        });
    }
    return { ok: true, params: opts.rawParams };
}
