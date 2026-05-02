"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyProviderNativeStreamingUsagePolicy = applyProviderNativeStreamingUsagePolicy;
exports.normalizeProviderConfigPolicy = normalizeProviderConfigPolicy;
exports.resolveProviderConfigApiKeyPolicy = resolveProviderConfigApiKeyPolicy;
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const models_config_providers_policy_lookup_js_1 = require("./models-config.providers.policy.lookup.js");
function applyProviderNativeStreamingUsagePolicy(providerKey, provider) {
    const runtimeProviderKey = (0, models_config_providers_policy_lookup_js_1.resolveProviderPluginLookupKey)(providerKey, provider);
    return ((0, provider_runtime_js_1.applyProviderNativeStreamingUsageCompatWithPlugin)({
        provider: runtimeProviderKey,
        context: {
            provider: providerKey,
            providerConfig: provider,
        },
    }) ?? provider);
}
function normalizeProviderConfigPolicy(providerKey, provider) {
    const runtimeProviderKey = (0, models_config_providers_policy_lookup_js_1.resolveProviderPluginLookupKey)(providerKey, provider);
    return ((0, provider_runtime_js_1.normalizeProviderConfigWithPlugin)({
        provider: runtimeProviderKey,
        context: {
            provider: providerKey,
            providerConfig: provider,
        },
    }) ?? provider);
}
function resolveProviderConfigApiKeyPolicy(providerKey, provider) {
    const runtimeProviderKey = (0, models_config_providers_policy_lookup_js_1.resolveProviderPluginLookupKey)(providerKey, provider).trim();
    return (env) => (0, provider_runtime_js_1.resolveProviderConfigApiKeyWithPlugin)({
        provider: runtimeProviderKey,
        context: {
            provider: providerKey,
            env,
        },
    });
}
