"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyNativeStreamingUsageCompat = applyNativeStreamingUsageCompat;
exports.normalizeProviderSpecificConfig = normalizeProviderSpecificConfig;
exports.resolveProviderConfigApiKeyResolver = resolveProviderConfigApiKeyResolver;
const models_config_providers_policy_runtime_js_1 = require("./models-config.providers.policy.runtime.js");
function applyNativeStreamingUsageCompat(providers) {
    let changed = false;
    const nextProviders = {};
    for (const [providerKey, provider] of Object.entries(providers)) {
        const nextProvider = (0, models_config_providers_policy_runtime_js_1.applyProviderNativeStreamingUsagePolicy)(providerKey, provider);
        nextProviders[providerKey] = nextProvider;
        changed || (changed = nextProvider !== provider);
    }
    return changed ? nextProviders : providers;
}
function normalizeProviderSpecificConfig(providerKey, provider) {
    const normalized = (0, models_config_providers_policy_runtime_js_1.normalizeProviderConfigPolicy)(providerKey, provider);
    if (normalized && normalized !== provider) {
        return normalized;
    }
    return provider;
}
function resolveProviderConfigApiKeyResolver(providerKey, provider) {
    return (0, models_config_providers_policy_runtime_js_1.resolveProviderConfigApiKeyPolicy)(providerKey, provider);
}
