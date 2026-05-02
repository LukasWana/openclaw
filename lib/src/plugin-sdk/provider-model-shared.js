"use strict";
// Shared model/catalog helpers for provider plugins.
//
// Keep provider-owned exports out of this subpath so plugin loaders can import it
// without recursing through provider-specific facades.
Object.defineProperty(exports, "__esModule", { value: true });
exports.PASSTHROUGH_GEMINI_REPLAY_HOOKS = exports.NATIVE_ANTHROPIC_REPLAY_HOOKS = exports.ANTHROPIC_BY_MODEL_REPLAY_HOOKS = exports.OPENAI_COMPATIBLE_REPLAY_HOOKS = exports.normalizeNativeXaiModelId = exports.normalizeGooglePreviewModelId = exports.normalizeAntigravityPreviewModelId = exports.matchesExactOrPrefix = exports.cloneFirstTemplateModel = exports.resolveMoonshotThinkingType = exports.createMoonshotThinkingWrapper = exports.buildStrictAnthropicReplayPolicy = exports.sanitizeGoogleGeminiReplayHistory = exports.resolveTaggedReasoningOutputMode = exports.buildPassthroughGeminiSanitizingReplayPolicy = exports.buildOpenAICompatibleReplayPolicy = exports.buildNativeAnthropicReplayPolicyForModel = exports.buildHybridAnthropicOrOpenAIReplayPolicy = exports.buildGoogleGeminiReplayPolicy = exports.buildAnthropicReplayPolicyForModel = exports.normalizeProviderId = exports.resolveToolCallArgumentsEncoding = exports.resolveUnsupportedToolSchemaKeywords = exports.normalizeModelCompat = exports.hasNativeWebSearchTool = exports.hasToolSchemaProfile = exports.applyModelCompatPatch = exports.resolveProviderEndpoint = exports.DEFAULT_CONTEXT_TOKENS = void 0;
exports.getModelProviderHint = getModelProviderHint;
exports.isProxyReasoningUnsupportedModelHint = isProxyReasoningUnsupportedModelHint;
exports.buildProviderReplayFamilyHooks = buildProviderReplayFamilyHooks;
const provider_replay_helpers_js_1 = require("../plugins/provider-replay-helpers.js");
Object.defineProperty(exports, "buildAnthropicReplayPolicyForModel", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildAnthropicReplayPolicyForModel; } });
Object.defineProperty(exports, "buildGoogleGeminiReplayPolicy", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildGoogleGeminiReplayPolicy; } });
Object.defineProperty(exports, "buildHybridAnthropicOrOpenAIReplayPolicy", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildHybridAnthropicOrOpenAIReplayPolicy; } });
Object.defineProperty(exports, "buildNativeAnthropicReplayPolicyForModel", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildNativeAnthropicReplayPolicyForModel; } });
Object.defineProperty(exports, "buildOpenAICompatibleReplayPolicy", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildOpenAICompatibleReplayPolicy; } });
Object.defineProperty(exports, "buildPassthroughGeminiSanitizingReplayPolicy", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildPassthroughGeminiSanitizingReplayPolicy; } });
Object.defineProperty(exports, "buildStrictAnthropicReplayPolicy", { enumerable: true, get: function () { return provider_replay_helpers_js_1.buildStrictAnthropicReplayPolicy; } });
Object.defineProperty(exports, "resolveTaggedReasoningOutputMode", { enumerable: true, get: function () { return provider_replay_helpers_js_1.resolveTaggedReasoningOutputMode; } });
Object.defineProperty(exports, "sanitizeGoogleGeminiReplayHistory", { enumerable: true, get: function () { return provider_replay_helpers_js_1.sanitizeGoogleGeminiReplayHistory; } });
const provider_model_id_normalize_js_1 = require("./provider-model-id-normalize.js");
Object.defineProperty(exports, "normalizeAntigravityPreviewModelId", { enumerable: true, get: function () { return provider_model_id_normalize_js_1.normalizeAntigravityPreviewModelId; } });
Object.defineProperty(exports, "normalizeGooglePreviewModelId", { enumerable: true, get: function () { return provider_model_id_normalize_js_1.normalizeGooglePreviewModelId; } });
Object.defineProperty(exports, "normalizeNativeXaiModelId", { enumerable: true, get: function () { return provider_model_id_normalize_js_1.normalizeNativeXaiModelId; } });
var defaults_js_1 = require("../agents/defaults.js");
Object.defineProperty(exports, "DEFAULT_CONTEXT_TOKENS", { enumerable: true, get: function () { return defaults_js_1.DEFAULT_CONTEXT_TOKENS; } });
var provider_attribution_js_1 = require("../agents/provider-attribution.js");
Object.defineProperty(exports, "resolveProviderEndpoint", { enumerable: true, get: function () { return provider_attribution_js_1.resolveProviderEndpoint; } });
var provider_model_compat_js_1 = require("../plugins/provider-model-compat.js");
Object.defineProperty(exports, "applyModelCompatPatch", { enumerable: true, get: function () { return provider_model_compat_js_1.applyModelCompatPatch; } });
Object.defineProperty(exports, "hasToolSchemaProfile", { enumerable: true, get: function () { return provider_model_compat_js_1.hasToolSchemaProfile; } });
Object.defineProperty(exports, "hasNativeWebSearchTool", { enumerable: true, get: function () { return provider_model_compat_js_1.hasNativeWebSearchTool; } });
Object.defineProperty(exports, "normalizeModelCompat", { enumerable: true, get: function () { return provider_model_compat_js_1.normalizeModelCompat; } });
Object.defineProperty(exports, "resolveUnsupportedToolSchemaKeywords", { enumerable: true, get: function () { return provider_model_compat_js_1.resolveUnsupportedToolSchemaKeywords; } });
Object.defineProperty(exports, "resolveToolCallArgumentsEncoding", { enumerable: true, get: function () { return provider_model_compat_js_1.resolveToolCallArgumentsEncoding; } });
var provider_id_js_1 = require("../agents/provider-id.js");
Object.defineProperty(exports, "normalizeProviderId", { enumerable: true, get: function () { return provider_id_js_1.normalizeProviderId; } });
var moonshot_thinking_stream_wrappers_js_1 = require("../agents/pi-embedded-runner/moonshot-thinking-stream-wrappers.js");
Object.defineProperty(exports, "createMoonshotThinkingWrapper", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.createMoonshotThinkingWrapper; } });
Object.defineProperty(exports, "resolveMoonshotThinkingType", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.resolveMoonshotThinkingType; } });
var provider_model_helpers_js_1 = require("../plugins/provider-model-helpers.js");
Object.defineProperty(exports, "cloneFirstTemplateModel", { enumerable: true, get: function () { return provider_model_helpers_js_1.cloneFirstTemplateModel; } });
Object.defineProperty(exports, "matchesExactOrPrefix", { enumerable: true, get: function () { return provider_model_helpers_js_1.matchesExactOrPrefix; } });
const string_coerce_js_1 = require("../shared/string-coerce.js");
function getModelProviderHint(modelId) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(modelId);
    if (!trimmed) {
        return null;
    }
    const slashIndex = trimmed.indexOf("/");
    if (slashIndex <= 0) {
        return null;
    }
    return trimmed.slice(0, slashIndex) || null;
}
function isProxyReasoningUnsupportedModelHint(modelId) {
    return getModelProviderHint(modelId) === "x-ai";
}
function buildProviderReplayFamilyHooks(options) {
    switch (options.family) {
        case "openai-compatible":
            return {
                buildReplayPolicy: (ctx) => (0, provider_replay_helpers_js_1.buildOpenAICompatibleReplayPolicy)(ctx.modelApi),
            };
        case "anthropic-by-model":
            return {
                buildReplayPolicy: ({ modelId }) => (0, provider_replay_helpers_js_1.buildAnthropicReplayPolicyForModel)(modelId),
            };
        case "native-anthropic-by-model":
            return {
                buildReplayPolicy: ({ modelId }) => (0, provider_replay_helpers_js_1.buildNativeAnthropicReplayPolicyForModel)(modelId),
            };
        case "google-gemini":
            return {
                buildReplayPolicy: () => (0, provider_replay_helpers_js_1.buildGoogleGeminiReplayPolicy)(),
                sanitizeReplayHistory: (ctx) => (0, provider_replay_helpers_js_1.sanitizeGoogleGeminiReplayHistory)(ctx),
                resolveReasoningOutputMode: (_ctx) => (0, provider_replay_helpers_js_1.resolveTaggedReasoningOutputMode)(),
            };
        case "passthrough-gemini":
            return {
                buildReplayPolicy: ({ modelId }) => (0, provider_replay_helpers_js_1.buildPassthroughGeminiSanitizingReplayPolicy)(modelId),
            };
        case "hybrid-anthropic-openai":
            return {
                buildReplayPolicy: (ctx) => (0, provider_replay_helpers_js_1.buildHybridAnthropicOrOpenAIReplayPolicy)(ctx, {
                    anthropicModelDropThinkingBlocks: options.anthropicModelDropThinkingBlocks,
                }),
            };
    }
    throw new Error("Unsupported provider replay family");
}
exports.OPENAI_COMPATIBLE_REPLAY_HOOKS = buildProviderReplayFamilyHooks({
    family: "openai-compatible",
});
exports.ANTHROPIC_BY_MODEL_REPLAY_HOOKS = buildProviderReplayFamilyHooks({
    family: "anthropic-by-model",
});
exports.NATIVE_ANTHROPIC_REPLAY_HOOKS = buildProviderReplayFamilyHooks({
    family: "native-anthropic-by-model",
});
exports.PASSTHROUGH_GEMINI_REPLAY_HOOKS = buildProviderReplayFamilyHooks({
    family: "passthrough-gemini",
});
