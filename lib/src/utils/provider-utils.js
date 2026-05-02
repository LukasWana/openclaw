"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveReasoningOutputMode = resolveReasoningOutputMode;
exports.isReasoningTagProvider = isReasoningTagProvider;
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const BUILTIN_REASONING_OUTPUT_MODES = {
    "google-generative-ai": "tagged",
};
/**
 * Utility functions for provider-specific logic and capabilities.
 */
function resolveReasoningOutputMode(params) {
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(params.provider);
    if (!provider) {
        return "native";
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider) ?? "";
    const pluginMode = (0, provider_runtime_js_1.resolveProviderReasoningOutputModeWithPlugin)({
        provider,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: {
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            provider,
            modelId: params.modelId,
            modelApi: params.modelApi,
            model: params.model,
        },
    });
    if (pluginMode) {
        return pluginMode;
    }
    const builtInMode = BUILTIN_REASONING_OUTPUT_MODES[normalized];
    if (builtInMode) {
        return builtInMode;
    }
    // Keep a tiny built-in fallback for non-plugin Google surfaces.
    return "native";
}
/**
 * Returns true if the provider requires reasoning to be wrapped in tags
 * (e.g. <think> and <final>) in the text stream, rather than using native
 * API fields for reasoning/thinking.
 */
function isReasoningTagProvider(provider, options) {
    return (resolveReasoningOutputMode({
        provider,
        config: options?.config,
        workspaceDir: options?.workspaceDir,
        env: options?.env,
        modelId: options?.modelId,
        modelApi: options?.modelApi,
        model: options?.model,
    }) === "tagged");
}
