"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveApprovalCommandAuthorization = resolveApprovalCommandAuthorization;
const index_js_1 = require("../channels/plugins/index.js");
const approval_auth_helpers_js_1 = require("../plugin-sdk/approval-auth-helpers.js");
const message_channel_js_1 = require("../utils/message-channel.js");
function resolveApprovalCommandAuthorization(params) {
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    if (!channel) {
        return { authorized: true, explicit: false };
    }
    const approvalCapability = (0, index_js_1.resolveChannelApprovalCapability)((0, index_js_1.getChannelPlugin)(channel));
    const resolved = approvalCapability?.authorizeActorAction?.({
        cfg: params.cfg,
        accountId: params.accountId,
        senderId: params.senderId,
        action: "approve",
        approvalKind: params.kind,
    });
    if (!resolved) {
        return { authorized: true, explicit: false };
    }
    // Keep `resolved` by reference; cloning before this check would drop the
    // non-enumerable implicit-fallback marker.
    const implicitSameChatAuthorization = (0, approval_auth_helpers_js_1.isImplicitSameChatApprovalAuthorization)(resolved);
    const availability = approvalCapability?.getActionAvailabilityState?.({
        cfg: params.cfg,
        accountId: params.accountId,
        action: "approve",
        approvalKind: params.kind,
    });
    return {
        authorized: resolved.authorized,
        reason: resolved.reason,
        explicit: resolved.authorized
            ? !implicitSameChatAuthorization && availability?.kind !== "disabled"
            : true,
    };
}
