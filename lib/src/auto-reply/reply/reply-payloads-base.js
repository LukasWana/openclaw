"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatBtwTextForExternalDelivery = formatBtwTextForExternalDelivery;
exports.applyReplyTagsToPayload = applyReplyTagsToPayload;
exports.isRenderablePayload = isRenderablePayload;
exports.shouldSuppressReasoningPayload = shouldSuppressReasoningPayload;
exports.applyReplyThreading = applyReplyThreading;
const payload_js_1 = require("../../interactive/payload.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const reply_tags_js_1 = require("./reply-tags.js");
const reply_threading_js_1 = require("./reply-threading.js");
function formatBtwTextForExternalDelivery(payload) {
    const text = (0, string_coerce_js_1.normalizeOptionalString)(payload.text);
    if (!text) {
        return payload.text;
    }
    const question = (0, string_coerce_js_1.normalizeOptionalString)(payload.btw?.question);
    if (!question) {
        return payload.text;
    }
    const formatted = `BTW\nQuestion: ${question}\n\n${text}`;
    return text === formatted || text.startsWith("BTW\nQuestion:") ? text : formatted;
}
function resolveReplyThreadingForPayload(params) {
    const implicitReplyToId = (0, string_coerce_js_1.normalizeOptionalString)(params.implicitReplyToId);
    const currentMessageId = (0, string_coerce_js_1.normalizeOptionalString)(params.currentMessageId);
    const allowImplicitReplyToCurrentMessage = (0, reply_threading_js_1.resolveImplicitCurrentMessageReplyAllowance)(params.replyToMode, params.replyThreading);
    let resolved = params.payload.replyToId ||
        params.payload.replyToCurrent === false ||
        !implicitReplyToId ||
        !allowImplicitReplyToCurrentMessage
        ? params.payload
        : { ...params.payload, replyToId: implicitReplyToId };
    if (typeof resolved.text === "string" && resolved.text.includes("[[")) {
        const { cleaned, replyToId, replyToCurrent, hasTag } = (0, reply_tags_js_1.extractReplyToTag)(resolved.text, currentMessageId);
        resolved = {
            ...resolved,
            text: cleaned ? cleaned : undefined,
            replyToId: replyToId ?? resolved.replyToId,
            replyToTag: hasTag || resolved.replyToTag,
            replyToCurrent: replyToCurrent || resolved.replyToCurrent,
        };
    }
    if (resolved.replyToCurrent && !resolved.replyToId && currentMessageId) {
        resolved = {
            ...resolved,
            replyToId: currentMessageId,
        };
    }
    return resolved;
}
function applyReplyTagsToPayload(payload, currentMessageId) {
    return resolveReplyThreadingForPayload({ payload, currentMessageId });
}
function isRenderablePayload(payload) {
    return (0, payload_js_1.hasReplyPayloadContent)(payload, { extraContent: payload.audioAsVoice });
}
function shouldSuppressReasoningPayload(payload) {
    return payload.isReasoning === true;
}
function applyReplyThreading(params) {
    const { payloads, replyToMode, replyToChannel, currentMessageId, replyThreading } = params;
    const applyReplyToMode = (0, reply_threading_js_1.createReplyToModeFilterForChannel)(replyToMode, replyToChannel);
    const implicitReplyToId = (0, string_coerce_js_1.normalizeOptionalString)(currentMessageId);
    return payloads
        .map((payload) => resolveReplyThreadingForPayload({
        payload,
        replyToMode,
        implicitReplyToId,
        currentMessageId,
        replyThreading,
    }))
        .filter(isRenderablePayload)
        .map(applyReplyToMode);
}
