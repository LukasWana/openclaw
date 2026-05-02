"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginCapabilityProvider = resolvePluginCapabilityProvider;
exports.resolvePluginCapabilityProviders = resolvePluginCapabilityProviders;
const bundled_compat_js_1 = require("./bundled-compat.js");
const loader_js_1 = require("./loader.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const CAPABILITY_CONTRACT_KEY = {
    memoryEmbeddingProviders: "memoryEmbeddingProviders",
    speechProviders: "speechProviders",
    realtimeTranscriptionProviders: "realtimeTranscriptionProviders",
    realtimeVoiceProviders: "realtimeVoiceProviders",
    mediaUnderstandingProviders: "mediaUnderstandingProviders",
    imageGenerationProviders: "imageGenerationProviders",
    videoGenerationProviders: "videoGenerationProviders",
    musicGenerationProviders: "musicGenerationProviders",
};
function resolveBundledCapabilityCompatPluginIds(params) {
    const contractKey = CAPABILITY_CONTRACT_KEY[params.key];
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.cfg,
        env: process.env,
    })
        .plugins.filter((plugin) => plugin.origin === "bundled" &&
        (plugin.contracts?.[contractKey]?.length ?? 0) > 0 &&
        (!params.providerId || (plugin.contracts?.[contractKey] ?? []).includes(params.providerId)))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveCapabilityProviderConfig(params) {
    const pluginIds = params.pluginIds ?? resolveBundledCapabilityCompatPluginIds(params);
    const allowlistCompat = (0, bundled_compat_js_1.withBundledPluginAllowlistCompat)({
        config: params.cfg,
        pluginIds,
    });
    const enablementCompat = (0, bundled_compat_js_1.withBundledPluginEnablementCompat)({
        config: allowlistCompat,
        pluginIds,
    });
    return (0, bundled_compat_js_1.withBundledPluginVitestCompat)({
        config: enablementCompat,
        pluginIds,
        env: process.env,
    });
}
function findProviderById(entries, providerId) {
    const providerEntries = entries;
    for (const entry of providerEntries) {
        if (entry.provider.id === providerId) {
            return entry.provider;
        }
    }
    return undefined;
}
function resolvePluginCapabilityProvider(params) {
    const activeRegistry = (0, loader_js_1.resolveRuntimePluginRegistry)();
    const activeProvider = findProviderById(activeRegistry?.[params.key] ?? [], params.providerId);
    if (activeProvider) {
        return activeProvider;
    }
    const pluginIds = resolveBundledCapabilityCompatPluginIds({
        key: params.key,
        cfg: params.cfg,
        providerId: params.providerId,
    });
    if (pluginIds.length === 0) {
        return undefined;
    }
    const compatConfig = resolveCapabilityProviderConfig({
        key: params.key,
        cfg: params.cfg,
        pluginIds,
    });
    const loadOptions = compatConfig === undefined ? undefined : { config: compatConfig };
    const registry = (0, loader_js_1.resolveRuntimePluginRegistry)(loadOptions);
    return findProviderById(registry?.[params.key] ?? [], params.providerId);
}
function resolvePluginCapabilityProviders(params) {
    const activeRegistry = (0, loader_js_1.resolveRuntimePluginRegistry)();
    const activeProviders = activeRegistry?.[params.key] ?? [];
    if (activeProviders.length > 0 && params.key !== "memoryEmbeddingProviders") {
        return activeProviders.map((entry) => entry.provider);
    }
    const compatConfig = resolveCapabilityProviderConfig({ key: params.key, cfg: params.cfg });
    const loadOptions = compatConfig === undefined ? undefined : { config: compatConfig };
    const registry = (0, loader_js_1.resolveRuntimePluginRegistry)(loadOptions);
    if (params.key !== "memoryEmbeddingProviders") {
        return (registry?.[params.key] ?? []).map((entry) => entry.provider);
    }
    const merged = new Map();
    for (const entry of activeProviders) {
        const provider = entry.provider;
        if (provider.id) {
            merged.set(provider.id, provider);
        }
    }
    for (const entry of registry?.[params.key] ?? []) {
        const provider = entry.provider;
        if (provider.id && !merged.has(provider.id)) {
            merged.set(provider.id, provider);
        }
    }
    return [...merged.values()];
}
