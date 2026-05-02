"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBundledMediaProviderDefaults = getBundledMediaProviderDefaults;
exports.resolveBundledDefaultMediaModel = resolveBundledDefaultMediaModel;
exports.resolveBundledAutoMediaKeyProviders = resolveBundledAutoMediaKeyProviders;
exports.bundledProviderSupportsNativePdfDocument = bundledProviderSupportsNativePdfDocument;
const provider_id_js_1 = require("./provider-id.js");
const BUNDLED_MEDIA_PROVIDER_DEFAULTS = {
    openai: {
        defaultModels: { image: "gpt-5.4-mini", audio: "gpt-4o-transcribe" },
        autoPriority: { image: 10, audio: 10 },
    },
    "openai-codex": {
        defaultModels: { image: "gpt-5.4" },
    },
    anthropic: {
        defaultModels: { image: "claude-opus-4-7" },
        autoPriority: { image: 20 },
        nativeDocumentInputs: ["pdf"],
    },
    google: {
        defaultModels: {
            image: "gemini-3-flash-preview",
            audio: "gemini-3-flash-preview",
            video: "gemini-3-flash-preview",
        },
        autoPriority: { image: 30, audio: 40, video: 10 },
        nativeDocumentInputs: ["pdf"],
    },
    groq: {
        defaultModels: { audio: "whisper-large-v3-turbo" },
        autoPriority: { audio: 20 },
    },
    deepgram: {
        defaultModels: { audio: "nova-3" },
        autoPriority: { audio: 30 },
    },
    mistral: {
        defaultModels: { audio: "voxtral-mini-latest" },
        autoPriority: { audio: 50 },
    },
    minimax: {
        defaultModels: { image: "MiniMax-VL-01" },
        autoPriority: { image: 40 },
    },
    "minimax-portal": {
        defaultModels: { image: "MiniMax-VL-01" },
        autoPriority: { image: 50 },
    },
    zai: {
        defaultModels: { image: "glm-4.6v" },
        autoPriority: { image: 60 },
    },
    qwen: {
        defaultModels: { image: "qwen-vl-max-latest", video: "qwen-vl-max-latest" },
        autoPriority: { video: 15 },
    },
    moonshot: {
        defaultModels: { image: "kimi-k2.5", video: "kimi-k2.5" },
        autoPriority: { video: 20 },
    },
    openrouter: {
        defaultModels: { image: "auto" },
    },
};
function getBundledMediaProviderDefaults(providerId) {
    return BUNDLED_MEDIA_PROVIDER_DEFAULTS[(0, provider_id_js_1.normalizeMediaProviderId)(providerId)] ?? null;
}
function resolveBundledDefaultMediaModel(params) {
    return getBundledMediaProviderDefaults(params.providerId)?.defaultModels?.[params.capability]?.trim();
}
function resolveBundledAutoMediaKeyProviders(capability) {
    return Object.entries(BUNDLED_MEDIA_PROVIDER_DEFAULTS)
        .map(([providerId, defaults]) => ({
        providerId,
        priority: defaults.autoPriority?.[capability],
    }))
        .filter((entry) => typeof entry.priority === "number")
        .toSorted((left, right) => {
        if (left.priority !== right.priority) {
            return left.priority - right.priority;
        }
        return left.providerId.localeCompare(right.providerId);
    })
        .map((entry) => entry.providerId);
}
function bundledProviderSupportsNativePdfDocument(providerId) {
    return (getBundledMediaProviderDefaults(providerId)?.nativeDocumentInputs?.includes("pdf") ?? false);
}
