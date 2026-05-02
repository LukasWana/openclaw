"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOpenAICompatibleReplayPolicy = buildOpenAICompatibleReplayPolicy;
exports.buildStrictAnthropicReplayPolicy = buildStrictAnthropicReplayPolicy;
exports.shouldPreserveThinkingBlocks = shouldPreserveThinkingBlocks;
exports.buildAnthropicReplayPolicyForModel = buildAnthropicReplayPolicyForModel;
exports.buildNativeAnthropicReplayPolicyForModel = buildNativeAnthropicReplayPolicyForModel;
exports.buildHybridAnthropicOrOpenAIReplayPolicy = buildHybridAnthropicOrOpenAIReplayPolicy;
exports.buildGoogleGeminiReplayPolicy = buildGoogleGeminiReplayPolicy;
exports.buildPassthroughGeminiSanitizingReplayPolicy = buildPassthroughGeminiSanitizingReplayPolicy;
exports.sanitizeGoogleGeminiReplayHistory = sanitizeGoogleGeminiReplayHistory;
exports.resolveTaggedReasoningOutputMode = resolveTaggedReasoningOutputMode;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function buildOpenAICompatibleReplayPolicy(modelApi) {
    if (modelApi !== "openai-completions" &&
        modelApi !== "openai-responses" &&
        modelApi !== "openai-codex-responses" &&
        modelApi !== "azure-openai-responses") {
        return undefined;
    }
    return {
        sanitizeToolCallIds: true,
        toolCallIdMode: "strict",
        ...(modelApi === "openai-completions"
            ? {
                applyAssistantFirstOrderingFix: true,
                validateGeminiTurns: true,
                validateAnthropicTurns: true,
            }
            : {
                applyAssistantFirstOrderingFix: false,
                validateGeminiTurns: false,
                validateAnthropicTurns: false,
            }),
    };
}
function buildStrictAnthropicReplayPolicy(options = {}) {
    const sanitizeToolCallIds = options.sanitizeToolCallIds ?? true;
    return {
        sanitizeMode: "full",
        ...(sanitizeToolCallIds
            ? {
                sanitizeToolCallIds: true,
                toolCallIdMode: "strict",
                ...(options.preserveNativeAnthropicToolUseIds
                    ? { preserveNativeAnthropicToolUseIds: true }
                    : {}),
            }
            : {}),
        preserveSignatures: true,
        repairToolUseResultPairing: true,
        validateAnthropicTurns: true,
        allowSyntheticToolResults: true,
        ...(options.dropThinkingBlocks ? { dropThinkingBlocks: true } : {}),
    };
}
/**
 * Returns true for Claude models that preserve thinking blocks in context
 * natively (Opus 4.5+, Sonnet 4.5+, Haiku 4.5+). For these models, dropping
 * thinking blocks from prior turns breaks prompt cache prefix matching.
 *
 * See: https://platform.claude.com/docs/en/build-with-claude/extended-thinking#differences-in-thinking-across-model-versions
 */
function shouldPreserveThinkingBlocks(modelId) {
    const id = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    if (!id.includes("claude")) {
        return false;
    }
    // Models that preserve thinking blocks natively (Claude 4.5+):
    // - claude-opus-4-x (opus-4-5, opus-4-6, ...)
    // - claude-sonnet-4-x (sonnet-4-5, sonnet-4-6, ...)
    //   Note: "sonnet-4" is safe — legacy "claude-3-5-sonnet" does not contain "sonnet-4"
    // - claude-haiku-4-x (haiku-4-5, ...)
    // Models that require dropping thinking blocks:
    // - claude-3-7-sonnet, claude-3-5-sonnet, and earlier
    if (id.includes("opus-4") || id.includes("sonnet-4") || id.includes("haiku-4")) {
        return true;
    }
    // Future-proofing: claude-5-x, claude-6-x etc. should also preserve
    if (/claude-[5-9]/.test(id) || /claude-\d{2,}/.test(id)) {
        return true;
    }
    return false;
}
function buildAnthropicReplayPolicyForModel(modelId) {
    const isClaude = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId).includes("claude");
    return buildStrictAnthropicReplayPolicy({
        dropThinkingBlocks: isClaude && !shouldPreserveThinkingBlocks(modelId),
    });
}
function buildNativeAnthropicReplayPolicyForModel(modelId) {
    const isClaude = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId).includes("claude");
    return buildStrictAnthropicReplayPolicy({
        dropThinkingBlocks: isClaude && !shouldPreserveThinkingBlocks(modelId),
        sanitizeToolCallIds: true,
        preserveNativeAnthropicToolUseIds: true,
    });
}
function buildHybridAnthropicOrOpenAIReplayPolicy(ctx, options = {}) {
    if (ctx.modelApi === "anthropic-messages" || ctx.modelApi === "bedrock-converse-stream") {
        const isClaude = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.modelId).includes("claude");
        return buildStrictAnthropicReplayPolicy({
            dropThinkingBlocks: options.anthropicModelDropThinkingBlocks &&
                isClaude &&
                !shouldPreserveThinkingBlocks(ctx.modelId),
        });
    }
    return buildOpenAICompatibleReplayPolicy(ctx.modelApi);
}
const GOOGLE_TURN_ORDERING_CUSTOM_TYPE = "google-turn-ordering-bootstrap";
const GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT = "(session bootstrap)";
function sanitizeGoogleAssistantFirstOrdering(messages) {
    const first = messages[0];
    const role = first?.role;
    const content = first?.content;
    if (role === "user" &&
        typeof content === "string" &&
        content.trim() === GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT) {
        return messages;
    }
    if (role !== "assistant") {
        return messages;
    }
    const bootstrap = {
        role: "user",
        content: GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT,
        timestamp: Date.now(),
    };
    return [bootstrap, ...messages];
}
function hasGoogleTurnOrderingMarker(sessionState) {
    return sessionState
        .getCustomEntries()
        .some((entry) => entry.customType === GOOGLE_TURN_ORDERING_CUSTOM_TYPE);
}
function markGoogleTurnOrderingMarker(sessionState) {
    sessionState.appendCustomEntry(GOOGLE_TURN_ORDERING_CUSTOM_TYPE, {
        timestamp: Date.now(),
    });
}
function buildGoogleGeminiReplayPolicy() {
    return {
        sanitizeMode: "full",
        sanitizeToolCallIds: true,
        toolCallIdMode: "strict",
        sanitizeThoughtSignatures: {
            allowBase64Only: true,
            includeCamelCase: true,
        },
        repairToolUseResultPairing: true,
        applyAssistantFirstOrderingFix: true,
        validateGeminiTurns: true,
        validateAnthropicTurns: false,
        allowSyntheticToolResults: true,
    };
}
function buildPassthroughGeminiSanitizingReplayPolicy(modelId) {
    const normalizedModelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    return {
        applyAssistantFirstOrderingFix: false,
        validateGeminiTurns: false,
        validateAnthropicTurns: false,
        ...(normalizedModelId.includes("gemini")
            ? {
                sanitizeThoughtSignatures: {
                    allowBase64Only: true,
                    includeCamelCase: true,
                },
            }
            : {}),
    };
}
function sanitizeGoogleGeminiReplayHistory(ctx) {
    const messages = sanitizeGoogleAssistantFirstOrdering(ctx.messages);
    if (messages !== ctx.messages &&
        ctx.sessionState &&
        !hasGoogleTurnOrderingMarker(ctx.sessionState)) {
        markGoogleTurnOrderingMarker(ctx.sessionState);
    }
    return messages;
}
function resolveTaggedReasoningOutputMode() {
    return "tagged";
}
