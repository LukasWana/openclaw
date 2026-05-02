"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentDeliveryPlan = resolveAgentDeliveryPlan;
exports.resolveAgentOutboundTarget = resolveAgentOutboundTarget;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const account_id_js_1 = require("../../utils/account-id.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const targets_js_1 = require("./targets.js");
function resolveAgentDeliveryPlan(params) {
    const requestedRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.requestedChannel) ?? "";
    const normalizedRequested = requestedRaw ? (0, message_channel_js_1.normalizeMessageChannel)(requestedRaw) : undefined;
    const requestedChannel = normalizedRequested || "last";
    const explicitTo = (0, string_coerce_js_1.normalizeOptionalString)(params.explicitTo) ?? undefined;
    // Resolve turn-source channel for cross-channel safety.
    const normalizedTurnSource = params.turnSourceChannel
        ? (0, message_channel_js_1.normalizeMessageChannel)(params.turnSourceChannel)
        : undefined;
    const turnSourceChannel = normalizedTurnSource && (0, message_channel_js_1.isDeliverableMessageChannel)(normalizedTurnSource)
        ? normalizedTurnSource
        : undefined;
    const turnSourceTo = (0, string_coerce_js_1.normalizeOptionalString)(params.turnSourceTo) ?? undefined;
    const turnSourceAccountId = (0, account_id_js_1.normalizeAccountId)(params.turnSourceAccountId);
    const turnSourceThreadId = params.turnSourceThreadId != null && params.turnSourceThreadId !== ""
        ? params.turnSourceThreadId
        : undefined;
    const baseDelivery = (0, targets_js_1.resolveSessionDeliveryTarget)({
        entry: params.sessionEntry,
        requestedChannel: requestedChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL ? "last" : requestedChannel,
        explicitTo,
        explicitThreadId: params.explicitThreadId,
        turnSourceChannel,
        turnSourceTo,
        turnSourceAccountId,
        turnSourceThreadId,
    });
    const resolvedChannel = (() => {
        if (requestedChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
            return message_channel_js_1.INTERNAL_MESSAGE_CHANNEL;
        }
        if (requestedChannel === "last") {
            if (baseDelivery.channel && baseDelivery.channel !== message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
                return baseDelivery.channel;
            }
            return message_channel_js_1.INTERNAL_MESSAGE_CHANNEL;
        }
        if ((0, message_channel_js_1.isGatewayMessageChannel)(requestedChannel)) {
            return requestedChannel;
        }
        if (baseDelivery.channel && baseDelivery.channel !== message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
            return baseDelivery.channel;
        }
        return message_channel_js_1.INTERNAL_MESSAGE_CHANNEL;
    })();
    const deliveryTargetMode = explicitTo
        ? "explicit"
        : (0, message_channel_js_1.isDeliverableMessageChannel)(resolvedChannel)
            ? "implicit"
            : undefined;
    const resolvedAccountId = (0, account_id_js_1.normalizeAccountId)(params.accountId) ??
        (deliveryTargetMode === "implicit" ? baseDelivery.accountId : undefined);
    let resolvedTo = explicitTo;
    if (!resolvedTo &&
        (0, message_channel_js_1.isDeliverableMessageChannel)(resolvedChannel) &&
        resolvedChannel === baseDelivery.lastChannel) {
        resolvedTo = baseDelivery.lastTo;
    }
    return {
        baseDelivery,
        resolvedChannel,
        resolvedTo,
        resolvedAccountId,
        resolvedThreadId: baseDelivery.threadId,
        deliveryTargetMode,
    };
}
function resolveAgentOutboundTarget(params) {
    const targetMode = params.targetMode ??
        params.plan.deliveryTargetMode ??
        (params.plan.resolvedTo ? "explicit" : "implicit");
    if (!(0, message_channel_js_1.isDeliverableMessageChannel)(params.plan.resolvedChannel)) {
        return {
            resolvedTarget: null,
            resolvedTo: params.plan.resolvedTo,
            targetMode,
        };
    }
    if (params.validateExplicitTarget !== true && params.plan.resolvedTo) {
        return {
            resolvedTarget: null,
            resolvedTo: params.plan.resolvedTo,
            targetMode,
        };
    }
    const resolvedTarget = (0, targets_js_1.resolveOutboundTarget)({
        channel: params.plan.resolvedChannel,
        to: params.plan.resolvedTo,
        cfg: params.cfg,
        accountId: params.plan.resolvedAccountId,
        mode: targetMode,
    });
    return {
        resolvedTarget,
        resolvedTo: resolvedTarget.ok ? resolvedTarget.to : params.plan.resolvedTo,
        targetMode,
    };
}
