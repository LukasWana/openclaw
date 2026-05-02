"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toDiscoveryApiKey = exports.resolveMissingProviderApiKey = exports.resolveEnvApiKeyVarName = exports.resolveAwsSdkApiKeyVarName = exports.resolveApiKeyFromProfiles = exports.resolveApiKeyFromCredential = exports.normalizeResolvedEnvApiKey = exports.normalizeHeaderValues = exports.normalizeConfiguredProviderApiKey = exports.normalizeApiKeyConfig = exports.listAuthProfilesForProvider = void 0;
exports.createProviderApiKeyResolver = createProviderApiKeyResolver;
exports.createProviderAuthResolver = createProviderAuthResolver;
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const model_auth_markers_js_1 = require("./model-auth-markers.js");
const models_config_providers_secret_helpers_js_1 = require("./models-config.providers.secret-helpers.js");
const provider_auth_aliases_js_1 = require("./provider-auth-aliases.js");
var models_config_providers_secret_helpers_js_2 = require("./models-config.providers.secret-helpers.js");
Object.defineProperty(exports, "listAuthProfilesForProvider", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.listAuthProfilesForProvider; } });
Object.defineProperty(exports, "normalizeApiKeyConfig", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.normalizeApiKeyConfig; } });
Object.defineProperty(exports, "normalizeConfiguredProviderApiKey", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.normalizeConfiguredProviderApiKey; } });
Object.defineProperty(exports, "normalizeHeaderValues", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.normalizeHeaderValues; } });
Object.defineProperty(exports, "normalizeResolvedEnvApiKey", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.normalizeResolvedEnvApiKey; } });
Object.defineProperty(exports, "resolveApiKeyFromCredential", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.resolveApiKeyFromCredential; } });
Object.defineProperty(exports, "resolveApiKeyFromProfiles", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.resolveApiKeyFromProfiles; } });
Object.defineProperty(exports, "resolveAwsSdkApiKeyVarName", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.resolveAwsSdkApiKeyVarName; } });
Object.defineProperty(exports, "resolveEnvApiKeyVarName", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.resolveEnvApiKeyVarName; } });
Object.defineProperty(exports, "resolveMissingProviderApiKey", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.resolveMissingProviderApiKey; } });
Object.defineProperty(exports, "toDiscoveryApiKey", { enumerable: true, get: function () { return models_config_providers_secret_helpers_js_2.toDiscoveryApiKey; } });
function resolveAuthProfileStoreInput(input) {
    return typeof input === "function" ? input() : input;
}
function createProviderApiKeyResolver(env, authStoreInput, config) {
    return (provider) => {
        const authProvider = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(provider, { config, env });
        const envVar = (0, models_config_providers_secret_helpers_js_1.resolveEnvApiKeyVarName)(authProvider, env);
        if (envVar) {
            return {
                apiKey: envVar,
                discoveryApiKey: (0, models_config_providers_secret_helpers_js_1.toDiscoveryApiKey)(env[envVar]),
            };
        }
        const fromConfig = resolveConfigBackedProviderAuth({
            provider: authProvider,
            config,
        });
        if (fromConfig?.apiKey) {
            return {
                apiKey: fromConfig.apiKey,
                discoveryApiKey: fromConfig.discoveryApiKey,
            };
        }
        const fromProfiles = (0, models_config_providers_secret_helpers_js_1.resolveApiKeyFromProfiles)({
            provider: authProvider,
            store: resolveAuthProfileStoreInput(authStoreInput),
            env,
        });
        return fromProfiles?.apiKey
            ? {
                apiKey: fromProfiles.apiKey,
                discoveryApiKey: fromProfiles.discoveryApiKey,
            }
            : { apiKey: undefined, discoveryApiKey: undefined };
    };
}
function createProviderAuthResolver(env, authStoreInput, config) {
    return (provider, options) => {
        const authProvider = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(provider, { config, env });
        const authStore = resolveAuthProfileStoreInput(authStoreInput);
        const ids = (0, models_config_providers_secret_helpers_js_1.listAuthProfilesForProvider)(authStore, authProvider);
        let oauthCandidate;
        for (const id of ids) {
            const cred = authStore.profiles[id];
            if (!cred) {
                continue;
            }
            if (cred.type === "oauth") {
                oauthCandidate ?? (oauthCandidate = {
                    apiKey: options?.oauthMarker,
                    discoveryApiKey: (0, models_config_providers_secret_helpers_js_1.toDiscoveryApiKey)(cred.access),
                    mode: "oauth",
                    source: "profile",
                    profileId: id,
                });
                continue;
            }
            const resolved = (0, models_config_providers_secret_helpers_js_1.resolveApiKeyFromCredential)(cred, env);
            if (!resolved) {
                continue;
            }
            return {
                apiKey: resolved.apiKey,
                discoveryApiKey: resolved.discoveryApiKey,
                mode: cred.type,
                source: "profile",
                profileId: id,
            };
        }
        if (oauthCandidate) {
            return oauthCandidate;
        }
        const envVar = (0, models_config_providers_secret_helpers_js_1.resolveEnvApiKeyVarName)(authProvider, env);
        if (envVar) {
            return {
                apiKey: envVar,
                discoveryApiKey: (0, models_config_providers_secret_helpers_js_1.toDiscoveryApiKey)(env[envVar]),
                mode: "api_key",
                source: "env",
            };
        }
        const fromConfig = resolveConfigBackedProviderAuth({
            provider: authProvider,
            config,
        });
        if (fromConfig) {
            return {
                apiKey: fromConfig.apiKey,
                discoveryApiKey: fromConfig.discoveryApiKey,
                mode: fromConfig.mode,
                source: "none",
            };
        }
        return {
            apiKey: undefined,
            discoveryApiKey: undefined,
            mode: "none",
            source: "none",
        };
    };
}
function resolveConfigBackedProviderAuth(params) {
    const authProvider = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(params.provider, { config: params.config });
    const synthetic = (0, provider_runtime_js_1.resolveProviderSyntheticAuthWithPlugin)({
        provider: authProvider,
        config: params.config,
        context: {
            config: params.config,
            provider: authProvider,
            providerConfig: params.config?.models?.providers?.[authProvider],
        },
    });
    const apiKey = synthetic?.apiKey?.trim();
    if (!apiKey) {
        return undefined;
    }
    return (0, model_auth_markers_js_1.isNonSecretApiKeyMarker)(apiKey)
        ? {
            apiKey,
            discoveryApiKey: (0, models_config_providers_secret_helpers_js_1.toDiscoveryApiKey)(apiKey),
            mode: "api_key",
            source: "config",
        }
        : {
            apiKey: (0, model_auth_markers_js_1.resolveNonEnvSecretRefApiKeyMarker)("file"),
            discoveryApiKey: (0, models_config_providers_secret_helpers_js_1.toDiscoveryApiKey)(apiKey),
            mode: "api_key",
            source: "config",
        };
}
