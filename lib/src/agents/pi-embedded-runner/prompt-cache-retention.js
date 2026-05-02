"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGooglePromptCacheEligible = isGooglePromptCacheEligible;
exports.resolveCacheRetention = resolveCacheRetention;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const anthropic_family_cache_semantics_js_1 = require("./anthropic-family-cache-semantics.js");
function isGooglePromptCacheEligible(params) {
    if (params.modelApi !== "google-generative-ai") {
        return false;
    }
    const normalizedModelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.modelId);
    return normalizedModelId.startsWith("gemini-2.5") || normalizedModelId.startsWith("gemini-3");
}
function resolveCacheRetention(extraParams, provider, modelApi, modelId) {
    const hasExplicitCacheConfig = extraParams?.cacheRetention !== undefined || extraParams?.cacheControlTtl !== undefined;
    const family = (0, anthropic_family_cache_semantics_js_1.resolveAnthropicCacheRetentionFamily)({
        provider,
        modelApi,
        modelId,
        hasExplicitCacheConfig,
    });
    const googleEligible = isGooglePromptCacheEligible({ modelApi, modelId });
    if (!family && !googleEligible) {
        return undefined;
    }
    const newVal = extraParams?.cacheRetention;
    if (newVal === "none" || newVal === "short" || newVal === "long") {
        return newVal;
    }
    const legacy = extraParams?.cacheControlTtl;
    if (legacy === "5m") {
        return "short";
    }
    if (legacy === "1h") {
        return "long";
    }
    return family === "anthropic-direct" ? "short" : undefined;
}
