"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveApprovalOverGateway = resolveApprovalOverGateway;
const operator_approvals_client_js_1 = require("../gateway/operator-approvals-client.js");
const approval_errors_js_1 = require("./approval-errors.js");
async function resolveApprovalOverGateway(params) {
    let readySettled = false;
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    const markReady = () => {
        if (readySettled) {
            return;
        }
        readySettled = true;
        resolveReady();
    };
    const failReady = (err) => {
        if (readySettled) {
            return;
        }
        readySettled = true;
        rejectReady(err);
    };
    const gatewayClient = await (0, operator_approvals_client_js_1.createOperatorApprovalsGatewayClient)({
        config: params.cfg,
        gatewayUrl: params.gatewayUrl,
        clientDisplayName: params.clientDisplayName ?? `Approval (${params.senderId?.trim() || "unknown"})`,
        onHelloOk: markReady,
        onConnectError: failReady,
        onClose: (code, reason) => {
            failReady(new Error(`gateway closed (${code}): ${reason}`));
        },
    });
    try {
        gatewayClient.start();
        await ready;
        const requestResolve = async (method) => {
            await gatewayClient.request(method, {
                id: params.approvalId,
                decision: params.decision,
            });
        };
        if (params.approvalId.startsWith("plugin:")) {
            await requestResolve("plugin.approval.resolve");
            return;
        }
        try {
            await requestResolve("exec.approval.resolve");
        }
        catch (err) {
            if (!params.allowPluginFallback || !(0, approval_errors_js_1.isApprovalNotFoundError)(err)) {
                throw err;
            }
            await requestResolve("plugin.approval.resolve");
        }
    }
    finally {
        await gatewayClient.stopAndWait().catch(() => {
            gatewayClient.stop();
        });
    }
}
