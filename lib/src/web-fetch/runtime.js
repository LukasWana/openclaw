"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveWebFetchEnabled = resolveWebFetchEnabled;
exports.isWebFetchProviderConfigured = isWebFetchProviderConfigured;
exports.listWebFetchProviders = listWebFetchProviders;
exports.listConfiguredWebFetchProviders = listConfiguredWebFetchProviders;
exports.resolveWebFetchProviderId = resolveWebFetchProviderId;
exports.resolveWebFetchDefinition = resolveWebFetchDefinition;
const globals_js_1 = require("../globals.js");
const web_fetch_providers_runtime_js_1 = require("../plugins/web-fetch-providers.runtime.js");
const web_fetch_providers_shared_js_1 = require("../plugins/web-fetch-providers.shared.js");
const runtime_web_tools_state_js_1 = require("../secrets/runtime-web-tools-state.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_runtime_shared_js_1 = require("../web/provider-runtime-shared.js");
function resolveWebFetchEnabled(params) {
    if (typeof params.fetch?.enabled === "boolean") {
        return params.fetch.enabled;
    }
    return true;
}
function resolveFetchConfig(config) {
    return (0, provider_runtime_shared_js_1.resolveWebProviderConfig)(config, "fetch");
}
function hasEntryCredential(provider, config, fetch) {
    return (0, provider_runtime_shared_js_1.hasWebProviderEntryCredential)({
        provider,
        config,
        toolConfig: fetch,
        resolveRawValue: ({ provider: currentProvider, config: currentConfig, toolConfig }) => currentProvider.getConfiguredCredentialValue?.(currentConfig) ??
            currentProvider.getCredentialValue(toolConfig),
        resolveEnvValue: ({ provider: currentProvider }) => (0, provider_runtime_shared_js_1.readWebProviderEnvValue)(currentProvider.envVars),
    });
}
function isWebFetchProviderConfigured(params) {
    return hasEntryCredential(params.provider, params.config, resolveFetchConfig(params.config));
}
function listWebFetchProviders(params) {
    return (0, web_fetch_providers_runtime_js_1.resolvePluginWebFetchProviders)({
        config: params?.config,
        bundledAllowlistCompat: true,
        origin: "bundled",
    });
}
function listConfiguredWebFetchProviders(params) {
    return (0, web_fetch_providers_runtime_js_1.resolvePluginWebFetchProviders)({
        config: params?.config,
        bundledAllowlistCompat: true,
    });
}
function resolveWebFetchProviderId(params) {
    const providers = (0, web_fetch_providers_shared_js_1.sortWebFetchProvidersForAutoDetect)(params.providers ??
        (0, web_fetch_providers_runtime_js_1.resolvePluginWebFetchProviders)({
            config: params.config,
            bundledAllowlistCompat: true,
            origin: "bundled",
        }));
    const raw = params.fetch && "provider" in params.fetch
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.fetch.provider)
        : "";
    if (raw) {
        const explicit = providers.find((provider) => provider.id === raw);
        if (explicit) {
            return explicit.id;
        }
    }
    for (const provider of providers) {
        if (!(0, provider_runtime_shared_js_1.providerRequiresCredential)(provider)) {
            (0, globals_js_1.logVerbose)(`web_fetch: ${raw ? `invalid configured provider "${raw}", ` : ""}auto-detected keyless provider "${provider.id}"`);
            return provider.id;
        }
        if (!hasEntryCredential(provider, params.config, params.fetch)) {
            continue;
        }
        (0, globals_js_1.logVerbose)(`web_fetch: ${raw ? `invalid configured provider "${raw}", ` : ""}auto-detected "${provider.id}" from available API keys`);
        return provider.id;
    }
    return "";
}
function resolveWebFetchDefinition(options) {
    const fetch = (0, provider_runtime_shared_js_1.resolveWebProviderConfig)(options?.config, "fetch");
    const runtimeWebFetch = options?.runtimeWebFetch ?? (0, runtime_web_tools_state_js_1.getActiveRuntimeWebToolsMetadata)()?.fetch;
    const providers = (0, web_fetch_providers_shared_js_1.sortWebFetchProvidersForAutoDetect)((0, web_fetch_providers_runtime_js_1.resolvePluginWebFetchProviders)({
        config: options?.config,
        bundledAllowlistCompat: true,
        origin: "bundled",
    }));
    return (0, provider_runtime_shared_js_1.resolveWebProviderDefinition)({
        config: options?.config,
        toolConfig: fetch,
        runtimeMetadata: runtimeWebFetch,
        sandboxed: options?.sandboxed,
        providerId: options?.providerId,
        providers,
        resolveEnabled: ({ toolConfig, sandboxed }) => resolveWebFetchEnabled({
            fetch: toolConfig,
            sandboxed,
        }),
        resolveAutoProviderId: ({ config, toolConfig, providers }) => resolveWebFetchProviderId({
            config,
            fetch: toolConfig,
            providers,
        }),
        createTool: ({ provider, config, toolConfig, runtimeMetadata }) => provider.createTool({
            config,
            fetchConfig: toolConfig,
            runtimeMetadata,
        }),
    });
}
