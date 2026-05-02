"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaProviderId = void 0;
exports.buildMediaUnderstandingRegistry = buildMediaUnderstandingRegistry;
exports.getMediaUnderstandingProvider = getMediaUnderstandingProvider;
const capability_provider_runtime_js_1 = require("../plugins/capability-provider-runtime.js");
const image_runtime_js_1 = require("./image-runtime.js");
const provider_id_js_1 = require("./provider-id.js");
function mergeProviderIntoRegistry(registry, provider) {
    const normalizedKey = (0, provider_id_js_1.normalizeMediaProviderId)(provider.id);
    const existing = registry.get(normalizedKey);
    const merged = existing
        ? {
            ...existing,
            ...provider,
            capabilities: provider.capabilities ?? existing.capabilities,
            defaultModels: provider.defaultModels ?? existing.defaultModels,
            autoPriority: provider.autoPriority ?? existing.autoPriority,
            nativeDocumentInputs: provider.nativeDocumentInputs ?? existing.nativeDocumentInputs,
        }
        : provider;
    registry.set(normalizedKey, merged);
}
var provider_id_js_2 = require("./provider-id.js");
Object.defineProperty(exports, "normalizeMediaProviderId", { enumerable: true, get: function () { return provider_id_js_2.normalizeMediaProviderId; } });
function buildMediaUnderstandingRegistry(overrides, cfg) {
    const registry = new Map();
    for (const provider of (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "mediaUnderstandingProviders",
        cfg,
    })) {
        mergeProviderIntoRegistry(registry, provider);
    }
    // Auto-register media-understanding for config providers with image-capable models (#51392)
    const configProviders = cfg?.models?.providers;
    if (configProviders && typeof configProviders === "object") {
        for (const [providerKey, providerCfg] of Object.entries(configProviders)) {
            if (!providerKey?.trim()) {
                continue;
            }
            const normalizedKey = (0, provider_id_js_1.normalizeMediaProviderId)(providerKey);
            if (registry.has(normalizedKey)) {
                continue;
            }
            const models = providerCfg.models ?? [];
            const hasImageModel = models.some((m) => Array.isArray(m?.input) && m.input.includes("image"));
            if (hasImageModel) {
                const autoProvider = {
                    id: normalizedKey,
                    capabilities: ["image"],
                    describeImage: image_runtime_js_1.describeImageWithModel,
                    describeImages: image_runtime_js_1.describeImagesWithModel,
                };
                mergeProviderIntoRegistry(registry, autoProvider);
            }
        }
    }
    if (overrides) {
        for (const [key, provider] of Object.entries(overrides)) {
            const normalizedKey = (0, provider_id_js_1.normalizeMediaProviderId)(key);
            const existing = registry.get(normalizedKey);
            const merged = existing
                ? {
                    ...existing,
                    ...provider,
                    capabilities: provider.capabilities ?? existing.capabilities,
                    defaultModels: provider.defaultModels ?? existing.defaultModels,
                    autoPriority: provider.autoPriority ?? existing.autoPriority,
                    nativeDocumentInputs: provider.nativeDocumentInputs ?? existing.nativeDocumentInputs,
                }
                : provider;
            registry.set(normalizedKey, merged);
        }
    }
    return registry;
}
function getMediaUnderstandingProvider(id, registry) {
    return registry.get((0, provider_id_js_1.normalizeMediaProviderId)(id));
}
