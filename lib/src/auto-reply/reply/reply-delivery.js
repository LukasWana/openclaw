"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeReplyPayloadDirectives = normalizeReplyPayloadDirectives;
exports.createBlockReplyDeliveryHandler = createBlockReplyDeliveryHandler;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const globals_js_1 = require("../../globals.js");
const reply_payload_js_1 = require("../reply-payload.js");
const tokens_js_1 = require("../tokens.js");
const block_reply_pipeline_js_1 = require("./block-reply-pipeline.js");
const reply_directives_js_1 = require("./reply-directives.js");
const reply_payloads_js_1 = require("./reply-payloads.js");
function normalizeReplyPayloadDirectives(params) {
    const parseMode = params.parseMode ?? "always";
    const silentToken = params.silentToken ?? tokens_js_1.SILENT_REPLY_TOKEN;
    const sourceText = params.payload.text ?? "";
    const shouldParse = parseMode === "always" ||
        (parseMode === "auto" &&
            (sourceText.includes("[[") ||
                sourceText.includes("MEDIA:") ||
                sourceText.includes(silentToken)));
    const parsed = shouldParse
        ? (0, reply_directives_js_1.parseReplyDirectives)(sourceText, {
            currentMessageId: params.currentMessageId,
            silentToken,
        })
        : undefined;
    let text = parsed ? parsed.text || undefined : params.payload.text || undefined;
    if (params.trimLeadingWhitespace && text) {
        text = text.trimStart() || undefined;
    }
    const mediaUrls = params.payload.mediaUrls ?? parsed?.mediaUrls;
    const mediaUrl = params.payload.mediaUrl ?? parsed?.mediaUrl ?? mediaUrls?.[0];
    return {
        payload: {
            ...params.payload,
            text,
            mediaUrls,
            mediaUrl,
            replyToId: params.payload.replyToId ?? parsed?.replyToId,
            replyToTag: params.payload.replyToTag || parsed?.replyToTag,
            replyToCurrent: params.payload.replyToCurrent || parsed?.replyToCurrent,
            audioAsVoice: Boolean(params.payload.audioAsVoice || parsed?.audioAsVoice),
        },
        isSilent: parsed?.isSilent ?? false,
    };
}
function carryReplyPayloadMetadata(source, target) {
    const metadata = (0, reply_payload_js_1.getReplyPayloadMetadata)(source);
    return metadata ? (0, reply_payload_js_1.setReplyPayloadMetadata)(target, metadata) : target;
}
async function sendDirectBlockReply(params) {
    params.directlySentBlockKeys.add((0, block_reply_pipeline_js_1.createBlockReplyContentKey)(params.trackingPayload));
    await params.onBlockReply(params.payload);
}
function createBlockReplyDeliveryHandler(params) {
    return async (payload) => {
        const { text, skip } = params.normalizeStreamingText(payload);
        if (skip && !(0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia) {
            return;
        }
        const taggedPayload = (0, reply_payloads_js_1.applyReplyTagsToPayload)({
            ...payload,
            text,
            mediaUrl: payload.mediaUrl ?? payload.mediaUrls?.[0],
            replyToId: payload.replyToId ??
                (payload.replyToCurrent === false ? undefined : params.currentMessageId),
        }, params.currentMessageId);
        // Let through payloads with audioAsVoice flag even if empty (need to track it).
        if (!(0, reply_payloads_js_1.isRenderablePayload)(taggedPayload) && !payload.audioAsVoice) {
            return;
        }
        const normalized = normalizeReplyPayloadDirectives({
            payload: taggedPayload,
            currentMessageId: params.currentMessageId,
            silentToken: tokens_js_1.SILENT_REPLY_TOKEN,
            trimLeadingWhitespace: true,
            parseMode: "auto",
        });
        const mediaNormalizedPayload = params.normalizeMediaPaths
            ? await params.normalizeMediaPaths(normalized.payload)
            : normalized.payload;
        const blockPayload = carryReplyPayloadMetadata(payload, params.applyReplyToMode(mediaNormalizedPayload));
        const blockHasMedia = (0, reply_payload_1.resolveSendableOutboundReplyParts)(blockPayload).hasMedia;
        // Skip empty payloads unless they have audioAsVoice flag (need to track it).
        if (!blockPayload.text && !blockHasMedia && !blockPayload.audioAsVoice) {
            return;
        }
        if (normalized.isSilent && !blockHasMedia) {
            return;
        }
        if (blockPayload.text) {
            void params.typingSignals.signalTextDelta(blockPayload.text).catch((err) => {
                (0, globals_js_1.logVerbose)(`block reply typing signal failed: ${String(err)}`);
            });
        }
        // Use pipeline if available (block streaming enabled), otherwise send directly.
        if (params.blockStreamingEnabled && params.blockReplyPipeline) {
            params.blockReplyPipeline.enqueue(blockPayload);
        }
        else if (params.blockStreamingEnabled) {
            // Send directly when flushing before tool execution (no pipeline but streaming enabled).
            // Track sent key to avoid duplicate in final payloads.
            await sendDirectBlockReply({
                onBlockReply: params.onBlockReply,
                directlySentBlockKeys: params.directlySentBlockKeys,
                trackingPayload: blockPayload,
                payload: blockPayload,
            });
        }
        else if (blockHasMedia) {
            // When block streaming is disabled, text-only block replies are accumulated into the
            // final response. Media cannot be reconstructed later, so send it immediately and let
            // the assistant's final text arrive through the normal final-reply path.
            await sendDirectBlockReply({
                onBlockReply: params.onBlockReply,
                directlySentBlockKeys: params.directlySentBlockKeys,
                trackingPayload: blockPayload,
                payload: { ...blockPayload, text: undefined },
            });
        }
        // When streaming is disabled entirely, text-only blocks are accumulated in final text.
    };
}
