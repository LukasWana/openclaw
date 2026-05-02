"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviders = normalizeProviders;
const store_js_1 = require("./auth-profiles/store.js");
const models_config_providers_policy_js_1 = require("./models-config.providers.policy.js");
const models_config_providers_secret_helpers_js_1 = require("./models-config.providers.secret-helpers.js");
const models_config_providers_source_managed_js_1 = require("./models-config.providers.source-managed.js");
function normalizeProviders(params) {
    const { providers } = params;
    if (!providers) {
        return providers;
    }
    const env = params.env ?? process.env;
    let authStore;
    const resolveProfileApiKey = (providerKey) => {
        authStore ?? (authStore = (0, store_js_1.ensureAuthProfileStore)(params.agentDir, {
            allowKeychainPrompt: false,
        }));
        return (0, models_config_providers_secret_helpers_js_1.resolveApiKeyFromProfiles)({
            provider: providerKey,
            store: authStore,
            env,
        });
    };
    let mutated = false;
    const next = {};
    for (const [key, provider] of Object.entries(providers)) {
        const normalizedKey = key.trim();
        if (!normalizedKey) {
            mutated = true;
            continue;
        }
        if (normalizedKey !== key) {
            mutated = true;
        }
        let normalizedProvider = provider;
        const normalizedHeaders = (0, models_config_providers_secret_helpers_js_1.normalizeHeaderValues)({
            headers: normalizedProvider.headers,
            secretDefaults: params.secretDefaults,
        });
        if (normalizedHeaders.mutated) {
            mutated = true;
            normalizedProvider = { ...normalizedProvider, headers: normalizedHeaders.headers };
        }
        const providerWithConfiguredApiKey = (0, models_config_providers_secret_helpers_js_1.normalizeConfiguredProviderApiKey)({
            providerKey: normalizedKey,
            provider: normalizedProvider,
            secretDefaults: params.secretDefaults,
            profileApiKey: undefined,
            secretRefManagedProviders: params.secretRefManagedProviders,
        });
        if (providerWithConfiguredApiKey !== normalizedProvider) {
            mutated = true;
            normalizedProvider = providerWithConfiguredApiKey;
        }
        // Reverse-lookup: if apiKey looks like a resolved secret value (not an env
        // var name), check whether it matches the canonical env var for this provider.
        // This prevents resolveConfigEnvVars()-resolved secrets from being persisted
        // to models.json as plaintext. (Fixes #38757)
        const providerWithResolvedEnvApiKey = (0, models_config_providers_secret_helpers_js_1.normalizeResolvedEnvApiKey)({
            providerKey: normalizedKey,
            provider: normalizedProvider,
            env,
            secretRefManagedProviders: params.secretRefManagedProviders,
        });
        if (providerWithResolvedEnvApiKey !== normalizedProvider) {
            mutated = true;
            normalizedProvider = providerWithResolvedEnvApiKey;
        }
        const needsProfileApiKey = Array.isArray(normalizedProvider.models) &&
            normalizedProvider.models.length > 0 &&
            !((typeof normalizedProvider.apiKey === "string" && normalizedProvider.apiKey.trim()) ||
                normalizedProvider.apiKey);
        const profileApiKey = needsProfileApiKey ? resolveProfileApiKey(normalizedKey) : undefined;
        const providerApiKeyResolver = needsProfileApiKey
            ? (0, models_config_providers_policy_js_1.resolveProviderConfigApiKeyResolver)(normalizedKey)
            : undefined;
        const providerWithApiKey = (0, models_config_providers_secret_helpers_js_1.resolveMissingProviderApiKey)({
            providerKey: normalizedKey,
            provider: normalizedProvider,
            env,
            profileApiKey,
            secretRefManagedProviders: params.secretRefManagedProviders,
            providerApiKeyResolver,
        });
        if (providerWithApiKey !== normalizedProvider) {
            mutated = true;
            normalizedProvider = providerWithApiKey;
        }
        const providerSpecificNormalized = (0, models_config_providers_policy_js_1.normalizeProviderSpecificConfig)(normalizedKey, normalizedProvider);
        if (providerSpecificNormalized !== normalizedProvider) {
            mutated = true;
            normalizedProvider = providerSpecificNormalized;
        }
        const existing = next[normalizedKey];
        if (existing) {
            // Keep deterministic behavior if users accidentally define duplicate
            // provider keys that only differ by surrounding whitespace.
            mutated = true;
            next[normalizedKey] = {
                ...existing,
                ...normalizedProvider,
                models: normalizedProvider.models ?? existing.models,
            };
            continue;
        }
        next[normalizedKey] = normalizedProvider;
    }
    const normalizedProviders = mutated ? next : providers;
    return (0, models_config_providers_source_managed_js_1.enforceSourceManagedProviderSecrets)({
        providers: normalizedProviders,
        sourceProviders: params.sourceProviders,
        sourceSecretDefaults: params.sourceSecretDefaults,
        secretRefManagedProviders: params.secretRefManagedProviders,
    });
}
