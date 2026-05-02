"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pluginRegistrationContractRegistry = exports.musicGenerationProviderContractRegistry = exports.videoGenerationProviderContractRegistry = exports.imageGenerationProviderContractRegistry = exports.mediaUnderstandingProviderContractRegistry = exports.realtimeVoiceProviderContractRegistry = exports.realtimeTranscriptionProviderContractRegistry = exports.speechProviderContractRegistry = exports.webFetchProviderContractRegistry = exports.webSearchProviderContractRegistry = exports.providerContractCompatPluginIds = exports.providerContractPluginIds = exports.uniqueProviderContractProviders = exports.providerContractRegistry = exports.providerContractLoadError = void 0;
exports.resolveWebFetchProviderContractEntriesForPluginId = resolveWebFetchProviderContractEntriesForPluginId;
exports.resolveWebSearchProviderContractEntriesForPluginId = resolveWebSearchProviderContractEntriesForPluginId;
exports.requireProviderContractProvider = requireProviderContractProvider;
exports.resolveProviderContractPluginIdsForProvider = resolveProviderContractPluginIdsForProvider;
exports.resolveProviderContractProvidersForPluginIds = resolveProviderContractProvidersForPluginIds;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const bundled_capability_runtime_js_1 = require("../bundled-capability-runtime.js");
const manifest_registry_js_1 = require("../manifest-registry.js");
const bundled_capability_metadata_js_1 = require("./inventory/bundled-capability-metadata.js");
const shared_js_1 = require("./shared.js");
const speech_vitest_registry_js_1 = require("./speech-vitest-registry.js");
function resolveBundledManifestContracts() {
    if (process.env.VITEST) {
        return bundled_capability_metadata_js_1.BUNDLED_PLUGIN_CONTRACT_SNAPSHOTS.map((entry) => ({
            pluginId: entry.pluginId,
            cliBackendIds: [...entry.cliBackendIds],
            providerIds: [...entry.providerIds],
            speechProviderIds: [...entry.speechProviderIds],
            realtimeTranscriptionProviderIds: [...entry.realtimeTranscriptionProviderIds],
            realtimeVoiceProviderIds: [...entry.realtimeVoiceProviderIds],
            mediaUnderstandingProviderIds: [...entry.mediaUnderstandingProviderIds],
            imageGenerationProviderIds: [...entry.imageGenerationProviderIds],
            videoGenerationProviderIds: [...entry.videoGenerationProviderIds],
            musicGenerationProviderIds: [...entry.musicGenerationProviderIds],
            webFetchProviderIds: [...entry.webFetchProviderIds],
            webSearchProviderIds: [...entry.webSearchProviderIds],
            toolNames: [...entry.toolNames],
        }));
    }
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({})
        .plugins.filter((plugin) => plugin.origin === "bundled" &&
        (plugin.cliBackends.length > 0 ||
            plugin.providers.length > 0 ||
            (plugin.contracts?.speechProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.realtimeTranscriptionProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.realtimeVoiceProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.mediaUnderstandingProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.imageGenerationProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.videoGenerationProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.musicGenerationProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.webFetchProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.webSearchProviders?.length ?? 0) > 0 ||
            (plugin.contracts?.tools?.length ?? 0) > 0))
        .map((plugin) => ({
        pluginId: plugin.id,
        cliBackendIds: (0, shared_js_1.uniqueStrings)(plugin.cliBackends),
        providerIds: (0, shared_js_1.uniqueStrings)(plugin.providers),
        speechProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.speechProviders ?? []),
        realtimeTranscriptionProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.realtimeTranscriptionProviders ?? []),
        realtimeVoiceProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.realtimeVoiceProviders ?? []),
        mediaUnderstandingProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.mediaUnderstandingProviders ?? []),
        imageGenerationProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.imageGenerationProviders ?? []),
        videoGenerationProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.videoGenerationProviders ?? []),
        musicGenerationProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.musicGenerationProviders ?? []),
        webFetchProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.webFetchProviders ?? []),
        webSearchProviderIds: (0, shared_js_1.uniqueStrings)(plugin.contracts?.webSearchProviders ?? []),
        toolNames: (0, shared_js_1.uniqueStrings)(plugin.contracts?.tools ?? []),
    }));
}
function resolveBundledProviderContractPluginIdsByProviderId() {
    const result = new Map();
    for (const entry of resolveBundledManifestContracts()) {
        for (const providerId of entry.providerIds) {
            const existing = result.get(providerId) ?? [];
            if (!existing.includes(entry.pluginId)) {
                existing.push(entry.pluginId);
            }
            result.set(providerId, existing);
        }
    }
    return result;
}
function resolveBundledProviderContractPluginIds() {
    return (0, shared_js_1.uniqueStrings)(resolveBundledManifestContracts()
        .filter((entry) => entry.providerIds.length > 0)
        .map((entry) => entry.pluginId)).toSorted((left, right) => left.localeCompare(right));
}
function resolveBundledManifestContractPluginIds(contract) {
    return (0, manifest_registry_js_1.resolveManifestContractPluginIds)({
        contract,
        origin: "bundled",
    });
}
function resolveBundledManifestPluginIdsForContract(contract) {
    return (0, shared_js_1.uniqueStrings)(resolveBundledManifestContracts()
        .filter((entry) => {
        switch (contract) {
            case "speechProviders":
                return entry.speechProviderIds.length > 0;
            case "realtimeTranscriptionProviders":
                return entry.realtimeTranscriptionProviderIds.length > 0;
            case "realtimeVoiceProviders":
                return entry.realtimeVoiceProviderIds.length > 0;
            case "mediaUnderstandingProviders":
                return entry.mediaUnderstandingProviderIds.length > 0;
            case "imageGenerationProviders":
                return entry.imageGenerationProviderIds.length > 0;
            case "videoGenerationProviders":
                return entry.videoGenerationProviderIds.length > 0;
            case "musicGenerationProviders":
                return entry.musicGenerationProviderIds.length > 0;
            case "webFetchProviders":
                return entry.webFetchProviderIds.length > 0;
            case "webSearchProviders":
                return entry.webSearchProviderIds.length > 0;
            case "tools":
                return entry.toolNames.length > 0;
        }
        throw new Error("Unsupported manifest contract key");
    })
        .map((entry) => entry.pluginId)).toSorted((left, right) => left.localeCompare(right));
}
let providerContractRegistryCache = null;
let providerContractRegistryByPluginIdCache = null;
let webFetchProviderContractRegistryCache = null;
let webFetchProviderContractRegistryByPluginIdCache = null;
let webSearchProviderContractRegistryCache = null;
let webSearchProviderContractRegistryByPluginIdCache = null;
let speechProviderContractRegistryCache = null;
let realtimeTranscriptionProviderContractRegistryCache = null;
let realtimeVoiceProviderContractRegistryCache = null;
let mediaUnderstandingProviderContractRegistryCache = null;
let imageGenerationProviderContractRegistryCache = null;
let videoGenerationProviderContractRegistryCache = null;
let musicGenerationProviderContractRegistryCache = null;
function formatBundledCapabilityPluginLoadError(params) {
    const plugin = params.registry.plugins.find((entry) => entry.id === params.pluginId);
    const diagnostics = params.registry.diagnostics
        .filter((entry) => entry.pluginId === params.pluginId)
        .map((entry) => entry.message);
    const detailParts = plugin
        ? [
            `status=${plugin.status}`,
            ...(plugin.error ? [`error=${plugin.error}`] : []),
            `providerIds=[${plugin.providerIds.join(", ")}]`,
            `webFetchProviderIds=[${plugin.webFetchProviderIds.join(", ")}]`,
            `webSearchProviderIds=[${plugin.webSearchProviderIds.join(", ")}]`,
        ]
        : ["plugin record missing"];
    if (diagnostics.length > 0) {
        detailParts.push(`diagnostics=${diagnostics.join(" | ")}`);
    }
    return new Error(`bundled ${params.capabilityLabel} contract load failed for ${params.pluginId}: ${detailParts.join("; ")}`);
}
function loadScopedCapabilityRuntimeRegistryEntries(params) {
    let lastFailure;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const registry = (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
            pluginIds: [params.pluginId],
            pluginSdkResolution: "dist",
        });
        const entries = params.loadEntries(registry);
        if (entries.length > 0) {
            return entries;
        }
        const plugin = registry.plugins.find((entry) => entry.id === params.pluginId);
        lastFailure = formatBundledCapabilityPluginLoadError({
            pluginId: params.pluginId,
            capabilityLabel: params.capabilityLabel,
            registry,
        });
        const shouldRetry = attempt === 0 &&
            (!plugin || plugin.status !== "loaded" || params.loadDeclaredIds(plugin).length === 0);
        if (!shouldRetry) {
            break;
        }
    }
    throw (lastFailure ??
        new Error(`bundled ${params.capabilityLabel} contract load failed for ${params.pluginId}: no entries`));
}
function loadProviderContractEntriesForPluginIds(pluginIds) {
    return pluginIds.flatMap((pluginId) => loadProviderContractEntriesForPluginId(pluginId));
}
function loadProviderContractEntriesForPluginId(pluginId) {
    if (providerContractRegistryCache) {
        return providerContractRegistryCache.filter((entry) => entry.pluginId === pluginId);
    }
    const cache = providerContractRegistryByPluginIdCache ?? new Map();
    providerContractRegistryByPluginIdCache = cache;
    const cached = cache.get(pluginId);
    if (cached) {
        return cached;
    }
    try {
        exports.providerContractLoadError = undefined;
        const entries = loadScopedCapabilityRuntimeRegistryEntries({
            pluginId,
            capabilityLabel: "provider",
            loadEntries: (registry) => registry.providers
                .filter((entry) => entry.pluginId === pluginId)
                .map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            })),
            loadDeclaredIds: (plugin) => plugin.providerIds,
        }).map((entry) => ({
            pluginId: entry.pluginId,
            provider: entry.provider,
        }));
        cache.set(pluginId, entries);
        return entries;
    }
    catch (error) {
        exports.providerContractLoadError = error instanceof Error ? error : new Error(String(error));
        cache.set(pluginId, []);
        return [];
    }
}
function loadProviderContractRegistry() {
    if (!providerContractRegistryCache) {
        try {
            exports.providerContractLoadError = undefined;
            providerContractRegistryCache = (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledProviderContractPluginIds(),
                pluginSdkResolution: "dist",
            }).providers.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
        }
        catch (error) {
            exports.providerContractLoadError = error instanceof Error ? error : new Error(String(error));
            providerContractRegistryCache = [];
        }
    }
    return providerContractRegistryCache;
}
function loadUniqueProviderContractProviders() {
    return [
        ...new Map(loadProviderContractRegistry().map((entry) => [entry.provider.id, entry.provider])).values(),
    ];
}
function loadProviderContractPluginIds() {
    return [...resolveBundledProviderContractPluginIds()];
}
function loadProviderContractCompatPluginIds() {
    return loadProviderContractPluginIds();
}
function resolveWebSearchCredentialValue(provider) {
    if (provider.requiresCredential === false) {
        return `${provider.id}-no-key-needed`;
    }
    const envVar = provider.envVars.find((entry) => entry.trim().length > 0);
    if (!envVar) {
        return `${provider.id}-test`;
    }
    if (envVar === "OPENROUTER_API_KEY") {
        return "openrouter-test";
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(envVar).includes("api_key")
        ? `${provider.id}-test`
        : "sk-test";
}
function resolveWebFetchCredentialValue(provider) {
    if (provider.requiresCredential === false) {
        return `${provider.id}-no-key-needed`;
    }
    const envVar = provider.envVars.find((entry) => entry.trim().length > 0);
    if (!envVar) {
        return `${provider.id}-test`;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(envVar).includes("api_key")
        ? `${provider.id}-test`
        : "sk-test";
}
function loadWebFetchProviderContractRegistry() {
    if (!webFetchProviderContractRegistryCache) {
        const registry = (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
            pluginIds: resolveBundledManifestContractPluginIds("webFetchProviders"),
            pluginSdkResolution: "dist",
        });
        webFetchProviderContractRegistryCache = registry.webFetchProviders.map((entry) => ({
            pluginId: entry.pluginId,
            provider: entry.provider,
            credentialValue: resolveWebFetchCredentialValue(entry.provider),
        }));
    }
    return webFetchProviderContractRegistryCache;
}
function resolveWebFetchProviderContractEntriesForPluginId(pluginId) {
    if (webFetchProviderContractRegistryCache) {
        return webFetchProviderContractRegistryCache.filter((entry) => entry.pluginId === pluginId);
    }
    const cache = webFetchProviderContractRegistryByPluginIdCache ??
        new Map();
    webFetchProviderContractRegistryByPluginIdCache = cache;
    const cached = cache.get(pluginId);
    if (cached) {
        return cached;
    }
    const entries = loadScopedCapabilityRuntimeRegistryEntries({
        pluginId,
        capabilityLabel: "web fetch provider",
        loadEntries: (registry) => registry.webFetchProviders
            .filter((entry) => entry.pluginId === pluginId)
            .map((entry) => ({
            pluginId: entry.pluginId,
            provider: entry.provider,
            credentialValue: resolveWebFetchCredentialValue(entry.provider),
        })),
        loadDeclaredIds: (plugin) => plugin.webFetchProviderIds,
    });
    cache.set(pluginId, entries);
    return entries;
}
function loadWebSearchProviderContractRegistry() {
    if (!webSearchProviderContractRegistryCache) {
        const registry = (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
            pluginIds: resolveBundledManifestContractPluginIds("webSearchProviders"),
            pluginSdkResolution: "dist",
        });
        webSearchProviderContractRegistryCache = registry.webSearchProviders.map((entry) => ({
            pluginId: entry.pluginId,
            provider: entry.provider,
            credentialValue: resolveWebSearchCredentialValue(entry.provider),
        }));
    }
    return webSearchProviderContractRegistryCache;
}
function resolveWebSearchProviderContractEntriesForPluginId(pluginId) {
    if (webSearchProviderContractRegistryCache) {
        return webSearchProviderContractRegistryCache.filter((entry) => entry.pluginId === pluginId);
    }
    const cache = webSearchProviderContractRegistryByPluginIdCache ??
        new Map();
    webSearchProviderContractRegistryByPluginIdCache = cache;
    const cached = cache.get(pluginId);
    if (cached) {
        return cached;
    }
    const entries = loadScopedCapabilityRuntimeRegistryEntries({
        pluginId,
        capabilityLabel: "web search provider",
        loadEntries: (registry) => registry.webSearchProviders
            .filter((entry) => entry.pluginId === pluginId)
            .map((entry) => ({
            pluginId: entry.pluginId,
            provider: entry.provider,
            credentialValue: resolveWebSearchCredentialValue(entry.provider),
        })),
        loadDeclaredIds: (plugin) => plugin.webSearchProviderIds,
    });
    cache.set(pluginId, entries);
    return entries;
}
function loadSpeechProviderContractRegistry() {
    if (!speechProviderContractRegistryCache) {
        speechProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestSpeechProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("speechProviders"),
                pluginSdkResolution: "dist",
            }).speechProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return speechProviderContractRegistryCache;
}
function loadRealtimeVoiceProviderContractRegistry() {
    if (!realtimeVoiceProviderContractRegistryCache) {
        realtimeVoiceProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestRealtimeVoiceProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("realtimeVoiceProviders"),
                pluginSdkResolution: "dist",
            }).realtimeVoiceProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return realtimeVoiceProviderContractRegistryCache;
}
function loadRealtimeTranscriptionProviderContractRegistry() {
    if (!realtimeTranscriptionProviderContractRegistryCache) {
        realtimeTranscriptionProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestRealtimeTranscriptionProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("realtimeTranscriptionProviders"),
                pluginSdkResolution: "dist",
            }).realtimeTranscriptionProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return realtimeTranscriptionProviderContractRegistryCache;
}
function loadMediaUnderstandingProviderContractRegistry() {
    if (!mediaUnderstandingProviderContractRegistryCache) {
        mediaUnderstandingProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestMediaUnderstandingProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("mediaUnderstandingProviders"),
                pluginSdkResolution: "dist",
            }).mediaUnderstandingProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return mediaUnderstandingProviderContractRegistryCache;
}
function loadImageGenerationProviderContractRegistry() {
    if (!imageGenerationProviderContractRegistryCache) {
        imageGenerationProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestImageGenerationProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("imageGenerationProviders"),
                pluginSdkResolution: "dist",
            }).imageGenerationProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return imageGenerationProviderContractRegistryCache;
}
function loadVideoGenerationProviderContractRegistry() {
    if (!videoGenerationProviderContractRegistryCache) {
        videoGenerationProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestVideoGenerationProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("videoGenerationProviders"),
                pluginSdkResolution: "dist",
            }).videoGenerationProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return videoGenerationProviderContractRegistryCache;
}
function loadMusicGenerationProviderContractRegistry() {
    if (!musicGenerationProviderContractRegistryCache) {
        musicGenerationProviderContractRegistryCache = process.env.VITEST
            ? (0, speech_vitest_registry_js_1.loadVitestMusicGenerationProviderContractRegistry)()
            : (0, bundled_capability_runtime_js_1.loadBundledCapabilityRuntimeRegistry)({
                pluginIds: resolveBundledManifestPluginIdsForContract("musicGenerationProviders"),
                pluginSdkResolution: "dist",
            }).musicGenerationProviders.map((entry) => ({
                pluginId: entry.pluginId,
                provider: entry.provider,
            }));
    }
    return musicGenerationProviderContractRegistryCache;
}
function createLazyArrayView(load) {
    return new Proxy([], {
        get(_target, prop) {
            const actual = load();
            const value = Reflect.get(actual, prop, actual);
            return typeof value === "function" ? value.bind(actual) : value;
        },
        has(_target, prop) {
            return Reflect.has(load(), prop);
        },
        ownKeys() {
            return Reflect.ownKeys(load());
        },
        getOwnPropertyDescriptor(_target, prop) {
            const actual = load();
            const descriptor = Reflect.getOwnPropertyDescriptor(actual, prop);
            if (descriptor) {
                return descriptor;
            }
            if (Reflect.has(actual, prop)) {
                return {
                    configurable: true,
                    enumerable: true,
                    writable: false,
                    value: Reflect.get(actual, prop, actual),
                };
            }
            return undefined;
        },
    });
}
exports.providerContractRegistry = createLazyArrayView(loadProviderContractRegistry);
exports.uniqueProviderContractProviders = createLazyArrayView(loadUniqueProviderContractProviders);
exports.providerContractPluginIds = createLazyArrayView(loadProviderContractPluginIds);
exports.providerContractCompatPluginIds = createLazyArrayView(loadProviderContractCompatPluginIds);
function requireProviderContractProvider(providerId) {
    const pluginIds = resolveBundledProviderContractPluginIdsByProviderId().get(providerId) ?? [];
    const entries = loadProviderContractEntriesForPluginIds(pluginIds);
    const provider = entries.find((entry) => entry.provider.id === providerId)?.provider;
    if (!provider) {
        const pluginScopedProviders = [
            ...new Map(entries.map((entry) => [entry.provider.id, entry.provider])).values(),
        ];
        if (pluginIds.length === 1 && pluginScopedProviders.length === 1) {
            return pluginScopedProviders[0];
        }
        if (exports.providerContractLoadError) {
            throw new Error(`provider contract entry missing for ${providerId}; bundled provider registry failed to load: ${exports.providerContractLoadError.message}`);
        }
        throw new Error(`provider contract entry missing for ${providerId}`);
    }
    return provider;
}
function resolveProviderContractPluginIdsForProvider(providerId) {
    const pluginIds = resolveBundledProviderContractPluginIdsByProviderId().get(providerId) ?? [];
    return pluginIds.length > 0 ? pluginIds : undefined;
}
function resolveProviderContractProvidersForPluginIds(pluginIds) {
    const allowed = new Set(pluginIds);
    return [
        ...new Map(loadProviderContractEntriesForPluginIds([...allowed])
            .filter((entry) => allowed.has(entry.pluginId))
            .map((entry) => [entry.provider.id, entry.provider])).values(),
    ];
}
exports.webSearchProviderContractRegistry = createLazyArrayView(loadWebSearchProviderContractRegistry);
exports.webFetchProviderContractRegistry = createLazyArrayView(loadWebFetchProviderContractRegistry);
exports.speechProviderContractRegistry = createLazyArrayView(loadSpeechProviderContractRegistry);
exports.realtimeTranscriptionProviderContractRegistry = createLazyArrayView(loadRealtimeTranscriptionProviderContractRegistry);
exports.realtimeVoiceProviderContractRegistry = createLazyArrayView(loadRealtimeVoiceProviderContractRegistry);
exports.mediaUnderstandingProviderContractRegistry = createLazyArrayView(loadMediaUnderstandingProviderContractRegistry);
exports.imageGenerationProviderContractRegistry = createLazyArrayView(loadImageGenerationProviderContractRegistry);
exports.videoGenerationProviderContractRegistry = createLazyArrayView(loadVideoGenerationProviderContractRegistry);
exports.musicGenerationProviderContractRegistry = createLazyArrayView(loadMusicGenerationProviderContractRegistry);
function loadPluginRegistrationContractRegistry() {
    return resolveBundledManifestContracts();
}
exports.pluginRegistrationContractRegistry = createLazyArrayView(loadPluginRegistrationContractRegistry);
