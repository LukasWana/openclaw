"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSkipHeartbeatOnlyDelivery = shouldSkipHeartbeatOnlyDelivery;
exports.shouldEnqueueCronMainSummary = shouldEnqueueCronMainSummary;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
function shouldSkipHeartbeatOnlyDelivery(payloads, ackMaxChars) {
    if (payloads.length === 0) {
        return true;
    }
    const hasAnyMedia = payloads.some((payload) => (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia);
    if (hasAnyMedia) {
        return false;
    }
    return payloads.some((payload) => {
        const result = (0, heartbeat_js_1.stripHeartbeatToken)(payload.text, {
            mode: "heartbeat",
            maxAckChars: ackMaxChars,
        });
        return result.shouldSkip;
    });
}
function shouldEnqueueCronMainSummary(params) {
    const summaryText = params.summaryText?.trim();
    return Boolean(summaryText &&
        params.isCronSystemEvent(summaryText) &&
        params.deliveryRequested &&
        !params.delivered &&
        params.deliveryAttempted !== true &&
        !params.suppressMainSummary);
}
