"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenAICompletionsCompatDefaults = resolveOpenAICompletionsCompatDefaults;
exports.resolveOpenAICompletionsCompatDefaultsFromCapabilities = resolveOpenAICompletionsCompatDefaultsFromCapabilities;
exports.detectOpenAICompletionsCompat = detectOpenAICompletionsCompat;
const provider_attribution_js_1 = require("./provider-attribution.js");
function isDefaultRouteProvider(provider, ...ids) {
    return provider !== undefined && ids.includes(provider);
}
function resolveOpenAICompletionsCompatDefaults(input) {
    const { provider, endpointClass, knownProviderFamily, supportsNativeStreamingUsageCompat = false, usesExplicitProxyLikeEndpoint = false, } = input;
    const isDefaultRoute = endpointClass === "default";
    const usesConfiguredNonOpenAIEndpoint = endpointClass !== "default" && endpointClass !== "openai-public";
    const isMoonshotLike = knownProviderFamily === "moonshot" ||
        knownProviderFamily === "modelstudio" ||
        endpointClass === "moonshot-native" ||
        endpointClass === "modelstudio-native";
    const isZai = endpointClass === "zai-native" ||
        (isDefaultRoute && isDefaultRouteProvider(input.provider, "zai"));
    const isNonStandard = endpointClass === "cerebras-native" ||
        endpointClass === "chutes-native" ||
        endpointClass === "deepseek-native" ||
        endpointClass === "mistral-public" ||
        endpointClass === "opencode-native" ||
        endpointClass === "xai-native" ||
        isZai ||
        (isDefaultRoute &&
            isDefaultRouteProvider(input.provider, "cerebras", "chutes", "deepseek", "opencode", "xai"));
    const isOpenRouterLike = input.provider === "openrouter" || endpointClass === "openrouter";
    const usesMaxTokens = endpointClass === "chutes-native" ||
        endpointClass === "mistral-public" ||
        knownProviderFamily === "mistral" ||
        (isDefaultRoute && isDefaultRouteProvider(provider, "chutes"));
    const isOllamaCompatProvider = provider === "ollama";
    return {
        supportsStore: !isNonStandard && knownProviderFamily !== "mistral" && !usesExplicitProxyLikeEndpoint,
        supportsDeveloperRole: !isNonStandard && !isMoonshotLike && !usesConfiguredNonOpenAIEndpoint,
        supportsReasoningEffort: !isZai &&
            knownProviderFamily !== "mistral" &&
            endpointClass !== "xai-native" &&
            !usesExplicitProxyLikeEndpoint,
        supportsUsageInStreaming: isOllamaCompatProvider ||
            (!isNonStandard && (!usesConfiguredNonOpenAIEndpoint || supportsNativeStreamingUsageCompat)),
        maxTokensField: usesMaxTokens ? "max_tokens" : "max_completion_tokens",
        thinkingFormat: isZai ? "zai" : isOpenRouterLike ? "openrouter" : "openai",
        supportsStrictMode: !isZai && !usesConfiguredNonOpenAIEndpoint,
    };
}
function resolveOpenAICompletionsCompatDefaultsFromCapabilities(input) {
    return resolveOpenAICompletionsCompatDefaults(input);
}
function detectOpenAICompletionsCompat(model) {
    const capabilities = (0, provider_attribution_js_1.resolveProviderRequestCapabilities)({
        provider: model.provider,
        api: "openai-completions",
        baseUrl: model.baseUrl,
        capability: "llm",
        transport: "stream",
        modelId: model.id,
        compat: model.compat && typeof model.compat === "object"
            ? model.compat
            : undefined,
    });
    return {
        capabilities,
        defaults: resolveOpenAICompletionsCompatDefaultsFromCapabilities({
            provider: model.provider,
            ...capabilities,
        }),
    };
}
