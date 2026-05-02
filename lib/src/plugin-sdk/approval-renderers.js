"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildApprovalPendingReplyPayload = buildApprovalPendingReplyPayload;
exports.buildApprovalResolvedReplyPayload = buildApprovalResolvedReplyPayload;
exports.buildPluginApprovalPendingReplyPayload = buildPluginApprovalPendingReplyPayload;
exports.buildPluginApprovalResolvedReplyPayload = buildPluginApprovalResolvedReplyPayload;
const exec_approval_reply_js_1 = require("../infra/exec-approval-reply.js");
const plugin_approvals_js_1 = require("../infra/plugin-approvals.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const DEFAULT_ALLOWED_DECISIONS = ["allow-once", "allow-always", "deny"];
function buildApprovalPendingReplyPayload(params) {
    const allowedDecisions = params.allowedDecisions ?? DEFAULT_ALLOWED_DECISIONS;
    return {
        text: params.text,
        interactive: (0, exec_approval_reply_js_1.buildApprovalInteractiveReply)({
            approvalId: params.approvalId,
            allowedDecisions,
        }),
        channelData: {
            execApproval: {
                approvalId: params.approvalId,
                approvalSlug: params.approvalSlug,
                approvalKind: params.approvalKind ?? "exec",
                agentId: (0, string_coerce_js_1.normalizeOptionalString)(params.agentId),
                allowedDecisions,
                sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey),
                state: "pending",
            },
            ...params.channelData,
        },
    };
}
function buildApprovalResolvedReplyPayload(params) {
    return {
        text: params.text,
        channelData: {
            execApproval: {
                approvalId: params.approvalId,
                approvalSlug: params.approvalSlug,
                state: "resolved",
            },
            ...params.channelData,
        },
    };
}
function buildPluginApprovalPendingReplyPayload(params) {
    return buildApprovalPendingReplyPayload({
        approvalKind: "plugin",
        approvalId: params.request.id,
        approvalSlug: params.approvalSlug ?? params.request.id.slice(0, 8),
        text: params.text ?? (0, plugin_approvals_js_1.buildPluginApprovalRequestMessage)(params.request, params.nowMs),
        allowedDecisions: params.allowedDecisions,
        channelData: params.channelData,
    });
}
function buildPluginApprovalResolvedReplyPayload(params) {
    return buildApprovalResolvedReplyPayload({
        approvalId: params.resolved.id,
        approvalSlug: params.approvalSlug ?? params.resolved.id.slice(0, 8),
        text: params.text ?? (0, plugin_approvals_js_1.buildPluginApprovalResolvedMessage)(params.resolved),
        channelData: params.channelData,
    });
}
