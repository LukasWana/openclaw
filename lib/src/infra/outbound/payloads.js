"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOutboundPayloadPlan = createOutboundPayloadPlan;
exports.projectOutboundPayloadPlanForDelivery = projectOutboundPayloadPlanForDelivery;
exports.projectOutboundPayloadPlanForOutbound = projectOutboundPayloadPlanForOutbound;
exports.projectOutboundPayloadPlanForJson = projectOutboundPayloadPlanForJson;
exports.projectOutboundPayloadPlanForMirror = projectOutboundPayloadPlanForMirror;
exports.summarizeOutboundPayloadForTransport = summarizeOutboundPayloadForTransport;
exports.normalizeReplyPayloadsForDelivery = normalizeReplyPayloadsForDelivery;
exports.normalizeOutboundPayloads = normalizeOutboundPayloads;
exports.normalizeOutboundPayloadsForJson = normalizeOutboundPayloadsForJson;
exports.formatOutboundPayloadLog = formatOutboundPayloadLog;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const reply_directives_js_1 = require("../../auto-reply/reply/reply-directives.js");
const reply_payloads_js_1 = require("../../auto-reply/reply/reply-payloads.js");
const payload_js_1 = require("../../interactive/payload.js");
function isSuppressedRelayStatusText(text) {
    const normalized = text.trim();
    if (!normalized) {
        return false;
    }
    if (/^no channel reply\.?$/i.test(normalized)) {
        return true;
    }
    if (/^replied in-thread\.?$/i.test(normalized)) {
        return true;
    }
    if (/^replied in #[-\w]+\.?$/i.test(normalized)) {
        return true;
    }
    // Prevent relay housekeeping text from leaking into user-visible channels.
    if (/^updated\s+\[[^\]]*wiki\/[^\]]+\](?:\([^)]+\))?(?:\s+with\b[\s\S]*)?(?:\.\s*)?(?:no channel reply\.?)?$/i.test(normalized)) {
        return true;
    }
    return false;
}
function mergeMediaUrls(...lists) {
    const seen = new Set();
    const merged = [];
    for (const list of lists) {
        if (!list) {
            continue;
        }
        for (const entry of list) {
            const trimmed = entry?.trim();
            if (!trimmed) {
                continue;
            }
            if (seen.has(trimmed)) {
                continue;
            }
            seen.add(trimmed);
            merged.push(trimmed);
        }
    }
    return merged;
}
function createOutboundPayloadPlanEntry(payload) {
    if ((0, reply_payloads_js_1.shouldSuppressReasoningPayload)(payload)) {
        return null;
    }
    const parsed = (0, reply_directives_js_1.parseReplyDirectives)(payload.text ?? "");
    const explicitMediaUrls = payload.mediaUrls ?? parsed.mediaUrls;
    const explicitMediaUrl = payload.mediaUrl ?? parsed.mediaUrl;
    const mergedMedia = mergeMediaUrls(explicitMediaUrls, explicitMediaUrl ? [explicitMediaUrl] : undefined);
    const parsedText = parsed.text ?? "";
    if (isSuppressedRelayStatusText(parsedText) && mergedMedia.length === 0) {
        return null;
    }
    if (parsed.isSilent && mergedMedia.length === 0) {
        return null;
    }
    const hasMultipleMedia = (explicitMediaUrls?.length ?? 0) > 1;
    const resolvedMediaUrl = hasMultipleMedia ? undefined : explicitMediaUrl;
    const normalizedPayload = {
        ...payload,
        text: (0, reply_payloads_js_1.formatBtwTextForExternalDelivery)({
            ...payload,
            text: parsedText,
        }) ?? "",
        mediaUrls: mergedMedia.length ? mergedMedia : undefined,
        mediaUrl: resolvedMediaUrl,
        replyToId: payload.replyToId ?? parsed.replyToId,
        replyToTag: payload.replyToTag || parsed.replyToTag,
        replyToCurrent: payload.replyToCurrent || parsed.replyToCurrent,
        audioAsVoice: Boolean(payload.audioAsVoice || parsed.audioAsVoice),
    };
    if (!(0, reply_payloads_js_1.isRenderablePayload)(normalizedPayload)) {
        return null;
    }
    const parts = (0, reply_payload_1.resolveSendableOutboundReplyParts)(normalizedPayload);
    const hasChannelData = (0, payload_js_1.hasReplyChannelData)(normalizedPayload.channelData);
    return {
        payload: normalizedPayload,
        parts,
        hasInteractive: (0, payload_js_1.hasInteractiveReplyBlocks)(normalizedPayload.interactive),
        hasChannelData,
    };
}
function createOutboundPayloadPlan(payloads) {
    // Intentionally scoped to channel-agnostic normalization and projection inputs.
    // Transport concerns (queueing, hooks, retries), channel transforms, and
    // heartbeat-specific token semantics remain outside this plan boundary.
    const plan = [];
    for (const payload of payloads) {
        const entry = createOutboundPayloadPlanEntry(payload);
        if (!entry) {
            continue;
        }
        plan.push(entry);
    }
    return plan;
}
function projectOutboundPayloadPlanForDelivery(plan) {
    return plan.map((entry) => entry.payload);
}
function projectOutboundPayloadPlanForOutbound(plan) {
    const normalizedPayloads = [];
    for (const entry of plan) {
        const payload = entry.payload;
        const text = entry.parts.text;
        if (!(0, payload_js_1.hasReplyPayloadContent)({ ...payload, text, mediaUrls: entry.parts.mediaUrls }, { hasChannelData: entry.hasChannelData })) {
            continue;
        }
        normalizedPayloads.push({
            text,
            mediaUrls: entry.parts.mediaUrls,
            audioAsVoice: payload.audioAsVoice === true ? true : undefined,
            ...(entry.hasInteractive ? { interactive: payload.interactive } : {}),
            ...(entry.hasChannelData ? { channelData: payload.channelData } : {}),
        });
    }
    return normalizedPayloads;
}
function projectOutboundPayloadPlanForJson(plan) {
    const normalized = [];
    for (const entry of plan) {
        const payload = entry.payload;
        normalized.push({
            text: entry.parts.text,
            mediaUrl: payload.mediaUrl ?? null,
            mediaUrls: entry.parts.mediaUrls.length ? entry.parts.mediaUrls : undefined,
            audioAsVoice: payload.audioAsVoice === true ? true : undefined,
            interactive: payload.interactive,
            channelData: payload.channelData,
        });
    }
    return normalized;
}
function projectOutboundPayloadPlanForMirror(plan) {
    return {
        text: plan
            .map((entry) => entry.payload.text)
            .filter((text) => Boolean(text))
            .join("\n"),
        mediaUrls: plan.flatMap((entry) => entry.parts.mediaUrls),
    };
}
function summarizeOutboundPayloadForTransport(payload) {
    const parts = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload);
    return {
        text: parts.text,
        mediaUrls: parts.mediaUrls,
        audioAsVoice: payload.audioAsVoice === true ? true : undefined,
        interactive: payload.interactive,
        channelData: payload.channelData,
    };
}
function normalizeReplyPayloadsForDelivery(payloads) {
    return projectOutboundPayloadPlanForDelivery(createOutboundPayloadPlan(payloads));
}
function normalizeOutboundPayloads(payloads) {
    return projectOutboundPayloadPlanForOutbound(createOutboundPayloadPlan(payloads));
}
function normalizeOutboundPayloadsForJson(payloads) {
    return projectOutboundPayloadPlanForJson(createOutboundPayloadPlan(payloads));
}
function formatOutboundPayloadLog(payload) {
    const lines = [];
    if (payload.text) {
        lines.push(payload.text.trimEnd());
    }
    for (const url of payload.mediaUrls) {
        lines.push(`MEDIA:${url}`);
    }
    return lines.join("\n");
}
