"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConfiguredWebSearchCredential = hasConfiguredWebSearchCredential;
const manifest_registry_js_1 = require("./manifest-registry.js");
const web_search_providers_runtime_js_1 = require("./web-search-providers.runtime.js");
function hasConfiguredCredentialValue(value) {
    if (typeof value === "string") {
        return value.trim().length > 0;
    }
    return value !== undefined && value !== null;
}
function isRecord(value) {
    return typeof value === "object" && value !== null;
}
function hasConfiguredSearchCredentialCandidate(searchConfig) {
    if (!isRecord(searchConfig)) {
        return false;
    }
    return Object.entries(searchConfig).some(([key, value]) => key !== "enabled" && hasConfiguredCredentialValue(value));
}
function hasConfiguredPluginWebSearchCandidate(config) {
    const entries = isRecord(config.plugins?.entries) ? config.plugins.entries : undefined;
    if (!entries) {
        return false;
    }
    return Object.values(entries).some((entry) => {
        const pluginConfig = isRecord(entry) ? entry.config : undefined;
        return isRecord(pluginConfig) && hasConfiguredSearchCredentialCandidate(pluginConfig.webSearch);
    });
}
function hasManifestWebSearchEnvCredentialCandidate(params) {
    const env = params.env;
    if (!env) {
        return false;
    }
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        env,
    }).plugins.some((plugin) => {
        if (params.origin && plugin.origin !== params.origin) {
            return false;
        }
        if ((plugin.contracts?.webSearchProviders?.length ?? 0) === 0) {
            return false;
        }
        const providerAuthEnvVars = plugin.providerAuthEnvVars;
        if (!providerAuthEnvVars) {
            return false;
        }
        return Object.values(providerAuthEnvVars)
            .flat()
            .some((envVar) => hasConfiguredCredentialValue(env[envVar]));
    });
}
function hasConfiguredWebSearchCredential(params) {
    const searchConfig = params.searchConfig ??
        params.config.tools?.web?.search;
    if (!hasConfiguredSearchCredentialCandidate(searchConfig) &&
        !hasConfiguredPluginWebSearchCandidate(params.config) &&
        !hasManifestWebSearchEnvCredentialCandidate({
            config: params.config,
            env: params.env,
            origin: params.origin,
        })) {
        return false;
    }
    return (0, web_search_providers_runtime_js_1.resolvePluginWebSearchProviders)({
        config: params.config,
        env: params.env,
        bundledAllowlistCompat: params.bundledAllowlistCompat ?? false,
        origin: params.origin,
    }).some((provider) => {
        const configuredCredential = provider.getConfiguredCredentialValue?.(params.config) ??
            provider.getCredentialValue(searchConfig);
        if (hasConfiguredCredentialValue(configuredCredential)) {
            return true;
        }
        return provider.envVars.some((envVar) => hasConfiguredCredentialValue(params.env?.[envVar]));
    });
}
