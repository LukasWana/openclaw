"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveActiveFallbackState = void 0;
exports.formatFallbackAttemptReason = formatFallbackAttemptReason;
exports.buildFallbackReasonSummary = buildFallbackReasonSummary;
exports.buildFallbackAttemptSummaries = buildFallbackAttemptSummaries;
exports.buildFallbackNotice = buildFallbackNotice;
exports.buildFallbackClearedNotice = buildFallbackClearedNotice;
exports.resolveFallbackTransition = resolveFallbackTransition;
const pi_embedded_helpers_js_1 = require("../agents/pi-embedded-helpers.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const model_runtime_js_1 = require("./model-runtime.js");
var fallback_notice_state_js_1 = require("../status/fallback-notice-state.js");
Object.defineProperty(exports, "resolveActiveFallbackState", { enumerable: true, get: function () { return fallback_notice_state_js_1.resolveActiveFallbackState; } });
const FALLBACK_REASON_PART_MAX = 80;
const TRANSIENT_FALLBACK_REASONS = new Set(["rate_limit", "overloaded", "timeout"]);
const TRANSIENT_ERROR_DETAIL_HINT_RE = /\b(?:429|5\d\d|too many requests|usage limit|quota|try again in|retry[- ]after|seconds?|minutes?|hours?|temporarily unavailable|overloaded|service unavailable|throttl)\b/i;
function truncateFallbackReasonPart(value, max = FALLBACK_REASON_PART_MAX) {
    const text = value.replace(/\s+/g, " ").trim();
    if (text.length <= max) {
        return text;
    }
    return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}
function formatFallbackAttemptErrorPreview(attempt) {
    const rawError = attempt.error?.trim();
    if (!rawError) {
        return undefined;
    }
    if (!attempt.reason || !TRANSIENT_FALLBACK_REASONS.has(attempt.reason)) {
        return undefined;
    }
    if (!TRANSIENT_ERROR_DETAIL_HINT_RE.test(rawError)) {
        return undefined;
    }
    const formatted = (0, pi_embedded_helpers_js_1.formatRawAssistantErrorForUi)(rawError)
        .replace(/^⚠️\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!formatted || /unknown error/i.test(formatted)) {
        return undefined;
    }
    return formatted;
}
function formatFallbackAttemptReason(attempt) {
    const errorPreview = formatFallbackAttemptErrorPreview(attempt);
    if (errorPreview) {
        return errorPreview;
    }
    const reason = attempt.reason?.trim();
    if (reason) {
        return reason.replace(/_/g, " ");
    }
    const code = attempt.code?.trim();
    if (code) {
        return code;
    }
    if (typeof attempt.status === "number") {
        return `HTTP ${attempt.status}`;
    }
    return truncateFallbackReasonPart(attempt.error || "error");
}
function formatFallbackAttemptSummary(attempt) {
    return `${(0, model_runtime_js_1.formatProviderModelRef)(attempt.provider, attempt.model)} ${formatFallbackAttemptReason(attempt)}`;
}
function buildFallbackReasonSummary(attempts) {
    const firstAttempt = attempts[0];
    const firstReason = firstAttempt
        ? formatFallbackAttemptReason(firstAttempt)
        : "selected model unavailable";
    const moreAttempts = attempts.length > 1 ? ` (+${attempts.length - 1} more attempts)` : "";
    return `${truncateFallbackReasonPart(firstReason)}${moreAttempts}`;
}
function buildFallbackAttemptSummaries(attempts) {
    return attempts.map((attempt) => truncateFallbackReasonPart(formatFallbackAttemptSummary(attempt)));
}
function buildFallbackNotice(params) {
    const selected = (0, model_runtime_js_1.formatProviderModelRef)(params.selectedProvider, params.selectedModel);
    const active = (0, model_runtime_js_1.formatProviderModelRef)(params.activeProvider, params.activeModel);
    if (selected === active) {
        return null;
    }
    const reasonSummary = buildFallbackReasonSummary(params.attempts);
    return `↪️ Model Fallback: ${active} (selected ${selected}; ${reasonSummary})`;
}
function buildFallbackClearedNotice(params) {
    const selected = (0, model_runtime_js_1.formatProviderModelRef)(params.selectedProvider, params.selectedModel);
    const previous = (0, string_coerce_js_1.normalizeOptionalString)(params.previousActiveModel);
    if (previous && previous !== selected) {
        return `↪️ Model Fallback cleared: ${selected} (was ${previous})`;
    }
    return `↪️ Model Fallback cleared: ${selected}`;
}
function resolveFallbackTransition(params) {
    const selectedModelRef = (0, model_runtime_js_1.formatProviderModelRef)(params.selectedProvider, params.selectedModel);
    const activeModelRef = (0, model_runtime_js_1.formatProviderModelRef)(params.activeProvider, params.activeModel);
    const previousState = {
        selectedModel: (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeSelectedModel),
        activeModel: (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeActiveModel),
        reason: (0, string_coerce_js_1.normalizeOptionalString)(params.state?.fallbackNoticeReason),
    };
    const fallbackActive = selectedModelRef !== activeModelRef;
    const fallbackTransitioned = fallbackActive &&
        (previousState.selectedModel !== selectedModelRef ||
            previousState.activeModel !== activeModelRef);
    const fallbackCleared = !fallbackActive && Boolean(previousState.selectedModel || previousState.activeModel);
    const reasonSummary = buildFallbackReasonSummary(params.attempts);
    const attemptSummaries = buildFallbackAttemptSummaries(params.attempts);
    const nextState = fallbackActive
        ? {
            selectedModel: selectedModelRef,
            activeModel: activeModelRef,
            reason: reasonSummary,
        }
        : {
            selectedModel: undefined,
            activeModel: undefined,
            reason: undefined,
        };
    const stateChanged = previousState.selectedModel !== nextState.selectedModel ||
        previousState.activeModel !== nextState.activeModel ||
        previousState.reason !== nextState.reason;
    return {
        selectedModelRef,
        activeModelRef,
        fallbackActive,
        fallbackTransitioned,
        fallbackCleared,
        reasonSummary,
        attemptSummaries,
        previousState,
        nextState,
        stateChanged,
    };
}
