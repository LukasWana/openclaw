"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveWebSearchEnabled = resolveWebSearchEnabled;
exports.isWebSearchProviderConfigured = isWebSearchProviderConfigured;
exports.listWebSearchProviders = listWebSearchProviders;
exports.listConfiguredWebSearchProviders = listConfiguredWebSearchProviders;
exports.resolveWebSearchProviderId = resolveWebSearchProviderId;
exports.resolveWebSearchDefinition = resolveWebSearchDefinition;
exports.runWebSearch = runWebSearch;
const globals_js_1 = require("../globals.js");
const web_search_providers_runtime_js_1 = require("../plugins/web-search-providers.runtime.js");
const web_search_providers_runtime_js_2 = require("../plugins/web-search-providers.runtime.js");
const web_search_providers_shared_js_1 = require("../plugins/web-search-providers.shared.js");
const runtime_web_tools_state_js_1 = require("../secrets/runtime-web-tools-state.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_runtime_shared_js_1 = require("../web/provider-runtime-shared.js");
function resolveSearchConfig(cfg) {
    return (0, provider_runtime_shared_js_1.resolveWebProviderConfig)(cfg, "search");
}
function resolveWebSearchEnabled(params) {
    if (typeof params.search?.enabled === "boolean") {
        return params.search.enabled;
    }
    if (params.sandboxed) {
        return true;
    }
    return true;
}
function hasEntryCredential(provider, config, search) {
    return (0, provider_runtime_shared_js_1.hasWebProviderEntryCredential)({
        provider,
        config,
        toolConfig: search,
        resolveRawValue: ({ provider: currentProvider, config: currentConfig, toolConfig }) => currentProvider.getConfiguredCredentialValue?.(currentConfig) ??
            (currentProvider.id === "brave" ? currentProvider.getCredentialValue(toolConfig) : undefined),
        resolveEnvValue: ({ provider: currentProvider, configuredEnvVarId }) => (configuredEnvVarId ? (0, provider_runtime_shared_js_1.readWebProviderEnvValue)([configuredEnvVarId]) : undefined) ??
            (0, provider_runtime_shared_js_1.readWebProviderEnvValue)(currentProvider.envVars),
    });
}
function isWebSearchProviderConfigured(params) {
    return hasEntryCredential(params.provider, params.config, resolveSearchConfig(params.config));
}
function listWebSearchProviders(params) {
    return (0, web_search_providers_runtime_js_2.resolveRuntimeWebSearchProviders)({
        config: params?.config,
        bundledAllowlistCompat: true,
    });
}
function listConfiguredWebSearchProviders(params) {
    return (0, web_search_providers_runtime_js_1.resolvePluginWebSearchProviders)({
        config: params?.config,
        bundledAllowlistCompat: true,
    });
}
function resolveWebSearchProviderId(params) {
    const providers = (0, web_search_providers_shared_js_1.sortWebSearchProvidersForAutoDetect)(params.providers ??
        (0, web_search_providers_runtime_js_1.resolvePluginWebSearchProviders)({
            config: params.config,
            bundledAllowlistCompat: true,
            origin: "bundled",
        }));
    const raw = params.search && "provider" in params.search
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.search.provider)
        : "";
    if (raw) {
        const explicit = providers.find((provider) => provider.id === raw);
        if (explicit) {
            return explicit.id;
        }
    }
    if (!raw) {
        let keylessFallbackProviderId = "";
        for (const provider of providers) {
            if (!(0, provider_runtime_shared_js_1.providerRequiresCredential)(provider)) {
                keylessFallbackProviderId || (keylessFallbackProviderId = provider.id);
                continue;
            }
            if (!hasEntryCredential(provider, params.config, params.search)) {
                continue;
            }
            (0, globals_js_1.logVerbose)(`web_search: no provider configured, auto-detected "${provider.id}" from available API keys`);
            return provider.id;
        }
        if (keylessFallbackProviderId) {
            (0, globals_js_1.logVerbose)(`web_search: no provider configured and no credentials found, falling back to keyless provider "${keylessFallbackProviderId}"`);
            return keylessFallbackProviderId;
        }
    }
    return providers[0]?.id ?? "";
}
function resolveWebSearchDefinition(options) {
    const search = resolveSearchConfig(options?.config);
    const runtimeWebSearch = options?.runtimeWebSearch ?? (0, runtime_web_tools_state_js_1.getActiveRuntimeWebToolsMetadata)()?.search;
    const providers = (0, web_search_providers_shared_js_1.sortWebSearchProvidersForAutoDetect)(options?.preferRuntimeProviders
        ? (0, web_search_providers_runtime_js_2.resolveRuntimeWebSearchProviders)({
            config: options?.config,
            bundledAllowlistCompat: true,
        })
        : (0, web_search_providers_runtime_js_1.resolvePluginWebSearchProviders)({
            config: options?.config,
            bundledAllowlistCompat: true,
            origin: "bundled",
        }));
    return (0, provider_runtime_shared_js_1.resolveWebProviderDefinition)({
        config: options?.config,
        toolConfig: search,
        runtimeMetadata: runtimeWebSearch,
        sandboxed: options?.sandboxed,
        providerId: options?.providerId,
        providers,
        resolveEnabled: ({ toolConfig, sandboxed }) => resolveWebSearchEnabled({
            search: toolConfig,
            sandboxed,
        }),
        resolveAutoProviderId: ({ config, toolConfig, providers }) => resolveWebSearchProviderId({
            config,
            search: toolConfig,
            providers,
        }),
        resolveFallbackProviderId: ({ config, toolConfig, providers }) => resolveWebSearchProviderId({
            config,
            search: toolConfig,
            providers,
        }) || providers[0]?.id,
        createTool: ({ provider, config, toolConfig, runtimeMetadata }) => provider.createTool({
            config,
            searchConfig: toolConfig,
            runtimeMetadata,
        }),
    });
}
function resolveWebSearchCandidates(options) {
    const search = resolveSearchConfig(options?.config);
    const runtimeWebSearch = options?.runtimeWebSearch ?? (0, runtime_web_tools_state_js_1.getActiveRuntimeWebToolsMetadata)()?.search;
    if (!resolveWebSearchEnabled({ search, sandboxed: options?.sandboxed })) {
        return [];
    }
    const providers = (0, web_search_providers_shared_js_1.sortWebSearchProvidersForAutoDetect)(options?.preferRuntimeProviders
        ? (0, web_search_providers_runtime_js_2.resolveRuntimeWebSearchProviders)({
            config: options?.config,
            bundledAllowlistCompat: true,
        })
        : (0, web_search_providers_runtime_js_1.resolvePluginWebSearchProviders)({
            config: options?.config,
            bundledAllowlistCompat: true,
            origin: "bundled",
        })).filter(Boolean);
    if (providers.length === 0) {
        return [];
    }
    const preferredIds = [
        options?.providerId,
        runtimeWebSearch?.selectedProvider,
        runtimeWebSearch?.providerConfigured,
        resolveWebSearchProviderId({ config: options?.config, search, providers }),
    ].filter((value, index, array) => Boolean(value) && array.indexOf(value) === index);
    const explicitProviderId = options?.providerId?.trim();
    if (explicitProviderId && !providers.some((entry) => entry.id === explicitProviderId)) {
        throw new Error(`Unknown web_search provider "${explicitProviderId}".`);
    }
    const orderedProviders = [
        ...preferredIds
            .map((id) => providers.find((entry) => entry.id === id))
            .filter((entry) => Boolean(entry)),
        ...providers.filter((entry) => !preferredIds.includes(entry.id)),
    ];
    return orderedProviders;
}
function hasExplicitWebSearchSelection(params) {
    if (params.providerId?.trim()) {
        return true;
    }
    const availableProviderIds = new Set((params.providers ?? []).map((provider) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(provider.id)));
    const configuredProviderId = params.search && "provider" in params.search && typeof params.search.provider === "string"
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.search.provider)
        : "";
    if (configuredProviderId && availableProviderIds.has(configuredProviderId)) {
        return true;
    }
    const runtimeConfiguredId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.runtimeWebSearch?.selectedProvider ?? params.runtimeWebSearch?.providerConfigured);
    if (params.runtimeWebSearch?.providerSource === "configured" &&
        runtimeConfiguredId &&
        availableProviderIds.has(runtimeConfiguredId)) {
        return true;
    }
    return false;
}
async function runWebSearch(params) {
    const search = resolveSearchConfig(params.config);
    const runtimeWebSearch = params.runtimeWebSearch ?? (0, runtime_web_tools_state_js_1.getActiveRuntimeWebToolsMetadata)()?.search;
    const candidates = resolveWebSearchCandidates({
        ...params,
        runtimeWebSearch,
        preferRuntimeProviders: params.preferRuntimeProviders ?? true,
    });
    if (candidates.length === 0) {
        throw new Error("web_search is disabled or no provider is available.");
    }
    const allowFallback = !hasExplicitWebSearchSelection({
        search,
        runtimeWebSearch,
        providerId: params.providerId,
        providers: candidates,
    });
    let lastError;
    let sawUnavailableProvider = false;
    for (const candidate of candidates) {
        try {
            const definition = candidate.createTool({
                config: params.config,
                searchConfig: search,
                runtimeMetadata: runtimeWebSearch,
            });
            if (!definition) {
                if (!allowFallback) {
                    throw new Error(`web_search provider "${candidate.id}" is not available.`);
                }
                sawUnavailableProvider = true;
                continue;
            }
            return {
                provider: candidate.id,
                result: await definition.execute(params.args),
            };
        }
        catch (error) {
            lastError = error;
            if (!allowFallback) {
                throw error;
            }
        }
    }
    if (sawUnavailableProvider && lastError === undefined) {
        throw new Error("web_search is enabled but no provider is currently available.");
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
exports.__testing = {
    resolveSearchConfig,
    resolveSearchProvider: resolveWebSearchProviderId,
    resolveWebSearchProviderId,
    resolveWebSearchCandidates,
    hasExplicitWebSearchSelection,
};
