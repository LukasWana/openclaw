"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRuntimeWebTools = resolveRuntimeWebTools;
const types_secrets_js_1 = require("../config/types.secrets.js");
const web_fetch_providers_shared_js_1 = require("../plugins/web-fetch-providers.shared.js");
const web_provider_public_artifacts_explicit_js_1 = require("../plugins/web-provider-public-artifacts.explicit.js");
const web_search_providers_shared_js_1 = require("../plugins/web-search-providers.shared.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
const ref_contract_js_1 = require("./ref-contract.js");
const resolve_js_1 = require("./resolve.js");
const runtime_web_tools_shared_js_1 = require("./runtime-web-tools.shared.js");
const loadRuntimeWebToolsFallbackProviders = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./runtime-web-tools-fallback.runtime.js"))), ({ runtimeWebToolsFallbackProviders }) => runtimeWebToolsFallbackProviders);
const loadRuntimeWebToolsPublicArtifacts = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./runtime-web-tools-public-artifacts.runtime.js"))), (mod) => mod);
const loadRuntimeWebToolsManifest = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./runtime-web-tools-manifest.runtime.js"))), (mod) => mod);
function hasPluginScopedWebToolConfig(config, key) {
    const entries = config.plugins?.entries;
    if (!entries) {
        return false;
    }
    return Object.values(entries).some((entry) => {
        if (!(0, runtime_web_tools_shared_js_1.isRecord)(entry)) {
            return false;
        }
        const pluginConfig = (0, runtime_web_tools_shared_js_1.isRecord)(entry.config) ? entry.config : undefined;
        return Boolean(pluginConfig?.[key]);
    });
}
function inferSingleBundledPluginScopedWebToolConfigOwner(config, key) {
    const entries = config.plugins?.entries;
    if (!entries) {
        return undefined;
    }
    const matches = [];
    for (const [pluginId, entry] of Object.entries(entries)) {
        if (!(0, runtime_web_tools_shared_js_1.isRecord)(entry) || entry.enabled === false) {
            continue;
        }
        const pluginConfig = (0, runtime_web_tools_shared_js_1.isRecord)(entry.config) ? entry.config : undefined;
        if (!(0, runtime_web_tools_shared_js_1.isRecord)(pluginConfig?.[key])) {
            continue;
        }
        matches.push(pluginId);
        if (matches.length > 1) {
            return undefined;
        }
    }
    return matches[0];
}
function inferExactBundledPluginScopedWebToolConfigOwner(params) {
    const entry = params.config.plugins?.entries?.[params.pluginId];
    if (!(0, runtime_web_tools_shared_js_1.isRecord)(entry) || entry.enabled === false) {
        return undefined;
    }
    const pluginConfig = (0, runtime_web_tools_shared_js_1.isRecord)(entry.config) ? entry.config : undefined;
    return (0, runtime_web_tools_shared_js_1.isRecord)(pluginConfig?.[params.key]) ? params.pluginId : undefined;
}
async function hasCustomWebSearchPluginRisk(params) {
    const plugins = params.config.plugins;
    if (!plugins) {
        return false;
    }
    if (Array.isArray(plugins.load?.paths) && plugins.load.paths.length > 0) {
        return true;
    }
    if (plugins.installs && Object.keys(plugins.installs).length > 0) {
        return true;
    }
    const { resolveManifestContractPluginIds } = await loadRuntimeWebToolsManifest();
    const bundledPluginIds = new Set(resolveManifestContractPluginIds({
        contract: "webSearchProviders",
        origin: "bundled",
        config: params.config,
        env: params.env,
    }));
    const hasNonBundledPluginId = (pluginId) => !bundledPluginIds.has(pluginId.trim());
    if (Array.isArray(plugins.allow) && plugins.allow.some(hasNonBundledPluginId)) {
        return true;
    }
    if (Array.isArray(plugins.deny) && plugins.deny.some(hasNonBundledPluginId)) {
        return true;
    }
    if (plugins.entries && Object.keys(plugins.entries).some(hasNonBundledPluginId)) {
        return true;
    }
    return false;
}
function readNonEmptyEnvValue(env, names) {
    for (const envVar of names) {
        const value = (0, normalize_secret_input_js_1.normalizeSecretInput)(env[envVar]);
        if (value) {
            return { value, envVar };
        }
    }
    return {};
}
function buildUnresolvedReason(params) {
    if (params.kind === "non-string") {
        return `${params.path} SecretRef resolved to a non-string value.`;
    }
    if (params.kind === "empty") {
        return `${params.path} SecretRef resolved to an empty value.`;
    }
    return `${params.path} SecretRef is unresolved (${params.refLabel}).`;
}
async function resolveSecretInputWithEnvFallback(params) {
    const { ref } = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.defaults,
    });
    if (!ref) {
        const configValue = (0, normalize_secret_input_js_1.normalizeSecretInput)(params.value);
        if (configValue) {
            return {
                value: configValue,
                source: "config",
                secretRefConfigured: false,
                fallbackUsedAfterRefFailure: false,
            };
        }
        const fallback = readNonEmptyEnvValue(params.context.env, params.envVars);
        if (fallback.value) {
            return {
                value: fallback.value,
                source: "env",
                fallbackEnvVar: fallback.envVar,
                secretRefConfigured: false,
                fallbackUsedAfterRefFailure: false,
            };
        }
        return {
            source: "missing",
            secretRefConfigured: false,
            fallbackUsedAfterRefFailure: false,
        };
    }
    const refLabel = `${ref.source}:${ref.provider}:${ref.id}`;
    let resolvedFromRef;
    let unresolvedRefReason;
    if (params.restrictEnvRefsToEnvVars === true &&
        ref.source === "env" &&
        !params.envVars.includes(ref.id)) {
        unresolvedRefReason = `${params.path} SecretRef env var "${ref.id}" is not allowed.`;
    }
    else {
        try {
            const resolved = await (0, resolve_js_1.resolveSecretRefValues)([ref], {
                config: params.sourceConfig,
                env: params.context.env,
                cache: params.context.cache,
            });
            const resolvedValue = resolved.get((0, ref_contract_js_1.secretRefKey)(ref));
            if (typeof resolvedValue !== "string") {
                unresolvedRefReason = buildUnresolvedReason({
                    path: params.path,
                    kind: "non-string",
                    refLabel,
                });
            }
            else {
                resolvedFromRef = (0, normalize_secret_input_js_1.normalizeSecretInput)(resolvedValue);
                if (!resolvedFromRef) {
                    unresolvedRefReason = buildUnresolvedReason({
                        path: params.path,
                        kind: "empty",
                        refLabel,
                    });
                }
            }
        }
        catch {
            unresolvedRefReason = buildUnresolvedReason({
                path: params.path,
                kind: "unresolved",
                refLabel,
            });
        }
    }
    if (resolvedFromRef) {
        return {
            value: resolvedFromRef,
            source: "secretRef",
            secretRefConfigured: true,
            fallbackUsedAfterRefFailure: false,
        };
    }
    const fallback = readNonEmptyEnvValue(params.context.env, params.envVars);
    if (fallback.value) {
        return {
            value: fallback.value,
            source: "env",
            fallbackEnvVar: fallback.envVar,
            unresolvedRefReason,
            secretRefConfigured: true,
            fallbackUsedAfterRefFailure: true,
        };
    }
    return {
        source: "missing",
        unresolvedRefReason,
        secretRefConfigured: true,
        fallbackUsedAfterRefFailure: false,
    };
}
function setResolvedWebSearchApiKey(params) {
    const tools = (0, runtime_web_tools_shared_js_1.ensureObject)(params.resolvedConfig, "tools");
    const web = (0, runtime_web_tools_shared_js_1.ensureObject)(tools, "web");
    const search = (0, runtime_web_tools_shared_js_1.ensureObject)(web, "search");
    if (params.provider.setConfiguredCredentialValue) {
        params.provider.setConfiguredCredentialValue(params.resolvedConfig, params.value);
        if (params.provider.id !== "brave") {
            return;
        }
    }
    params.provider.setCredentialValue(search, params.value);
}
async function resolveBundledWebSearchProviders(params) {
    const env = { ...process.env, ...params.context.env };
    const onlyPluginIds = params.configuredBundledPluginId !== undefined
        ? [params.configuredBundledPluginId]
        : params.onlyPluginIds && params.onlyPluginIds.length > 0
            ? [...new Set(params.onlyPluginIds)].toSorted((left, right) => left.localeCompare(right))
            : undefined;
    if (onlyPluginIds && onlyPluginIds.length > 0) {
        const bundled = (0, web_provider_public_artifacts_explicit_js_1.resolveBundledExplicitWebSearchProvidersFromPublicArtifacts)({ onlyPluginIds });
        if (bundled && bundled.length > 0) {
            return bundled;
        }
        const { resolvePluginWebSearchProviders } = await loadRuntimeWebToolsFallbackProviders();
        return resolvePluginWebSearchProviders({
            config: params.sourceConfig,
            env,
            bundledAllowlistCompat: true,
            onlyPluginIds,
            origin: "bundled",
        });
    }
    if (!params.hasCustomWebSearchPluginRisk) {
        const { resolveBundledWebSearchProvidersFromPublicArtifacts } = await loadRuntimeWebToolsPublicArtifacts();
        const bundled = resolveBundledWebSearchProvidersFromPublicArtifacts({
            config: params.sourceConfig,
            env,
            bundledAllowlistCompat: true,
        });
        if (bundled && bundled.length > 0) {
            return bundled;
        }
        const { resolvePluginWebSearchProviders } = await loadRuntimeWebToolsFallbackProviders();
        return resolvePluginWebSearchProviders({
            config: params.sourceConfig,
            env,
            bundledAllowlistCompat: true,
            origin: "bundled",
        });
    }
    const { resolvePluginWebSearchProviders } = await loadRuntimeWebToolsFallbackProviders();
    return resolvePluginWebSearchProviders({
        config: params.sourceConfig,
        env,
        bundledAllowlistCompat: true,
    });
}
async function resolveBundledWebFetchProviders(params) {
    const env = { ...process.env, ...params.context.env };
    if (params.configuredBundledPluginId) {
        const bundled = (0, web_provider_public_artifacts_explicit_js_1.resolveBundledExplicitWebFetchProvidersFromPublicArtifacts)({
            onlyPluginIds: [params.configuredBundledPluginId],
        });
        if (bundled && bundled.length > 0) {
            return bundled;
        }
        const { resolvePluginWebFetchProviders } = await loadRuntimeWebToolsFallbackProviders();
        return resolvePluginWebFetchProviders({
            config: params.sourceConfig,
            env,
            bundledAllowlistCompat: true,
            onlyPluginIds: [params.configuredBundledPluginId],
            origin: "bundled",
        });
    }
    const { resolveBundledWebFetchProvidersFromPublicArtifacts } = await loadRuntimeWebToolsPublicArtifacts();
    const bundled = resolveBundledWebFetchProvidersFromPublicArtifacts({
        config: params.sourceConfig,
        env,
        bundledAllowlistCompat: true,
    });
    if (bundled && bundled.length > 0) {
        return bundled;
    }
    const { resolvePluginWebFetchProviders } = await loadRuntimeWebToolsFallbackProviders();
    return resolvePluginWebFetchProviders({
        config: params.sourceConfig,
        env,
        bundledAllowlistCompat: true,
        origin: "bundled",
    });
}
function readConfiguredProviderCredential(params) {
    const configuredValue = params.provider.getConfiguredCredentialValue?.(params.config);
    return configuredValue ?? params.provider.getCredentialValue(params.search);
}
function inactivePathsForProvider(provider) {
    if (provider.requiresCredential === false) {
        return [];
    }
    return provider.inactiveSecretPaths?.length
        ? provider.inactiveSecretPaths
        : [provider.credentialPath];
}
function setResolvedWebFetchApiKey(params) {
    const tools = (0, runtime_web_tools_shared_js_1.ensureObject)(params.resolvedConfig, "tools");
    const web = (0, runtime_web_tools_shared_js_1.ensureObject)(tools, "web");
    const fetch = (0, runtime_web_tools_shared_js_1.ensureObject)(web, "fetch");
    if (params.provider.setConfiguredCredentialValue) {
        params.provider.setConfiguredCredentialValue(params.resolvedConfig, params.value);
        return;
    }
    params.provider.setCredentialValue(fetch, params.value);
}
function readConfiguredFetchProviderCredential(params) {
    const configuredValue = params.provider.getConfiguredCredentialValue?.(params.config);
    return configuredValue ?? params.provider.getCredentialValue(params.fetch);
}
function inactivePathsForFetchProvider(provider) {
    if (provider.requiresCredential === false) {
        return [];
    }
    return provider.inactiveSecretPaths?.length
        ? provider.inactiveSecretPaths
        : [provider.credentialPath];
}
async function resolveRuntimeWebTools(params) {
    const defaults = params.sourceConfig.secrets?.defaults;
    const diagnostics = [];
    const env = { ...process.env, ...params.context.env };
    const sourceTools = (0, runtime_web_tools_shared_js_1.isRecord)(params.sourceConfig.tools) ? params.sourceConfig.tools : undefined;
    const sourceWeb = (0, runtime_web_tools_shared_js_1.isRecord)(sourceTools?.web) ? sourceTools.web : undefined;
    const resolvedTools = (0, runtime_web_tools_shared_js_1.isRecord)(params.resolvedConfig.tools)
        ? params.resolvedConfig.tools
        : undefined;
    const resolvedWeb = (0, runtime_web_tools_shared_js_1.isRecord)(resolvedTools?.web) ? resolvedTools.web : undefined;
    let hasCustomWebSearchRisk;
    const getHasCustomWebSearchRisk = () => {
        hasCustomWebSearchRisk ?? (hasCustomWebSearchRisk = hasCustomWebSearchPluginRisk({
            config: params.sourceConfig,
            env,
        }));
        return hasCustomWebSearchRisk;
    };
    const legacyXSearchSource = (0, runtime_web_tools_shared_js_1.isRecord)(sourceWeb?.x_search) ? sourceWeb.x_search : undefined;
    const legacyXSearchResolved = (0, runtime_web_tools_shared_js_1.isRecord)(resolvedWeb?.x_search) ? resolvedWeb.x_search : undefined;
    // Doctor owns the migration, but runtime still needs to resolve the legacy SecretRef surface
    // so existing configs do not silently stop working before users repair them.
    if (legacyXSearchSource &&
        legacyXSearchResolved &&
        Object.prototype.hasOwnProperty.call(legacyXSearchSource, "apiKey")) {
        const legacyXSearchSourceRecord = legacyXSearchSource;
        const legacyXSearchResolvedRecord = legacyXSearchResolved;
        const resolution = await resolveSecretInputWithEnvFallback({
            sourceConfig: params.sourceConfig,
            context: params.context,
            defaults,
            value: legacyXSearchSourceRecord.apiKey,
            path: "tools.web.x_search.apiKey",
            envVars: ["XAI_API_KEY"],
        });
        if (resolution.value) {
            legacyXSearchResolvedRecord.apiKey = resolution.value;
        }
    }
    const hasPluginWebSearchConfig = hasPluginScopedWebToolConfig(params.sourceConfig, "webSearch");
    const hasPluginWebFetchConfig = hasPluginScopedWebToolConfig(params.sourceConfig, "webFetch");
    if (!sourceWeb && !hasPluginWebSearchConfig && !hasPluginWebFetchConfig) {
        return {
            search: {
                providerSource: "none",
                diagnostics: [],
            },
            fetch: {
                providerSource: "none",
                diagnostics: [],
            },
            diagnostics,
        };
    }
    const search = (0, runtime_web_tools_shared_js_1.isRecord)(sourceWeb?.search) ? sourceWeb.search : undefined;
    const fetch = (0, runtime_web_tools_shared_js_1.isRecord)(sourceWeb?.fetch) ? sourceWeb.fetch : undefined;
    if (!search && !fetch && !hasPluginWebSearchConfig && !hasPluginWebFetchConfig) {
        return {
            search: {
                providerSource: "none",
                diagnostics: [],
            },
            fetch: {
                providerSource: "none",
                diagnostics: [],
            },
            diagnostics,
        };
    }
    const rawProvider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(search?.provider);
    let configuredBundledWebSearchPluginIdHint;
    if (hasPluginWebSearchConfig && !(await getHasCustomWebSearchRisk())) {
        if (rawProvider) {
            configuredBundledWebSearchPluginIdHint = inferExactBundledPluginScopedWebToolConfigOwner({
                config: params.sourceConfig,
                key: "webSearch",
                pluginId: rawProvider,
            });
        }
        configuredBundledWebSearchPluginIdHint ?? (configuredBundledWebSearchPluginIdHint = inferSingleBundledPluginScopedWebToolConfigOwner(params.sourceConfig, "webSearch"));
    }
    const searchMetadata = {
        providerSource: "none",
        diagnostics: [],
    };
    if (search || hasPluginWebSearchConfig) {
        let searchCompatibilityOnlyPluginIds = [];
        if (!rawProvider &&
            !hasPluginWebSearchConfig &&
            (0, runtime_web_tools_shared_js_1.isRecord)(search) &&
            Object.prototype.hasOwnProperty.call(search, "apiKey")) {
            const { resolveManifestContractPluginIdsByCompatibilityRuntimePath } = await loadRuntimeWebToolsManifest();
            searchCompatibilityOnlyPluginIds = resolveManifestContractPluginIdsByCompatibilityRuntimePath({
                contract: "webSearchProviders",
                path: "tools.web.search.apiKey",
                origin: "bundled",
                config: params.sourceConfig,
                env,
            });
        }
        const searchSurface = await (0, runtime_web_tools_shared_js_1.resolveRuntimeWebProviderSurface)({
            contract: "webSearchProviders",
            rawProvider,
            providerPath: "tools.web.search.provider",
            toolConfig: search,
            diagnostics,
            metadataDiagnostics: searchMetadata.diagnostics,
            invalidAutoDetectCode: "WEB_SEARCH_PROVIDER_INVALID_AUTODETECT",
            sourceConfig: params.sourceConfig,
            context: params.context,
            configuredBundledPluginIdHint: configuredBundledWebSearchPluginIdHint,
            resolveProviders: async ({ configuredBundledPluginId }) => resolveBundledWebSearchProviders({
                sourceConfig: params.sourceConfig,
                context: params.context,
                configuredBundledPluginId,
                onlyPluginIds: configuredBundledPluginId === undefined &&
                    searchCompatibilityOnlyPluginIds.length > 0 &&
                    !(await getHasCustomWebSearchRisk())
                    ? searchCompatibilityOnlyPluginIds
                    : undefined,
                hasCustomWebSearchPluginRisk: await getHasCustomWebSearchRisk(),
            }),
            sortProviders: web_search_providers_shared_js_1.sortWebSearchProvidersForAutoDetect,
            readConfiguredCredential: ({ provider, config, toolConfig }) => readConfiguredProviderCredential({
                provider,
                config,
                search: toolConfig,
            }),
            ignoreKeylessProvidersForConfiguredSurface: true,
            emptyProvidersWhenSurfaceMissing: true,
            normalizeConfiguredProviderAgainstActiveProviders: true,
        });
        await (0, runtime_web_tools_shared_js_1.resolveRuntimeWebProviderSelection)({
            scopePath: "tools.web.search",
            toolConfig: search,
            enabled: searchSurface.enabled,
            providers: searchSurface.providers,
            configuredProvider: searchSurface.configuredProvider,
            metadata: searchMetadata,
            diagnostics,
            sourceConfig: params.sourceConfig,
            resolvedConfig: params.resolvedConfig,
            context: params.context,
            defaults,
            deferKeylessFallback: true,
            fallbackUsedCode: "WEB_SEARCH_KEY_UNRESOLVED_FALLBACK_USED",
            noFallbackCode: "WEB_SEARCH_KEY_UNRESOLVED_NO_FALLBACK",
            autoDetectSelectedCode: "WEB_SEARCH_AUTODETECT_SELECTED",
            readConfiguredCredential: ({ provider, config, toolConfig }) => readConfiguredProviderCredential({
                provider,
                config,
                search: toolConfig,
            }),
            resolveSecretInput: ({ value, path, envVars }) => resolveSecretInputWithEnvFallback({
                sourceConfig: params.sourceConfig,
                context: params.context,
                defaults,
                value,
                path,
                envVars,
            }),
            setResolvedCredential: ({ resolvedConfig, provider, value }) => setResolvedWebSearchApiKey({
                resolvedConfig,
                provider,
                value,
            }),
            inactivePathsForProvider,
            hasConfiguredSecretRef: runtime_web_tools_shared_js_1.hasConfiguredSecretRef,
            mergeRuntimeMetadata: async ({ provider, metadata, toolConfig, selectedResolution }) => {
                if (!provider.resolveRuntimeMetadata) {
                    return;
                }
                Object.assign(metadata, await provider.resolveRuntimeMetadata({
                    config: params.sourceConfig,
                    searchConfig: toolConfig,
                    runtimeMetadata: metadata,
                    resolvedCredential: selectedResolution
                        ? {
                            value: selectedResolution.value,
                            source: selectedResolution.source,
                            fallbackEnvVar: selectedResolution.fallbackEnvVar,
                        }
                        : undefined,
                }));
            },
        });
    }
    const rawFetchProvider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(fetch?.provider);
    const fetchMetadata = {
        providerSource: "none",
        diagnostics: [],
    };
    if (fetch || hasPluginWebFetchConfig) {
        const fetchSurface = await (0, runtime_web_tools_shared_js_1.resolveRuntimeWebProviderSurface)({
            contract: "webFetchProviders",
            rawProvider: rawFetchProvider,
            providerPath: "tools.web.fetch.provider",
            toolConfig: fetch,
            diagnostics,
            metadataDiagnostics: fetchMetadata.diagnostics,
            invalidAutoDetectCode: "WEB_FETCH_PROVIDER_INVALID_AUTODETECT",
            sourceConfig: params.sourceConfig,
            context: params.context,
            resolveProviders: ({ configuredBundledPluginId }) => resolveBundledWebFetchProviders({
                sourceConfig: params.sourceConfig,
                context: params.context,
                configuredBundledPluginId,
            }),
            sortProviders: web_fetch_providers_shared_js_1.sortWebFetchProvidersForAutoDetect,
            readConfiguredCredential: ({ provider, config, toolConfig }) => readConfiguredFetchProviderCredential({
                provider,
                config,
                fetch: toolConfig,
            }),
        });
        await (0, runtime_web_tools_shared_js_1.resolveRuntimeWebProviderSelection)({
            scopePath: "tools.web.fetch",
            toolConfig: fetch,
            enabled: fetchSurface.enabled,
            providers: fetchSurface.providers,
            configuredProvider: fetchSurface.configuredProvider,
            metadata: fetchMetadata,
            diagnostics,
            sourceConfig: params.sourceConfig,
            resolvedConfig: params.resolvedConfig,
            context: params.context,
            defaults,
            deferKeylessFallback: false,
            fallbackUsedCode: "WEB_FETCH_PROVIDER_KEY_UNRESOLVED_FALLBACK_USED",
            noFallbackCode: "WEB_FETCH_PROVIDER_KEY_UNRESOLVED_NO_FALLBACK",
            autoDetectSelectedCode: "WEB_FETCH_AUTODETECT_SELECTED",
            readConfiguredCredential: ({ provider, config, toolConfig }) => readConfiguredFetchProviderCredential({
                provider,
                config,
                fetch: toolConfig,
            }),
            resolveSecretInput: ({ value, path, envVars }) => resolveSecretInputWithEnvFallback({
                sourceConfig: params.sourceConfig,
                context: params.context,
                defaults,
                value,
                path,
                envVars,
                restrictEnvRefsToEnvVars: true,
            }),
            setResolvedCredential: ({ resolvedConfig, provider, value }) => setResolvedWebFetchApiKey({
                resolvedConfig,
                provider,
                value,
            }),
            inactivePathsForProvider: inactivePathsForFetchProvider,
            hasConfiguredSecretRef: runtime_web_tools_shared_js_1.hasConfiguredSecretRef,
            mergeRuntimeMetadata: async ({ provider, metadata, toolConfig, selectedResolution }) => {
                if (!provider.resolveRuntimeMetadata) {
                    return;
                }
                Object.assign(metadata, await provider.resolveRuntimeMetadata({
                    config: params.sourceConfig,
                    fetchConfig: toolConfig,
                    runtimeMetadata: metadata,
                    resolvedCredential: selectedResolution
                        ? {
                            value: selectedResolution.value,
                            source: selectedResolution.source,
                            fallbackEnvVar: selectedResolution.fallbackEnvVar,
                        }
                        : undefined,
                }));
            },
        });
    }
    return {
        search: searchMetadata,
        fetch: fetchMetadata,
        diagnostics,
    };
}
