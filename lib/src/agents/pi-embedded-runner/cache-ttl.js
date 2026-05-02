"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CACHE_TTL_CUSTOM_TYPE = void 0;
exports.isCacheTtlEligibleProvider = isCacheTtlEligibleProvider;
exports.readLastCacheTtlTimestamp = readLastCacheTtlTimestamp;
exports.appendCacheTtlTimestamp = appendCacheTtlTimestamp;
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const anthropic_family_cache_semantics_js_1 = require("./anthropic-family-cache-semantics.js");
const prompt_cache_retention_js_1 = require("./prompt-cache-retention.js");
exports.CACHE_TTL_CUSTOM_TYPE = "openclaw.cache-ttl";
function isCacheTtlEligibleProvider(provider, modelId, modelApi) {
    const normalizedProvider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(provider);
    const normalizedModelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    const pluginEligibility = (0, provider_runtime_js_1.resolveProviderCacheTtlEligibility)({
        provider: normalizedProvider,
        context: {
            provider: normalizedProvider,
            modelId: normalizedModelId,
            modelApi,
        },
    });
    if (pluginEligibility !== undefined) {
        return pluginEligibility;
    }
    return ((0, anthropic_family_cache_semantics_js_1.isAnthropicFamilyCacheTtlEligible)({
        provider: normalizedProvider,
        modelId: normalizedModelId,
        modelApi,
    }) ||
        (normalizedProvider === "kilocode" && (0, anthropic_family_cache_semantics_js_1.isAnthropicModelRef)(normalizedModelId)) ||
        (0, prompt_cache_retention_js_1.isGooglePromptCacheEligible)({ modelApi, modelId: normalizedModelId }));
}
function normalizeCacheTtlKey(value) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
}
function matchesCacheTtlContext(data, context) {
    if (!context) {
        return true;
    }
    const expectedProvider = normalizeCacheTtlKey(context.provider);
    if (expectedProvider && normalizeCacheTtlKey(data?.provider) !== expectedProvider) {
        return false;
    }
    const expectedModelId = normalizeCacheTtlKey(context.modelId);
    if (expectedModelId && normalizeCacheTtlKey(data?.modelId) !== expectedModelId) {
        return false;
    }
    return true;
}
function readLastCacheTtlTimestamp(sessionManager, context) {
    const sm = sessionManager;
    if (!sm?.getEntries) {
        return null;
    }
    try {
        const entries = sm.getEntries();
        let last = null;
        for (let i = entries.length - 1; i >= 0; i--) {
            const entry = entries[i];
            if (entry?.type !== "custom" || entry?.customType !== exports.CACHE_TTL_CUSTOM_TYPE) {
                continue;
            }
            const data = entry?.data;
            if (!matchesCacheTtlContext(data, context)) {
                continue;
            }
            const ts = typeof data?.timestamp === "number" ? data.timestamp : null;
            if (ts && Number.isFinite(ts)) {
                last = ts;
                break;
            }
        }
        return last;
    }
    catch {
        return null;
    }
}
function appendCacheTtlTimestamp(sessionManager, data) {
    const sm = sessionManager;
    if (!sm?.appendCustomEntry) {
        return;
    }
    try {
        sm.appendCustomEntry(exports.CACHE_TTL_CUSTOM_TYPE, data);
    }
    catch {
        // ignore persistence failures
    }
}
