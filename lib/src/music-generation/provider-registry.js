"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listMusicGenerationProviders = listMusicGenerationProviders;
exports.getMusicGenerationProvider = getMusicGenerationProvider;
const model_selection_js_1 = require("../agents/model-selection.js");
const prototype_keys_js_1 = require("../infra/prototype-keys.js");
const capability_provider_runtime_js_1 = require("../plugins/capability-provider-runtime.js");
const BUILTIN_MUSIC_GENERATION_PROVIDERS = [];
const UNSAFE_PROVIDER_IDS = new Set(["__proto__", "constructor", "prototype"]);
function normalizeMusicGenerationProviderId(id) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(id ?? "");
    if (!normalized || (0, prototype_keys_js_1.isBlockedObjectKey)(normalized)) {
        return undefined;
    }
    return normalized;
}
function isSafeMusicGenerationProviderId(id) {
    return Boolean(id && !UNSAFE_PROVIDER_IDS.has(id));
}
function resolvePluginMusicGenerationProviders(cfg) {
    return (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "musicGenerationProviders",
        cfg,
    });
}
function buildProviderMaps(cfg) {
    const canonical = new Map();
    const aliases = new Map();
    const register = (provider) => {
        const id = normalizeMusicGenerationProviderId(provider.id);
        if (!isSafeMusicGenerationProviderId(id)) {
            return;
        }
        canonical.set(id, provider);
        aliases.set(id, provider);
        for (const alias of provider.aliases ?? []) {
            const normalizedAlias = normalizeMusicGenerationProviderId(alias);
            if (isSafeMusicGenerationProviderId(normalizedAlias)) {
                aliases.set(normalizedAlias, provider);
            }
        }
    };
    for (const provider of BUILTIN_MUSIC_GENERATION_PROVIDERS) {
        register(provider);
    }
    for (const provider of resolvePluginMusicGenerationProviders(cfg)) {
        register(provider);
    }
    return { canonical, aliases };
}
function listMusicGenerationProviders(cfg) {
    return [...buildProviderMaps(cfg).canonical.values()];
}
function getMusicGenerationProvider(providerId, cfg) {
    const normalized = normalizeMusicGenerationProviderId(providerId);
    if (!normalized) {
        return undefined;
    }
    return buildProviderMaps(cfg).aliases.get(normalized);
}
