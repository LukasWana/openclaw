"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildEmbeddedRunPayloads = buildEmbeddedRunPayloads;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const reply_directives_js_1 = require("../../../auto-reply/reply/reply-directives.js");
const tokens_js_1 = require("../../../auto-reply/tokens.js");
const tool_meta_js_1 = require("../../../auto-reply/tool-meta.js");
const session_key_js_1 = require("../../../routing/session-key.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const pi_embedded_helpers_js_1 = require("../../pi-embedded-helpers.js");
const pi_embedded_utils_js_1 = require("../../pi-embedded-utils.js");
const tool_error_summary_js_1 = require("../../tool-error-summary.js");
const tool_mutation_js_1 = require("../../tool-mutation.js");
const RECOVERABLE_TOOL_ERROR_KEYWORDS = [
    "required",
    "missing",
    "invalid",
    "must be",
    "must have",
    "needs",
    "requires",
];
function isRecoverableToolError(error) {
    const errorLower = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(error) ?? "";
    return RECOVERABLE_TOOL_ERROR_KEYWORDS.some((keyword) => errorLower.includes(keyword));
}
function isVerboseToolDetailEnabled(level) {
    return level === "on" || level === "full";
}
function shouldIncludeToolErrorDetails(params) {
    if (isVerboseToolDetailEnabled(params.verboseLevel)) {
        return true;
    }
    return ((0, tool_error_summary_js_1.isExecLikeToolName)(params.lastToolError.toolName) &&
        params.lastToolError.timedOut === true &&
        (params.isCronTrigger === true || (0, session_key_js_1.isCronSessionKey)(params.sessionKey)));
}
function resolveToolErrorWarningPolicy(params) {
    const normalizedToolName = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.lastToolError.toolName) ?? "";
    const includeDetails = shouldIncludeToolErrorDetails(params);
    if (params.suppressToolErrorWarnings) {
        return { showWarning: false, includeDetails };
    }
    if ((0, tool_error_summary_js_1.isExecLikeToolName)(params.lastToolError.toolName) && !includeDetails) {
        return { showWarning: false, includeDetails };
    }
    // sessions_send timeouts and errors are transient inter-session communication
    // issues — the message may still have been delivered. Suppress warnings to
    // prevent raw error text from leaking into the chat surface (#23989).
    if (normalizedToolName === "sessions_send") {
        return { showWarning: false, includeDetails };
    }
    const isMutatingToolError = params.lastToolError.mutatingAction ?? (0, tool_mutation_js_1.isLikelyMutatingToolName)(params.lastToolError.toolName);
    if (isMutatingToolError) {
        return { showWarning: true, includeDetails };
    }
    if (params.suppressToolErrors) {
        return { showWarning: false, includeDetails };
    }
    return {
        showWarning: !params.hasUserFacingReply && !isRecoverableToolError(params.lastToolError.error),
        includeDetails,
    };
}
function buildEmbeddedRunPayloads(params) {
    const replyItems = [];
    const useMarkdown = params.toolResultFormat === "markdown";
    const suppressAssistantArtifacts = params.didSendDeterministicApprovalPrompt === true;
    const lastAssistantErrored = params.lastAssistant?.stopReason === "error";
    const errorText = params.lastAssistant && lastAssistantErrored
        ? suppressAssistantArtifacts
            ? undefined
            : (0, pi_embedded_helpers_js_1.formatAssistantErrorText)(params.lastAssistant, {
                cfg: params.config,
                sessionKey: params.sessionKey,
                provider: params.provider,
                model: params.model,
            })
        : undefined;
    const rawErrorMessage = lastAssistantErrored
        ? (0, string_coerce_js_1.normalizeOptionalString)(params.lastAssistant?.errorMessage)
        : undefined;
    const rawErrorFingerprint = rawErrorMessage
        ? (0, pi_embedded_helpers_js_1.getApiErrorPayloadFingerprint)(rawErrorMessage)
        : null;
    const formattedRawErrorMessage = rawErrorMessage
        ? (0, pi_embedded_helpers_js_1.formatRawAssistantErrorForUi)(rawErrorMessage)
        : null;
    const normalizedFormattedRawErrorMessage = formattedRawErrorMessage
        ? (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(formattedRawErrorMessage)
        : null;
    const normalizedRawErrorText = rawErrorMessage
        ? (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(rawErrorMessage)
        : null;
    const normalizedErrorText = errorText ? (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(errorText) : null;
    const normalizedGenericBillingErrorText = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(pi_embedded_helpers_js_1.BILLING_ERROR_USER_MESSAGE);
    const genericErrorText = "The AI service returned an error. Please try again.";
    if (errorText) {
        replyItems.push({ text: errorText, isError: true });
    }
    const inlineToolResults = params.inlineToolResultsAllowed && params.verboseLevel !== "off" && params.toolMetas.length > 0;
    if (inlineToolResults) {
        for (const { toolName, meta } of params.toolMetas) {
            const agg = (0, tool_meta_js_1.formatToolAggregate)(toolName, meta ? [meta] : [], {
                markdown: useMarkdown,
            });
            const { text: cleanedText, mediaUrls, audioAsVoice, replyToId, replyToTag, replyToCurrent, } = (0, reply_directives_js_1.parseReplyDirectives)(agg);
            if (cleanedText) {
                replyItems.push({
                    text: cleanedText,
                    media: mediaUrls,
                    audioAsVoice,
                    replyToId,
                    replyToTag,
                    replyToCurrent,
                });
            }
        }
    }
    const reasoningText = suppressAssistantArtifacts
        ? ""
        : params.lastAssistant && params.reasoningLevel === "on"
            ? (0, pi_embedded_utils_js_1.formatReasoningMessage)((0, pi_embedded_utils_js_1.extractAssistantThinking)(params.lastAssistant))
            : "";
    if (reasoningText) {
        replyItems.push({ text: reasoningText, isReasoning: true });
    }
    const fallbackAnswerText = params.lastAssistant
        ? (0, pi_embedded_utils_js_1.extractAssistantVisibleText)(params.lastAssistant)
        : "";
    const shouldSuppressRawErrorText = (text) => {
        if (!lastAssistantErrored) {
            return false;
        }
        const trimmed = text.trim();
        if (!trimmed) {
            return false;
        }
        if (errorText) {
            const normalized = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(trimmed);
            if (normalized && normalizedErrorText && normalized === normalizedErrorText) {
                return true;
            }
            if (trimmed === genericErrorText) {
                return true;
            }
            if (normalized &&
                normalizedGenericBillingErrorText &&
                normalized === normalizedGenericBillingErrorText) {
                return true;
            }
        }
        if (rawErrorMessage && trimmed === rawErrorMessage) {
            return true;
        }
        if (formattedRawErrorMessage && trimmed === formattedRawErrorMessage) {
            return true;
        }
        if (normalizedRawErrorText) {
            const normalized = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(trimmed);
            if (normalized && normalized === normalizedRawErrorText) {
                return true;
            }
        }
        if (normalizedFormattedRawErrorMessage) {
            const normalized = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(trimmed);
            if (normalized && normalized === normalizedFormattedRawErrorMessage) {
                return true;
            }
        }
        if (rawErrorFingerprint) {
            const fingerprint = (0, pi_embedded_helpers_js_1.getApiErrorPayloadFingerprint)(trimmed);
            if (fingerprint && fingerprint === rawErrorFingerprint) {
                return true;
            }
        }
        return (0, pi_embedded_helpers_js_1.isRawApiErrorPayload)(trimmed);
    };
    const answerTexts = suppressAssistantArtifacts
        ? []
        : (params.assistantTexts.length
            ? params.assistantTexts
            : fallbackAnswerText
                ? [fallbackAnswerText]
                : []).filter((text) => !shouldSuppressRawErrorText(text));
    let hasUserFacingAssistantReply = false;
    for (const text of answerTexts) {
        const { text: cleanedText, mediaUrls, audioAsVoice, replyToId, replyToTag, replyToCurrent, } = (0, reply_directives_js_1.parseReplyDirectives)(text);
        if (!cleanedText && (!mediaUrls || mediaUrls.length === 0) && !audioAsVoice) {
            continue;
        }
        replyItems.push({
            text: cleanedText,
            media: mediaUrls,
            audioAsVoice,
            replyToId,
            replyToTag,
            replyToCurrent,
        });
        hasUserFacingAssistantReply = true;
    }
    if (params.lastToolError) {
        const warningPolicy = resolveToolErrorWarningPolicy({
            lastToolError: params.lastToolError,
            hasUserFacingReply: hasUserFacingAssistantReply,
            suppressToolErrors: Boolean(params.config?.messages?.suppressToolErrors),
            suppressToolErrorWarnings: params.suppressToolErrorWarnings,
            isCronTrigger: params.isCronTrigger,
            sessionKey: params.sessionKey,
            verboseLevel: params.verboseLevel,
        });
        // Always surface mutating tool failures so we do not silently confirm actions that did not happen.
        // Otherwise, keep the previous behavior and only surface non-recoverable failures when no reply exists.
        if (warningPolicy.showWarning) {
            const toolSummary = (0, tool_meta_js_1.formatToolAggregate)(params.lastToolError.toolName, params.lastToolError.meta ? [params.lastToolError.meta] : undefined, { markdown: useMarkdown });
            const errorSuffix = warningPolicy.includeDetails && params.lastToolError.error
                ? `: ${params.lastToolError.error}`
                : "";
            const warningText = `⚠️ ${toolSummary} failed${errorSuffix}`;
            const normalizedWarning = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(warningText);
            const duplicateWarning = normalizedWarning
                ? replyItems.some((item) => {
                    if (!item.text) {
                        return false;
                    }
                    const normalizedExisting = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(item.text);
                    return normalizedExisting.length > 0 && normalizedExisting === normalizedWarning;
                })
                : false;
            if (!duplicateWarning) {
                replyItems.push({
                    text: warningText,
                    isError: true,
                });
            }
        }
    }
    const hasAudioAsVoiceTag = replyItems.some((item) => item.audioAsVoice);
    return replyItems
        .map((item) => ({
        text: (0, string_coerce_js_1.normalizeOptionalString)(item.text),
        mediaUrls: item.media?.length ? item.media : undefined,
        mediaUrl: item.media?.[0],
        isError: item.isError,
        replyToId: item.replyToId,
        replyToTag: item.replyToTag,
        replyToCurrent: item.replyToCurrent,
        audioAsVoice: item.audioAsVoice || Boolean(hasAudioAsVoiceTag && item.media?.length),
    }))
        .filter((p) => {
        if (!(0, reply_payload_1.hasOutboundReplyContent)(p)) {
            return false;
        }
        if (p.text && (0, tokens_js_1.isSilentReplyPayloadText)(p.text, tokens_js_1.SILENT_REPLY_TOKEN)) {
            return false;
        }
        return true;
    });
}
