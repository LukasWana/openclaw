"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveExternalBestEffortDeliveryTarget = resolveExternalBestEffortDeliveryTarget;
exports.shouldDowngradeDeliveryToSessionOnly = shouldDowngradeDeliveryToSessionOnly;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
function resolveExternalBestEffortDeliveryTarget(params) {
    const normalizedChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.channel);
    const channel = normalizedChannel && (0, message_channel_js_1.isDeliverableMessageChannel)(normalizedChannel)
        ? normalizedChannel
        : undefined;
    const to = (0, string_coerce_js_1.normalizeOptionalString)(params.to);
    const deliver = Boolean(channel && to);
    return {
        deliver,
        channel: deliver ? channel : undefined,
        to: deliver ? to : undefined,
        accountId: deliver ? (0, string_coerce_js_1.normalizeOptionalString)(params.accountId) : undefined,
        threadId: deliver && params.threadId != null && params.threadId !== ""
            ? String(params.threadId)
            : undefined,
    };
}
function shouldDowngradeDeliveryToSessionOnly(params) {
    return (params.wantsDelivery &&
        params.bestEffortDeliver &&
        params.resolvedChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL);
}
