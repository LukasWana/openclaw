"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldAllowProviderOwnedThinkingReplay = shouldAllowProviderOwnedThinkingReplay;
exports.resolveTranscriptPolicy = resolveTranscriptPolicy;
const provider_hook_runtime_js_1 = require("../plugins/provider-hook-runtime.js");
const provider_replay_helpers_js_1 = require("../plugins/provider-replay-helpers.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const model_selection_js_1 = require("./model-selection.js");
const google_js_1 = require("./pi-embedded-helpers/google.js");
function shouldAllowProviderOwnedThinkingReplay(params) {
    return (isAnthropicApi(params.modelApi) &&
        params.policy.validateAnthropicTurns &&
        params.policy.preserveSignatures &&
        !params.policy.dropThinkingBlocks);
}
const DEFAULT_TRANSCRIPT_POLICY = {
    sanitizeMode: "images-only",
    sanitizeToolCallIds: false,
    toolCallIdMode: undefined,
    preserveNativeAnthropicToolUseIds: false,
    repairToolUseResultPairing: true,
    preserveSignatures: false,
    sanitizeThoughtSignatures: undefined,
    sanitizeThinkingSignatures: false,
    dropThinkingBlocks: false,
    applyGoogleTurnOrdering: false,
    validateGeminiTurns: false,
    validateAnthropicTurns: false,
    allowSyntheticToolResults: false,
};
function isAnthropicApi(modelApi) {
    return modelApi === "anthropic-messages" || modelApi === "bedrock-converse-stream";
}
/**
 * Provides a narrow replay-policy fallback for providers that do not have an
 * owning runtime plugin.
 *
 * This exists to preserve generic custom-provider behavior. Bundled providers
 * should express replay ownership through `buildReplayPolicy` instead.
 */
function buildUnownedProviderTransportReplayFallback(params) {
    const isGoogle = (0, google_js_1.isGoogleModelApi)(params.modelApi);
    const isAnthropic = isAnthropicApi(params.modelApi);
    const isStrictOpenAiCompatible = params.modelApi === "openai-completions";
    const requiresOpenAiCompatibleToolIdSanitization = params.modelApi === "openai-completions" ||
        params.modelApi === "openai-responses" ||
        params.modelApi === "openai-codex-responses" ||
        params.modelApi === "azure-openai-responses";
    if (!isGoogle &&
        !isAnthropic &&
        !isStrictOpenAiCompatible &&
        !requiresOpenAiCompatibleToolIdSanitization) {
        return undefined;
    }
    const modelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.modelId);
    return {
        ...(isGoogle || isAnthropic ? { sanitizeMode: "full" } : {}),
        ...(isGoogle || isAnthropic || requiresOpenAiCompatibleToolIdSanitization
            ? {
                sanitizeToolCallIds: true,
                toolCallIdMode: "strict",
            }
            : {}),
        ...(isAnthropic ? { preserveSignatures: true } : {}),
        ...(isGoogle
            ? {
                sanitizeThoughtSignatures: {
                    allowBase64Only: true,
                    includeCamelCase: true,
                },
            }
            : {}),
        ...(isAnthropic && modelId.includes("claude")
            ? { dropThinkingBlocks: !(0, provider_replay_helpers_js_1.shouldPreserveThinkingBlocks)(modelId) }
            : {}),
        ...(isGoogle || isStrictOpenAiCompatible ? { applyAssistantFirstOrderingFix: true } : {}),
        ...(isGoogle || isStrictOpenAiCompatible ? { validateGeminiTurns: true } : {}),
        ...(isAnthropic || isStrictOpenAiCompatible ? { validateAnthropicTurns: true } : {}),
        ...(isGoogle || isAnthropic ? { allowSyntheticToolResults: true } : {}),
    };
}
function mergeTranscriptPolicy(policy, basePolicy = DEFAULT_TRANSCRIPT_POLICY) {
    if (!policy) {
        return basePolicy;
    }
    return {
        ...basePolicy,
        ...(policy.sanitizeMode != null ? { sanitizeMode: policy.sanitizeMode } : {}),
        ...(typeof policy.sanitizeToolCallIds === "boolean"
            ? { sanitizeToolCallIds: policy.sanitizeToolCallIds }
            : {}),
        ...(policy.toolCallIdMode ? { toolCallIdMode: policy.toolCallIdMode } : {}),
        ...(typeof policy.preserveNativeAnthropicToolUseIds === "boolean"
            ? { preserveNativeAnthropicToolUseIds: policy.preserveNativeAnthropicToolUseIds }
            : {}),
        ...(typeof policy.repairToolUseResultPairing === "boolean"
            ? { repairToolUseResultPairing: policy.repairToolUseResultPairing }
            : {}),
        ...(typeof policy.preserveSignatures === "boolean"
            ? { preserveSignatures: policy.preserveSignatures }
            : {}),
        ...(policy.sanitizeThoughtSignatures
            ? { sanitizeThoughtSignatures: policy.sanitizeThoughtSignatures }
            : {}),
        ...(typeof policy.dropThinkingBlocks === "boolean"
            ? { dropThinkingBlocks: policy.dropThinkingBlocks }
            : {}),
        ...(typeof policy.applyAssistantFirstOrderingFix === "boolean"
            ? { applyGoogleTurnOrdering: policy.applyAssistantFirstOrderingFix }
            : {}),
        ...(typeof policy.validateGeminiTurns === "boolean"
            ? { validateGeminiTurns: policy.validateGeminiTurns }
            : {}),
        ...(typeof policy.validateAnthropicTurns === "boolean"
            ? { validateAnthropicTurns: policy.validateAnthropicTurns }
            : {}),
        ...(typeof policy.allowSyntheticToolResults === "boolean"
            ? { allowSyntheticToolResults: policy.allowSyntheticToolResults }
            : {}),
    };
}
function resolveTranscriptPolicy(params) {
    const provider = (0, model_selection_js_1.normalizeProviderId)(params.provider ?? "");
    const runtimePlugin = provider
        ? (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)({
            provider,
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        })
        : undefined;
    const context = {
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        provider,
        modelId: params.modelId ?? "",
        modelApi: params.modelApi,
        model: params.model,
    };
    // Once a provider adopts the replay-policy hook, replay policy should come
    // from the plugin, not from transport-family defaults in core.
    const buildReplayPolicy = runtimePlugin?.buildReplayPolicy;
    if (buildReplayPolicy) {
        const pluginPolicy = buildReplayPolicy(context);
        return mergeTranscriptPolicy(pluginPolicy ?? undefined);
    }
    return mergeTranscriptPolicy(buildUnownedProviderTransportReplayFallback({
        modelApi: params.modelApi,
        modelId: params.modelId,
    }));
}
