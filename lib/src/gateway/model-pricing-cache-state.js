"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.replaceGatewayModelPricingCache = replaceGatewayModelPricingCache;
exports.clearGatewayModelPricingCacheState = clearGatewayModelPricingCacheState;
exports.getCachedGatewayModelPricing = getCachedGatewayModelPricing;
exports.getGatewayModelPricingCacheMeta = getGatewayModelPricingCacheMeta;
exports.__resetGatewayModelPricingCacheForTest = __resetGatewayModelPricingCacheForTest;
exports.__setGatewayModelPricingForTest = __setGatewayModelPricingForTest;
const model_selection_js_1 = require("../agents/model-selection.js");
const provider_id_js_1 = require("../agents/provider-id.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
let cachedPricing = new Map();
let cachedAt = 0;
const WRAPPER_PROVIDERS = new Set([
    "cloudflare-ai-gateway",
    "kilocode",
    "openrouter",
    "vercel-ai-gateway",
]);
function modelPricingCacheKey(provider, model) {
    const providerId = (0, provider_id_js_1.normalizeProviderId)(provider);
    const modelId = model.trim();
    if (!providerId || !modelId) {
        return "";
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId).startsWith(`${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(providerId)}/`)
        ? modelId
        : `${providerId}/${modelId}`;
}
function shouldNormalizeCachedPricingLookup(provider) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(provider);
    return (normalized === "anthropic" ||
        normalized === "openrouter" ||
        normalized === "xai" ||
        WRAPPER_PROVIDERS.has(normalized));
}
function replaceGatewayModelPricingCache(nextPricing, nextCachedAt = Date.now()) {
    cachedPricing = nextPricing;
    cachedAt = nextCachedAt;
}
function clearGatewayModelPricingCacheState() {
    cachedPricing = new Map();
    cachedAt = 0;
}
function getCachedGatewayModelPricing(params) {
    const provider = params.provider?.trim();
    const model = params.model?.trim();
    if (!provider || !model) {
        return undefined;
    }
    const key = modelPricingCacheKey(provider, model);
    const direct = key ? cachedPricing.get(key) : undefined;
    if (direct) {
        return direct;
    }
    if (!shouldNormalizeCachedPricingLookup(provider)) {
        return undefined;
    }
    const normalized = (0, model_selection_js_1.normalizeModelRef)(provider, model);
    const normalizedKey = modelPricingCacheKey(normalized.provider, normalized.model);
    return normalizedKey ? cachedPricing.get(normalizedKey) : undefined;
}
function getGatewayModelPricingCacheMeta() {
    return {
        cachedAt,
        ttlMs: 0,
        size: cachedPricing.size,
    };
}
function __resetGatewayModelPricingCacheForTest() {
    clearGatewayModelPricingCacheState();
}
function __setGatewayModelPricingForTest(entries) {
    replaceGatewayModelPricingCache(new Map(entries.flatMap((entry) => {
        const normalized = (0, model_selection_js_1.normalizeModelRef)(entry.provider, entry.model, {
            allowPluginNormalization: false,
        });
        const key = modelPricingCacheKey(normalized.provider, normalized.model);
        return key ? [[key, entry.pricing]] : [];
    })));
}
