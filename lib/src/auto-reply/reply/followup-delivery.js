"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveFollowupDeliveryPayloads = resolveFollowupDeliveryPayloads;
const heartbeat_js_1 = require("../heartbeat.js");
const origin_routing_js_1 = require("./origin-routing.js");
const reply_payloads_js_1 = require("./reply-payloads.js");
const reply_threading_js_1 = require("./reply-threading.js");
function hasReplyPayloadMedia(payload) {
    if (typeof payload.mediaUrl === "string" && payload.mediaUrl.trim().length > 0) {
        return true;
    }
    return Array.isArray(payload.mediaUrls) && payload.mediaUrls.some((url) => url.trim().length > 0);
}
function resolveFollowupDeliveryPayloads(params) {
    const replyToChannel = (0, origin_routing_js_1.resolveOriginMessageProvider)({
        originatingChannel: params.originatingChannel,
        provider: params.messageProvider,
    });
    const replyToMode = (0, reply_threading_js_1.resolveReplyToMode)(params.cfg, replyToChannel, params.originatingAccountId, params.originatingChatType);
    const sanitizedPayloads = params.payloads.flatMap((payload) => {
        const text = payload.text;
        if (!text || !text.includes("HEARTBEAT_OK")) {
            return [payload];
        }
        const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(text, { mode: "message" });
        const hasMedia = hasReplyPayloadMedia(payload);
        if (stripped.shouldSkip && !hasMedia) {
            return [];
        }
        return [{ ...payload, text: stripped.text }];
    });
    const replyTaggedPayloads = (0, reply_payloads_js_1.applyReplyThreading)({
        payloads: sanitizedPayloads,
        replyToMode,
        replyToChannel,
    });
    const dedupedPayloads = (0, reply_payloads_js_1.filterMessagingToolDuplicates)({
        payloads: replyTaggedPayloads,
        sentTexts: params.sentTexts ?? [],
    });
    const mediaFilteredPayloads = (0, reply_payloads_js_1.filterMessagingToolMediaDuplicates)({
        payloads: dedupedPayloads,
        sentMediaUrls: params.sentMediaUrls ?? [],
    });
    const suppressMessagingToolReplies = (0, reply_payloads_js_1.shouldSuppressMessagingToolReplies)({
        messageProvider: replyToChannel,
        messagingToolSentTargets: params.sentTargets,
        originatingTo: (0, origin_routing_js_1.resolveOriginMessageTo)({
            originatingTo: params.originatingTo,
        }),
        accountId: (0, origin_routing_js_1.resolveOriginAccountId)({
            originatingAccountId: params.originatingAccountId,
        }),
    });
    return suppressMessagingToolReplies ? [] : mediaFilteredPayloads;
}
