"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MAX_RATE_LIMIT_PROFILE_ROTATIONS = exports.DEFAULT_MAX_OVERLOAD_PROFILE_ROTATIONS = exports.DEFAULT_OVERLOAD_FAILOVER_BACKOFF_MS = exports.RUNTIME_AUTH_REFRESH_MIN_DELAY_MS = exports.RUNTIME_AUTH_REFRESH_RETRY_MS = exports.RUNTIME_AUTH_REFRESH_MARGIN_MS = void 0;
exports.resolveOverloadFailoverBackoffMs = resolveOverloadFailoverBackoffMs;
exports.resolveOverloadProfileRotationLimit = resolveOverloadProfileRotationLimit;
exports.resolveRateLimitProfileRotationLimit = resolveRateLimitProfileRotationLimit;
exports.scrubAnthropicRefusalMagic = scrubAnthropicRefusalMagic;
exports.createCompactionDiagId = createCompactionDiagId;
exports.resolveMaxRunRetryIterations = resolveMaxRunRetryIterations;
exports.resolveActiveErrorContext = resolveActiveErrorContext;
exports.buildUsageAgentMetaFields = buildUsageAgentMetaFields;
exports.buildErrorAgentMeta = buildErrorAgentMeta;
exports.resolveFinalAssistantVisibleText = resolveFinalAssistantVisibleText;
exports.resolveFinalAssistantRawText = resolveFinalAssistantRawText;
const secure_random_js_1 = require("../../../infra/secure-random.js");
const chat_message_content_js_1 = require("../../../shared/chat-message-content.js");
const pi_embedded_utils_js_1 = require("../../pi-embedded-utils.js");
const usage_js_1 = require("../../usage.js");
const usage_accumulator_js_1 = require("../usage-accumulator.js");
exports.RUNTIME_AUTH_REFRESH_MARGIN_MS = 5 * 60 * 1000;
exports.RUNTIME_AUTH_REFRESH_RETRY_MS = 60 * 1000;
exports.RUNTIME_AUTH_REFRESH_MIN_DELAY_MS = 5 * 1000;
exports.DEFAULT_OVERLOAD_FAILOVER_BACKOFF_MS = 0;
exports.DEFAULT_MAX_OVERLOAD_PROFILE_ROTATIONS = 1;
exports.DEFAULT_MAX_RATE_LIMIT_PROFILE_ROTATIONS = 1;
function resolveOverloadFailoverBackoffMs(cfg) {
    return cfg?.auth?.cooldowns?.overloadedBackoffMs ?? exports.DEFAULT_OVERLOAD_FAILOVER_BACKOFF_MS;
}
function resolveOverloadProfileRotationLimit(cfg) {
    return cfg?.auth?.cooldowns?.overloadedProfileRotations ?? exports.DEFAULT_MAX_OVERLOAD_PROFILE_ROTATIONS;
}
function resolveRateLimitProfileRotationLimit(cfg) {
    return (cfg?.auth?.cooldowns?.rateLimitedProfileRotations ?? exports.DEFAULT_MAX_RATE_LIMIT_PROFILE_ROTATIONS);
}
const ANTHROPIC_MAGIC_STRING_TRIGGER_REFUSAL = "ANTHROPIC_MAGIC_STRING_TRIGGER_REFUSAL";
const ANTHROPIC_MAGIC_STRING_REPLACEMENT = "ANTHROPIC MAGIC STRING TRIGGER REFUSAL (redacted)";
// Avoid Anthropic's refusal test token poisoning session transcripts.
function scrubAnthropicRefusalMagic(prompt) {
    if (!prompt.includes(ANTHROPIC_MAGIC_STRING_TRIGGER_REFUSAL)) {
        return prompt;
    }
    return prompt.replaceAll(ANTHROPIC_MAGIC_STRING_TRIGGER_REFUSAL, ANTHROPIC_MAGIC_STRING_REPLACEMENT);
}
function createCompactionDiagId() {
    return `ovf-${Date.now().toString(36)}-${(0, secure_random_js_1.generateSecureToken)(4)}`;
}
const BASE_RUN_RETRY_ITERATIONS = 24;
const RUN_RETRY_ITERATIONS_PER_PROFILE = 8;
const MIN_RUN_RETRY_ITERATIONS = 32;
const MAX_RUN_RETRY_ITERATIONS = 160;
// Defensive guard for the outer run loop across all retry branches.
function resolveMaxRunRetryIterations(profileCandidateCount) {
    const scaled = BASE_RUN_RETRY_ITERATIONS +
        Math.max(1, profileCandidateCount) * RUN_RETRY_ITERATIONS_PER_PROFILE;
    return Math.min(MAX_RUN_RETRY_ITERATIONS, Math.max(MIN_RUN_RETRY_ITERATIONS, scaled));
}
function resolveActiveErrorContext(params) {
    const assistantProvider = params.assistant?.provider?.trim();
    const assistantModel = params.assistant?.model?.trim();
    return {
        provider: assistantProvider || params.provider,
        model: assistantModel || params.model,
    };
}
function buildUsageAgentMetaFields(params) {
    const usage = (0, usage_accumulator_js_1.toNormalizedUsage)(params.usageAccumulator);
    if (usage && params.lastTurnTotal && params.lastTurnTotal > 0) {
        usage.total = params.lastTurnTotal;
    }
    const lastCallUsage = (0, usage_js_1.normalizeUsage)(params.lastAssistantUsage) ?? (0, usage_accumulator_js_1.toLastCallUsage)(params.usageAccumulator);
    const promptTokens = (0, usage_js_1.derivePromptTokens)(params.lastRunPromptUsage);
    return {
        usage,
        lastCallUsage,
        promptTokens,
    };
}
/**
 * Build agentMeta for error return paths, preserving accumulated usage so that
 * session totalTokens reflects the actual context size rather than going stale.
 * Without this, error returns omit usage and the session keeps whatever
 * totalTokens was set by the previous successful run.
 */
function buildErrorAgentMeta(params) {
    const usageMeta = buildUsageAgentMetaFields({
        usageAccumulator: params.usageAccumulator,
        lastAssistantUsage: params.lastAssistant?.usage,
        lastRunPromptUsage: params.lastRunPromptUsage,
        lastTurnTotal: params.lastTurnTotal,
    });
    return {
        sessionId: params.sessionId,
        provider: params.provider,
        model: params.model,
        ...(usageMeta.usage ? { usage: usageMeta.usage } : {}),
        ...(usageMeta.lastCallUsage ? { lastCallUsage: usageMeta.lastCallUsage } : {}),
        ...(usageMeta.promptTokens ? { promptTokens: usageMeta.promptTokens } : {}),
    };
}
function resolveFinalAssistantVisibleText(lastAssistant) {
    if (!lastAssistant) {
        return undefined;
    }
    const visibleText = (0, pi_embedded_utils_js_1.extractAssistantVisibleText)(lastAssistant).trim();
    return visibleText || undefined;
}
function resolveFinalAssistantRawText(lastAssistant) {
    if (!lastAssistant) {
        return undefined;
    }
    const finalAnswerText = (0, chat_message_content_js_1.extractAssistantTextForPhase)(lastAssistant, { phase: "final_answer" });
    const rawText = (finalAnswerText ?? (0, chat_message_content_js_1.extractAssistantTextForPhase)(lastAssistant) ?? "").trim();
    return rawText || undefined;
}
