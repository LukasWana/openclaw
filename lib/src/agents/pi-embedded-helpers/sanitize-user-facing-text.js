"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BILLING_ERROR_USER_MESSAGE = void 0;
exports.formatBillingErrorMessage = formatBillingErrorMessage;
exports.formatRateLimitOrOverloadedErrorCopy = formatRateLimitOrOverloadedErrorCopy;
exports.formatTransportErrorCopy = formatTransportErrorCopy;
exports.formatDiskSpaceErrorCopy = formatDiskSpaceErrorCopy;
exports.isInvalidStreamingEventOrderError = isInvalidStreamingEventOrderError;
exports.getApiErrorPayloadFingerprint = getApiErrorPayloadFingerprint;
exports.isRawApiErrorPayload = isRawApiErrorPayload;
exports.isLikelyHttpErrorText = isLikelyHttpErrorText;
exports.sanitizeUserFacingText = sanitizeUserFacingText;
const assistant_error_format_js_1 = require("../../shared/assistant-error-format.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const exec_approval_result_js_1 = require("../exec-approval-result.js");
const internal_runtime_context_js_1 = require("../internal-runtime-context.js");
const stable_stringify_js_1 = require("../stable-stringify.js");
const failover_matches_js_1 = require("./failover-matches.js");
function formatBillingErrorMessage(provider, model) {
    const providerName = provider?.trim();
    const modelName = model?.trim();
    const providerLabel = providerName && modelName ? `${providerName} (${modelName})` : providerName || undefined;
    if (providerLabel) {
        return `⚠️ ${providerLabel} returned a billing error — your API key has run out of credits or has an insufficient balance. Check your ${providerName} billing dashboard and top up or switch to a different API key.`;
    }
    return "⚠️ API provider returned a billing error — your API key has run out of credits or has an insufficient balance. Check your provider's billing dashboard and top up or switch to a different API key.";
}
exports.BILLING_ERROR_USER_MESSAGE = formatBillingErrorMessage();
const RATE_LIMIT_ERROR_USER_MESSAGE = "⚠️ API rate limit reached. Please try again later.";
const OVERLOADED_ERROR_USER_MESSAGE = "The AI service is temporarily overloaded. Please try again in a moment.";
const FINAL_TAG_RE = /<\s*\/?\s*final\s*>/gi;
const ERROR_PREFIX_RE = /^(?:error|(?:[a-z][\w-]*\s+)?api\s*error|openai\s*error|anthropic\s*error|gateway\s*error|codex\s*error|request failed|failed|exception)(?:\s+\d{3})?[:\s-]+/i;
const CONTEXT_OVERFLOW_ERROR_HEAD_RE = /^(?:context overflow:|request_too_large\b|request size exceeds\b|request exceeds the maximum size\b|context length exceeded\b|maximum context length\b|prompt is too long\b|exceeds model context window\b)/i;
const HTTP_ERROR_HINTS = [
    "error",
    "bad request",
    "not found",
    "unauthorized",
    "forbidden",
    "internal server",
    "service unavailable",
    "gateway",
    "rate limit",
    "overloaded",
    "timeout",
    "timed out",
    "invalid",
    "too many requests",
    "permission",
];
const RATE_LIMIT_SPECIFIC_HINT_RE = /\bmin(ute)?s?\b|\bhours?\b|\bseconds?\b|\btry again in\b|\breset\b|\bplan\b|\bquota\b/i;
const NON_ERROR_PROVIDER_PAYLOAD_MAX_LENGTH = 16384;
const NON_ERROR_PROVIDER_PAYLOAD_PREFIX_RE = /^codex\s*error(?:\s+\d{3})?[:\s-]+/i;
function extractProviderRateLimitMessage(raw) {
    const withoutPrefix = raw.replace(ERROR_PREFIX_RE, "").trim();
    const info = (0, assistant_error_format_js_1.parseApiErrorInfo)(raw) ?? (0, assistant_error_format_js_1.parseApiErrorInfo)(withoutPrefix);
    const candidate = info?.message ?? ((0, assistant_error_format_js_1.extractLeadingHttpStatus)(withoutPrefix)?.rest || withoutPrefix);
    if (!candidate || !RATE_LIMIT_SPECIFIC_HINT_RE.test(candidate)) {
        return undefined;
    }
    if ((0, assistant_error_format_js_1.isCloudflareOrHtmlErrorPage)(withoutPrefix)) {
        return undefined;
    }
    const trimmed = candidate.trim();
    if (trimmed.length > 300 ||
        trimmed.startsWith("{") ||
        /^(?:<!doctype\s+html\b|<html\b)/i.test(trimmed)) {
        return undefined;
    }
    return `⚠️ ${trimmed}`;
}
function formatRateLimitOrOverloadedErrorCopy(raw) {
    if ((0, failover_matches_js_1.isRateLimitErrorMessage)(raw)) {
        return extractProviderRateLimitMessage(raw) ?? RATE_LIMIT_ERROR_USER_MESSAGE;
    }
    if ((0, failover_matches_js_1.isOverloadedErrorMessage)(raw)) {
        return OVERLOADED_ERROR_USER_MESSAGE;
    }
    return undefined;
}
function formatTransportErrorCopy(raw) {
    if (!raw) {
        return undefined;
    }
    if ((0, assistant_error_format_js_1.isCloudflareOrHtmlErrorPage)(raw)) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (/\beconnrefused\b/i.test(raw) ||
        lower.includes("connection refused") ||
        lower.includes("actively refused")) {
        return "LLM request failed: connection refused by the provider endpoint.";
    }
    if (/\beconnreset\b|\beconnaborted\b|\benetreset\b|\bepipe\b/i.test(raw) ||
        lower.includes("socket hang up") ||
        lower.includes("connection reset") ||
        lower.includes("connection aborted")) {
        return "LLM request failed: network connection was interrupted.";
    }
    if (/\benotfound\b|\beai_again\b/i.test(raw) ||
        lower.includes("getaddrinfo") ||
        lower.includes("no such host") ||
        lower.includes("dns")) {
        return "LLM request failed: DNS lookup for the provider endpoint failed.";
    }
    if (/\benetunreach\b|\behostunreach\b|\behostdown\b/i.test(raw) ||
        lower.includes("network is unreachable") ||
        lower.includes("host is unreachable")) {
        return "LLM request failed: the provider endpoint is unreachable from this host.";
    }
    if (lower.includes("fetch failed") ||
        lower.includes("connection error") ||
        lower.includes("network request failed")) {
        return "LLM request failed: network connection error.";
    }
    return undefined;
}
function formatDiskSpaceErrorCopy(raw) {
    if (!raw) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    if (/\benospc\b/i.test(raw) ||
        lower.includes("no space left on device") ||
        lower.includes("disk full")) {
        return ("OpenClaw could not write local session data because the disk is full. " +
            "Free some disk space and try again.");
    }
    return undefined;
}
function isReasoningConstraintErrorMessage(raw) {
    if (!raw) {
        return false;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    return (lower.includes("reasoning is mandatory") ||
        lower.includes("reasoning is required") ||
        lower.includes("requires reasoning") ||
        (lower.includes("reasoning") && lower.includes("cannot be disabled")));
}
function isInvalidStreamingEventOrderError(raw) {
    if (!raw) {
        return false;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    return (lower.includes("unexpected event order") &&
        lower.includes("message_start") &&
        lower.includes("message_stop"));
}
function hasRateLimitTpmHint(raw) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    return /\btpm\b/i.test(lower) || lower.includes("tokens per minute");
}
function looksLikeGenericContextOverflowError(raw) {
    if (!raw) {
        return false;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    const hasRequestSizeExceeds = lower.includes("request size exceeds");
    const hasContextWindow = lower.includes("context window") ||
        lower.includes("context length") ||
        lower.includes("maximum context length");
    return (lower.includes("request_too_large") ||
        (lower.includes("invalid_argument") && lower.includes("maximum number of tokens")) ||
        lower.includes("request exceeds the maximum size") ||
        lower.includes("context length exceeded") ||
        lower.includes("maximum context length") ||
        lower.includes("prompt is too long") ||
        lower.includes("prompt too long") ||
        lower.includes("exceeds model context window") ||
        lower.includes("model token limit") ||
        (lower.includes("input exceeds") && lower.includes("maximum number of tokens")) ||
        (hasRequestSizeExceeds && hasContextWindow) ||
        lower.includes("context overflow:") ||
        lower.includes("exceed context limit") ||
        lower.includes("exceeds the model's maximum context") ||
        (lower.includes("max_tokens") && lower.includes("exceed") && lower.includes("context")) ||
        (lower.includes("input length") && lower.includes("exceed") && lower.includes("context")) ||
        (lower.includes("413") && lower.includes("too large")) ||
        lower.includes("context_window_exceeded") ||
        raw.includes("上下文过长") ||
        raw.includes("上下文超出") ||
        raw.includes("上下文长度超") ||
        raw.includes("超出最大上下文") ||
        raw.includes("请压缩上下文"));
}
function shouldRewriteContextOverflowText(raw) {
    if (hasRateLimitTpmHint(raw) || isReasoningConstraintErrorMessage(raw)) {
        return false;
    }
    if (!looksLikeGenericContextOverflowError(raw)) {
        return false;
    }
    return (isRawApiErrorPayload(raw) ||
        isLikelyHttpErrorText(raw) ||
        ERROR_PREFIX_RE.test(raw) ||
        CONTEXT_OVERFLOW_ERROR_HEAD_RE.test(raw));
}
function getApiErrorPayloadFingerprint(raw) {
    if (!raw) {
        return null;
    }
    const payload = (0, assistant_error_format_js_1.parseApiErrorPayload)(raw);
    if (!payload) {
        return null;
    }
    return (0, stable_stringify_js_1.stableStringify)(payload);
}
function isRawApiErrorPayload(raw) {
    return getApiErrorPayloadFingerprint(raw) !== null;
}
function isLikelyProviderErrorType(type) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(type);
    if (!normalized) {
        return false;
    }
    return normalized.endsWith("_error");
}
function shouldRewriteRawPayloadWithoutErrorContext(raw) {
    if (raw.length > NON_ERROR_PROVIDER_PAYLOAD_MAX_LENGTH) {
        return false;
    }
    if (!NON_ERROR_PROVIDER_PAYLOAD_PREFIX_RE.test(raw)) {
        return false;
    }
    const info = (0, assistant_error_format_js_1.parseApiErrorInfo)(raw);
    if (!info) {
        return false;
    }
    if (isLikelyProviderErrorType(info.type)) {
        return true;
    }
    if (info.httpCode) {
        const parsedCode = Number(info.httpCode);
        if (Number.isFinite(parsedCode) && parsedCode >= 400) {
            return true;
        }
    }
    return false;
}
function coerceText(value) {
    if (typeof value === "string") {
        return value;
    }
    if (value == null) {
        return "";
    }
    if (typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint" ||
        typeof value === "symbol") {
        return String(value);
    }
    if (typeof value === "object") {
        try {
            return JSON.stringify(value) ?? "";
        }
        catch {
            return "";
        }
    }
    return "";
}
function stripFinalTagsFromText(text) {
    const normalized = coerceText(text);
    if (!normalized) {
        return normalized;
    }
    return normalized.replace(FINAL_TAG_RE, "");
}
function collapseConsecutiveDuplicateBlocks(text) {
    const trimmed = text.trim();
    if (!trimmed) {
        return text;
    }
    const blocks = trimmed.split(/\n{2,}/);
    if (blocks.length < 2) {
        return text;
    }
    const normalizeBlock = (value) => value.trim().replace(/\s+/g, " ");
    const result = [];
    let lastNormalized = null;
    for (const block of blocks) {
        const normalized = normalizeBlock(block);
        if (lastNormalized && normalized === lastNormalized) {
            continue;
        }
        result.push(block.trim());
        lastNormalized = normalized;
    }
    if (result.length === blocks.length) {
        return text;
    }
    return result.join("\n\n");
}
function isLikelyHttpErrorText(raw) {
    if ((0, assistant_error_format_js_1.isCloudflareOrHtmlErrorPage)(raw)) {
        return true;
    }
    const status = (0, assistant_error_format_js_1.extractLeadingHttpStatus)(raw);
    if (!status) {
        return false;
    }
    if (status.code < 400) {
        return false;
    }
    const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(status.rest);
    return HTTP_ERROR_HINTS.some((hint) => message.includes(hint));
}
function sanitizeUserFacingText(text, opts) {
    const raw = coerceText(text);
    if (!raw) {
        return raw;
    }
    const errorContext = opts?.errorContext ?? false;
    const stripped = (0, internal_runtime_context_js_1.stripInternalRuntimeContext)(stripFinalTagsFromText(raw));
    const trimmed = stripped.trim();
    if (!trimmed) {
        return "";
    }
    if (!errorContext && shouldRewriteRawPayloadWithoutErrorContext(trimmed)) {
        return (0, assistant_error_format_js_1.formatRawAssistantErrorForUi)(trimmed);
    }
    if (errorContext) {
        const execDeniedMessage = (0, exec_approval_result_js_1.formatExecDeniedUserMessage)(trimmed);
        if (execDeniedMessage) {
            return execDeniedMessage;
        }
        const diskSpaceCopy = formatDiskSpaceErrorCopy(trimmed);
        if (diskSpaceCopy) {
            return diskSpaceCopy;
        }
        if (/incorrect role information|roles must alternate/i.test(trimmed)) {
            return ("Message ordering conflict - please try again. " +
                "If this persists, use /new to start a fresh session.");
        }
        // Keep this sanitizer on generic overflow heuristics only so callers can
        // avoid importing the heavier provider-runtime-aware error classifier.
        if (shouldRewriteContextOverflowText(trimmed)) {
            return ("Context overflow: prompt too large for the model. " +
                "Try /reset (or /new) to start a fresh session, or use a larger-context model.");
        }
        if ((0, failover_matches_js_1.isBillingErrorMessage)(trimmed)) {
            return exports.BILLING_ERROR_USER_MESSAGE;
        }
        if (isInvalidStreamingEventOrderError(trimmed)) {
            return "LLM request failed: provider returned an invalid streaming response. Please try again.";
        }
        if (isRawApiErrorPayload(trimmed) || isLikelyHttpErrorText(trimmed)) {
            return (0, assistant_error_format_js_1.formatRawAssistantErrorForUi)(trimmed);
        }
        if (ERROR_PREFIX_RE.test(trimmed)) {
            const prefixedCopy = formatRateLimitOrOverloadedErrorCopy(trimmed);
            if (prefixedCopy) {
                return prefixedCopy;
            }
            const transportCopy = formatTransportErrorCopy(trimmed);
            if (transportCopy) {
                return transportCopy;
            }
            if ((0, failover_matches_js_1.isTimeoutErrorMessage)(trimmed)) {
                return "LLM request timed out.";
            }
            return (0, assistant_error_format_js_1.formatRawAssistantErrorForUi)(trimmed);
        }
    }
    const withoutLeadingEmptyLines = stripped.replace(/^(?:[ \t]*\r?\n)+/, "");
    return collapseConsecutiveDuplicateBlocks(withoutLeadingEmptyLines);
}
