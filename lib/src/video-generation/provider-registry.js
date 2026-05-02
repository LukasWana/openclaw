"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listVideoGenerationProviders = listVideoGenerationProviders;
exports.getVideoGenerationProvider = getVideoGenerationProvider;
const model_selection_js_1 = require("../agents/model-selection.js");
const prototype_keys_js_1 = require("../infra/prototype-keys.js");
const capability_provider_runtime_js_1 = require("../plugins/capability-provider-runtime.js");
const BUILTIN_VIDEO_GENERATION_PROVIDERS = [];
const UNSAFE_PROVIDER_IDS = new Set(["__proto__", "constructor", "prototype"]);
function normalizeVideoGenerationProviderId(id) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(id ?? "");
    if (!normalized || (0, prototype_keys_js_1.isBlockedObjectKey)(normalized)) {
        return undefined;
    }
    return normalized;
}
function isSafeVideoGenerationProviderId(id) {
    return Boolean(id && !UNSAFE_PROVIDER_IDS.has(id));
}
function resolvePluginVideoGenerationProviders(cfg) {
    return (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "videoGenerationProviders",
        cfg,
    });
}
function buildProviderMaps(cfg) {
    const canonical = new Map();
    const aliases = new Map();
    const register = (provider) => {
        const id = normalizeVideoGenerationProviderId(provider.id);
        if (!isSafeVideoGenerationProviderId(id)) {
            return;
        }
        canonical.set(id, provider);
        aliases.set(id, provider);
        for (const alias of provider.aliases ?? []) {
            const normalizedAlias = normalizeVideoGenerationProviderId(alias);
            if (isSafeVideoGenerationProviderId(normalizedAlias)) {
                aliases.set(normalizedAlias, provider);
            }
        }
    };
    for (const provider of BUILTIN_VIDEO_GENERATION_PROVIDERS) {
        register(provider);
    }
    for (const provider of resolvePluginVideoGenerationProviders(cfg)) {
        register(provider);
    }
    return { canonical, aliases };
}
function listVideoGenerationProviders(cfg) {
    return [...buildProviderMaps(cfg).canonical.values()];
}
function getVideoGenerationProvider(providerId, cfg) {
    const normalized = normalizeVideoGenerationProviderId(providerId);
    if (!normalized) {
        return undefined;
    }
    return buildProviderMaps(cfg).aliases.get(normalized);
}
