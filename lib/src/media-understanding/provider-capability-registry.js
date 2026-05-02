"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMediaUnderstandingCapabilityRegistry = buildMediaUnderstandingCapabilityRegistry;
const capability_provider_runtime_js_1 = require("../plugins/capability-provider-runtime.js");
const provider_id_js_1 = require("./provider-id.js");
function mergeProviderCapabilities(registry, provider) {
    const normalizedKey = (0, provider_id_js_1.normalizeMediaProviderId)(provider.id);
    const existing = registry.get(normalizedKey);
    registry.set(normalizedKey, {
        capabilities: provider.capabilities ?? existing?.capabilities,
    });
}
function buildMediaUnderstandingCapabilityRegistry(cfg) {
    const registry = new Map();
    for (const provider of (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "mediaUnderstandingProviders",
        cfg,
    })) {
        mergeProviderCapabilities(registry, provider);
    }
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
            const hasImageModel = models.some((model) => Array.isArray(model?.input) && model.input.includes("image"));
            if (!hasImageModel) {
                continue;
            }
            mergeProviderCapabilities(registry, {
                id: normalizedKey,
                capabilities: ["image"],
            });
        }
    }
    return registry;
}
