"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickSummaryFromOutput = pickSummaryFromOutput;
exports.pickSummaryFromPayloads = pickSummaryFromPayloads;
exports.pickLastNonEmptyTextFromPayloads = pickLastNonEmptyTextFromPayloads;
exports.pickLastDeliverablePayload = pickLastDeliverablePayload;
exports.pickDeliverablePayloads = pickDeliverablePayloads;
exports.isHeartbeatOnlyResponse = isHeartbeatOnlyResponse;
exports.resolveHeartbeatAckMaxChars = resolveHeartbeatAckMaxChars;
exports.resolveCronPayloadOutcome = resolveCronPayloadOutcome;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const heartbeat_js_1 = require("../../auto-reply/heartbeat.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const heartbeat_policy_js_1 = require("../heartbeat-policy.js");
function pickSummaryFromOutput(text) {
    const clean = (text ?? "").trim();
    if (!clean) {
        return undefined;
    }
    const limit = 2000;
    return clean.length > limit ? `${(0, utils_js_1.truncateUtf16Safe)(clean, limit)}…` : clean;
}
function pickSummaryFromPayloads(payloads) {
    for (let i = payloads.length - 1; i >= 0; i--) {
        if (payloads[i]?.isError) {
            continue;
        }
        const summary = pickSummaryFromOutput(payloads[i]?.text);
        if (summary) {
            return summary;
        }
    }
    for (let i = payloads.length - 1; i >= 0; i--) {
        const summary = pickSummaryFromOutput(payloads[i]?.text);
        if (summary) {
            return summary;
        }
    }
    return undefined;
}
function pickLastNonEmptyTextFromPayloads(payloads) {
    for (let i = payloads.length - 1; i >= 0; i--) {
        if (payloads[i]?.isError) {
            continue;
        }
        const clean = (payloads[i]?.text ?? "").trim();
        if (clean) {
            return clean;
        }
    }
    for (let i = payloads.length - 1; i >= 0; i--) {
        const clean = (payloads[i]?.text ?? "").trim();
        if (clean) {
            return clean;
        }
    }
    return undefined;
}
function isDeliverablePayload(payload) {
    if (!payload) {
        return false;
    }
    const hasInteractive = (payload.interactive?.blocks?.length ?? 0) > 0;
    const hasChannelData = Object.keys(payload.channelData ?? {}).length > 0;
    return (0, reply_payload_1.hasOutboundReplyContent)(payload, { trimText: true }) || hasInteractive || hasChannelData;
}
function payloadHasStructuredDeliveryContent(payload) {
    if (!payload) {
        return false;
    }
    return (payload.mediaUrl !== undefined ||
        (payload.mediaUrls?.length ?? 0) > 0 ||
        (payload.interactive?.blocks?.length ?? 0) > 0 ||
        Object.keys(payload.channelData ?? {}).length > 0);
}
function pickLastDeliverablePayload(payloads) {
    for (let i = payloads.length - 1; i >= 0; i--) {
        if (payloads[i]?.isError) {
            continue;
        }
        if (isDeliverablePayload(payloads[i])) {
            return payloads[i];
        }
    }
    for (let i = payloads.length - 1; i >= 0; i--) {
        if (isDeliverablePayload(payloads[i])) {
            return payloads[i];
        }
    }
    return undefined;
}
function pickDeliverablePayloads(payloads) {
    const successfulDeliverablePayloads = payloads.filter((payload) => payload != null && payload.isError !== true && isDeliverablePayload(payload));
    if (successfulDeliverablePayloads.length > 0) {
        return successfulDeliverablePayloads;
    }
    const lastDeliverablePayload = pickLastDeliverablePayload(payloads);
    return lastDeliverablePayload ? [lastDeliverablePayload] : [];
}
/**
 * Check if delivery should be skipped because the agent signaled no user-visible update.
 * Returns true when any payload is a heartbeat ack token and no payload contains media.
 */
function isHeartbeatOnlyResponse(payloads, ackMaxChars) {
    return (0, heartbeat_policy_js_1.shouldSkipHeartbeatOnlyDelivery)(payloads, ackMaxChars);
}
function resolveHeartbeatAckMaxChars(agentCfg) {
    const raw = agentCfg?.heartbeat?.ackMaxChars ?? heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS;
    return Math.max(0, raw);
}
function resolveCronPayloadOutcome(params) {
    const firstText = params.payloads[0]?.text ?? "";
    const fallbackSummary = pickSummaryFromPayloads(params.payloads) ?? pickSummaryFromOutput(firstText);
    const fallbackOutputText = pickLastNonEmptyTextFromPayloads(params.payloads);
    const deliveryPayload = pickLastDeliverablePayload(params.payloads);
    const selectedDeliveryPayloads = pickDeliverablePayloads(params.payloads);
    const deliveryPayloadHasStructuredContent = payloadHasStructuredDeliveryContent(deliveryPayload);
    const hasErrorPayload = params.payloads.some((payload) => payload?.isError === true);
    const lastErrorPayloadIndex = params.payloads.findLastIndex((payload) => payload?.isError === true);
    const hasSuccessfulPayloadAfterLastError = !params.runLevelError &&
        lastErrorPayloadIndex >= 0 &&
        params.payloads
            .slice(lastErrorPayloadIndex + 1)
            .some((payload) => payload?.isError !== true && Boolean(payload?.text?.trim()));
    const hasFatalErrorPayload = hasErrorPayload && !hasSuccessfulPayloadAfterLastError;
    const normalizedFinalAssistantVisibleText = (0, string_coerce_js_1.normalizeOptionalString)(params.finalAssistantVisibleText);
    const hasStructuredDeliveryPayloads = selectedDeliveryPayloads.some((payload) => payloadHasStructuredDeliveryContent(payload));
    // Keep structured/media announce payloads intact. Only collapse purely textual
    // cron announce output to the final assistant-visible answer.
    const shouldUseFinalAssistantVisibleText = params.preferFinalAssistantVisibleText === true &&
        normalizedFinalAssistantVisibleText !== undefined &&
        !hasFatalErrorPayload &&
        !hasStructuredDeliveryPayloads;
    const summary = shouldUseFinalAssistantVisibleText
        ? (pickSummaryFromOutput(normalizedFinalAssistantVisibleText) ?? fallbackSummary)
        : fallbackSummary;
    const outputText = shouldUseFinalAssistantVisibleText
        ? normalizedFinalAssistantVisibleText
        : fallbackOutputText;
    const synthesizedText = (0, string_coerce_js_1.normalizeOptionalString)(outputText) ?? (0, string_coerce_js_1.normalizeOptionalString)(summary);
    const resolvedDeliveryPayloads = shouldUseFinalAssistantVisibleText
        ? [{ text: normalizedFinalAssistantVisibleText }]
        : selectedDeliveryPayloads.length > 0
            ? selectedDeliveryPayloads
            : synthesizedText
                ? [{ text: synthesizedText }]
                : [];
    const lastErrorPayloadText = [...params.payloads]
        .toReversed()
        .find((payload) => payload?.isError === true && Boolean(payload?.text?.trim()))
        ?.text?.trim();
    return {
        summary,
        outputText,
        synthesizedText,
        deliveryPayload,
        deliveryPayloads: resolvedDeliveryPayloads,
        deliveryPayloadHasStructuredContent,
        hasFatalErrorPayload,
        embeddedRunError: hasFatalErrorPayload
            ? (lastErrorPayloadText ?? "cron isolated run returned an error payload")
            : undefined,
    };
}
