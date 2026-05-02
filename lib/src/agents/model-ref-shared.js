"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modelKey = modelKey;
exports.normalizeAnthropicModelId = normalizeAnthropicModelId;
exports.normalizeStaticProviderModelId = normalizeStaticProviderModelId;
exports.parseStaticModelRef = parseStaticModelRef;
exports.resolveStaticAllowlistModelKey = resolveStaticAllowlistModelKey;
const provider_model_id_normalize_js_1 = require("../plugin-sdk/provider-model-id-normalize.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_id_js_1 = require("./provider-id.js");
function modelKey(provider, model) {
    const providerId = provider.trim();
    const modelId = model.trim();
    if (!providerId) {
        return modelId;
    }
    if (!modelId) {
        return providerId;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId).startsWith(`${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(providerId)}/`)
        ? modelId
        : `${providerId}/${modelId}`;
}
function normalizeAnthropicModelId(model) {
    const trimmed = model.trim();
    if (!trimmed) {
        return trimmed;
    }
    switch ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed)) {
        case "opus-4.6":
            return "claude-opus-4-6";
        case "opus-4.5":
            return "claude-opus-4-5";
        case "sonnet-4.6":
            return "claude-sonnet-4-6";
        case "sonnet-4.5":
            return "claude-sonnet-4-5";
        default:
            return trimmed;
    }
}
function normalizeHuggingfaceModelId(model) {
    const trimmed = model.trim();
    if (!trimmed) {
        return trimmed;
    }
    const prefix = "huggingface/";
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith(prefix)
        ? trimmed.slice(prefix.length)
        : trimmed;
}
function normalizeStaticProviderModelId(provider, model) {
    if (provider === "anthropic") {
        return normalizeAnthropicModelId(model);
    }
    if (provider === "huggingface") {
        return normalizeHuggingfaceModelId(model);
    }
    if (provider === "google" || provider === "google-vertex") {
        return (0, provider_model_id_normalize_js_1.normalizeGooglePreviewModelId)(model);
    }
    if (provider === "openrouter" && !model.includes("/")) {
        return `openrouter/${model}`;
    }
    if (provider === "xai") {
        return (0, provider_model_id_normalize_js_1.normalizeNativeXaiModelId)(model);
    }
    if (provider === "vercel-ai-gateway" && !model.includes("/")) {
        const normalizedAnthropicModel = normalizeAnthropicModelId(model);
        if (normalizedAnthropicModel.startsWith("claude-")) {
            return `anthropic/${normalizedAnthropicModel}`;
        }
    }
    return model;
}
function parseStaticModelRef(raw, defaultProvider) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    const slash = trimmed.indexOf("/");
    const providerRaw = slash === -1 ? defaultProvider : trimmed.slice(0, slash).trim();
    const modelRaw = slash === -1 ? trimmed : trimmed.slice(slash + 1).trim();
    if (!providerRaw || !modelRaw) {
        return null;
    }
    const provider = (0, provider_id_js_1.normalizeProviderId)(providerRaw);
    return {
        provider,
        model: normalizeStaticProviderModelId(provider, modelRaw),
    };
}
function resolveStaticAllowlistModelKey(raw, defaultProvider) {
    const parsed = parseStaticModelRef(raw, defaultProvider);
    if (!parsed) {
        return null;
    }
    return modelKey(parsed.provider, parsed.model);
}
