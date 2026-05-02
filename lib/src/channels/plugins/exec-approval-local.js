"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSuppressLocalExecApprovalPrompt = shouldSuppressLocalExecApprovalPrompt;
const registry_js_1 = require("./registry.js");
function shouldSuppressLocalExecApprovalPrompt(params) {
    const channel = params.channel ? (0, registry_js_1.normalizeChannelId)(params.channel) : null;
    if (!channel) {
        return false;
    }
    return ((0, registry_js_1.getChannelPlugin)(channel)?.outbound?.shouldSuppressLocalPayloadPrompt?.({
        cfg: params.cfg,
        accountId: params.accountId,
        payload: params.payload,
        hint: { kind: "approval-pending", approvalKind: "exec" },
    }) ?? false);
}
