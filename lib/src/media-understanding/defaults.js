"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_AUDIO_FILE_BYTES = exports.DEFAULT_MEDIA_CONCURRENCY = exports.CLI_OUTPUT_MAX_BUFFER = exports.DEFAULT_VIDEO_MAX_BASE64_BYTES = exports.DEFAULT_PROMPT = exports.DEFAULT_TIMEOUT_SECONDS = exports.DEFAULT_MAX_BYTES = exports.DEFAULT_MAX_CHARS_BY_CAPABILITY = exports.DEFAULT_MAX_CHARS = void 0;
exports.resolveDefaultMediaModel = resolveDefaultMediaModel;
exports.resolveAutoMediaKeyProviders = resolveAutoMediaKeyProviders;
exports.providerSupportsNativePdfDocument = providerSupportsNativePdfDocument;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bundled_defaults_js_1 = require("./bundled-defaults.js");
const provider_registry_js_1 = require("./provider-registry.js");
const MB = 1024 * 1024;
exports.DEFAULT_MAX_CHARS = 500;
exports.DEFAULT_MAX_CHARS_BY_CAPABILITY = {
    image: exports.DEFAULT_MAX_CHARS,
    audio: undefined,
    video: exports.DEFAULT_MAX_CHARS,
};
exports.DEFAULT_MAX_BYTES = {
    image: 10 * MB,
    audio: 20 * MB,
    video: 50 * MB,
};
exports.DEFAULT_TIMEOUT_SECONDS = {
    image: 60,
    audio: 60,
    video: 120,
};
exports.DEFAULT_PROMPT = {
    image: "Describe the image.",
    audio: "Transcribe the audio.",
    video: "Describe the video.",
};
exports.DEFAULT_VIDEO_MAX_BASE64_BYTES = 70 * MB;
exports.CLI_OUTPUT_MAX_BUFFER = 5 * MB;
exports.DEFAULT_MEDIA_CONCURRENCY = 2;
function providerSupportsCapability(provider, capability) {
    if (!provider) {
        return false;
    }
    if (capability === "audio") {
        return Boolean(provider.transcribeAudio);
    }
    if (capability === "image") {
        return Boolean(provider.describeImage);
    }
    return Boolean(provider.describeVideo);
}
function resolveDefaultRegistry(cfg) {
    return (0, provider_registry_js_1.buildMediaUnderstandingRegistry)(undefined, cfg ?? {});
}
function resolveConfiguredImageProviderModel(params) {
    const providers = params.cfg?.models?.providers;
    if (!providers || typeof providers !== "object") {
        return undefined;
    }
    const normalizedProviderId = (0, provider_registry_js_1.normalizeMediaProviderId)(params.providerId);
    for (const [providerKey, providerCfg] of Object.entries(providers)) {
        if ((0, provider_registry_js_1.normalizeMediaProviderId)(providerKey) !== normalizedProviderId) {
            continue;
        }
        const models = providerCfg?.models ?? [];
        const match = models.find((model) => Boolean((0, string_coerce_js_1.normalizeOptionalString)(model?.id)) &&
            Array.isArray(model?.input) &&
            model.input.includes("image"));
        return (0, string_coerce_js_1.normalizeOptionalString)(match?.id);
    }
    return undefined;
}
function resolveDefaultMediaModel(params) {
    if (!params.providerRegistry) {
        const configuredImageModel = params.capability === "image"
            ? resolveConfiguredImageProviderModel({
                cfg: params.cfg,
                providerId: params.providerId,
            })
            : undefined;
        if (configuredImageModel) {
            return configuredImageModel;
        }
        const bundledDefault = (0, bundled_defaults_js_1.resolveBundledDefaultMediaModel)({
            providerId: params.providerId,
            capability: params.capability,
        });
        if (bundledDefault) {
            return bundledDefault;
        }
    }
    const registry = params.providerRegistry ?? resolveDefaultRegistry(params.cfg);
    const provider = registry.get((0, provider_registry_js_1.normalizeMediaProviderId)(params.providerId));
    return (0, string_coerce_js_1.normalizeOptionalString)(provider?.defaultModels?.[params.capability]);
}
function resolveAutoMediaKeyProviders(params) {
    if (!params.providerRegistry) {
        const bundledProviders = (0, bundled_defaults_js_1.resolveBundledAutoMediaKeyProviders)(params.capability);
        if (params.capability !== "image") {
            return bundledProviders;
        }
        const configProviders = params.cfg?.models?.providers;
        if (!configProviders || typeof configProviders !== "object") {
            return bundledProviders;
        }
        const merged = [...bundledProviders];
        for (const [providerKey, providerCfg] of Object.entries(configProviders)) {
            const normalizedProviderId = (0, provider_registry_js_1.normalizeMediaProviderId)(providerKey);
            const models = providerCfg?.models ?? [];
            const hasImageModel = models.some((model) => Array.isArray(model?.input) && model.input.includes("image"));
            if (hasImageModel && !merged.includes(normalizedProviderId)) {
                merged.push(normalizedProviderId);
            }
        }
        return merged;
    }
    const registry = params.providerRegistry ?? resolveDefaultRegistry(params.cfg);
    return [...registry.values()]
        .filter((provider) => providerSupportsCapability(provider, params.capability))
        .map((provider) => {
        const priority = provider.autoPriority?.[params.capability];
        return typeof priority === "number" && Number.isFinite(priority)
            ? { provider, priority }
            : null;
    })
        .filter((entry) => entry !== null)
        .toSorted((left, right) => {
        if (left.priority !== right.priority) {
            return left.priority - right.priority;
        }
        return left.provider.id.localeCompare(right.provider.id);
    })
        .map((entry) => (0, provider_registry_js_1.normalizeMediaProviderId)(entry.provider.id))
        .filter(Boolean);
}
function providerSupportsNativePdfDocument(params) {
    if (!params.providerRegistry && (0, bundled_defaults_js_1.bundledProviderSupportsNativePdfDocument)(params.providerId)) {
        return true;
    }
    const registry = params.providerRegistry ?? resolveDefaultRegistry(params.cfg);
    const provider = registry.get((0, provider_registry_js_1.normalizeMediaProviderId)(params.providerId));
    return provider?.nativeDocumentInputs?.includes("pdf") ?? false;
}
/**
 * Minimum audio file size in bytes below which transcription is skipped.
 * Files smaller than this threshold are almost certainly empty or corrupt
 * and would cause unhelpful API errors from Whisper/transcription providers.
 */
exports.MIN_AUDIO_FILE_BYTES = 1024;
