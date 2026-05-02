"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTalkSection = normalizeTalkSection;
exports.normalizeTalkConfig = normalizeTalkConfig;
exports.resolveActiveTalkProviderConfig = resolveActiveTalkProviderConfig;
exports.buildTalkConfigResponse = buildTalkConfigResponse;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const types_secrets_js_1 = require("./types.secrets.js");
function normalizeTalkSecretInput(value) {
    if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : undefined;
    }
    return (0, types_secrets_js_1.coerceSecretRef)(value) ?? undefined;
}
function normalizeSilenceTimeoutMs(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
        return undefined;
    }
    return value;
}
function buildLegacyTalkProviderCompat(value) {
    const provider = {};
    for (const key of ["voiceId", "voiceAliases", "modelId", "outputFormat"]) {
        if (value[key] !== undefined) {
            provider[key] = value[key];
        }
    }
    const apiKey = normalizeTalkSecretInput(value.apiKey);
    if (apiKey !== undefined) {
        provider.apiKey = apiKey;
    }
    return Object.keys(provider).length > 0 ? provider : undefined;
}
function normalizeTalkProviderConfig(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const provider = {};
    for (const [key, raw] of Object.entries(value)) {
        if (raw === undefined) {
            continue;
        }
        if (key === "apiKey") {
            const normalized = normalizeTalkSecretInput(raw);
            if (normalized !== undefined) {
                provider.apiKey = normalized;
            }
            continue;
        }
        provider[key] = raw;
    }
    return Object.keys(provider).length > 0 ? provider : undefined;
}
function normalizeTalkProviders(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const providers = {};
    for (const [rawProviderId, providerConfig] of Object.entries(value)) {
        const providerId = (0, string_coerce_js_1.normalizeOptionalString)(rawProviderId);
        if (!providerId) {
            continue;
        }
        const normalizedProvider = normalizeTalkProviderConfig(providerConfig);
        if (!normalizedProvider) {
            continue;
        }
        providers[providerId] = {
            ...providers[providerId],
            ...normalizedProvider,
        };
    }
    return Object.keys(providers).length > 0 ? providers : undefined;
}
function activeProviderFromTalk(talk) {
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(talk.provider);
    const providers = talk.providers;
    if (provider) {
        if (providers && !(provider in providers)) {
            return undefined;
        }
        return provider;
    }
    const providerIds = providers ? Object.keys(providers) : [];
    return providerIds.length === 1 ? providerIds[0] : undefined;
}
function normalizeTalkSection(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const source = value;
    const normalized = {};
    if (typeof source.interruptOnSpeech === "boolean") {
        normalized.interruptOnSpeech = source.interruptOnSpeech;
    }
    const silenceTimeoutMs = normalizeSilenceTimeoutMs(source.silenceTimeoutMs);
    if (silenceTimeoutMs !== undefined) {
        normalized.silenceTimeoutMs = silenceTimeoutMs;
    }
    const providers = normalizeTalkProviders(source.providers);
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(source.provider);
    if (providers) {
        normalized.providers = providers;
    }
    if (provider) {
        normalized.provider = provider;
    }
    return Object.keys(normalized).length > 0 ? normalized : undefined;
}
function normalizeTalkConfig(config) {
    if (!config.talk) {
        return config;
    }
    const normalizedTalk = normalizeTalkSection(config.talk);
    if (!normalizedTalk) {
        return config;
    }
    return {
        ...config,
        talk: normalizedTalk,
    };
}
function resolveActiveTalkProviderConfig(talk) {
    const normalizedTalk = normalizeTalkSection(talk);
    if (!normalizedTalk) {
        return undefined;
    }
    const provider = activeProviderFromTalk(normalizedTalk);
    if (!provider) {
        return undefined;
    }
    return {
        provider,
        config: normalizedTalk.providers?.[provider] ?? {},
    };
}
function buildTalkConfigResponse(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const normalized = normalizeTalkSection(value);
    const legacyCompat = buildLegacyTalkProviderCompat(value);
    if (!normalized && !legacyCompat) {
        return undefined;
    }
    const payload = {};
    if (typeof normalized?.interruptOnSpeech === "boolean") {
        payload.interruptOnSpeech = normalized.interruptOnSpeech;
    }
    if (typeof normalized?.silenceTimeoutMs === "number") {
        payload.silenceTimeoutMs = normalized.silenceTimeoutMs;
    }
    if (normalized?.providers && Object.keys(normalized.providers).length > 0) {
        payload.providers = normalized.providers;
    }
    const resolved = resolveActiveTalkProviderConfig(normalized) ??
        (legacyCompat ? { provider: "elevenlabs", config: legacyCompat } : undefined);
    const activeProvider = (0, string_coerce_js_1.normalizeOptionalString)(normalized?.provider) ?? resolved?.provider;
    if (activeProvider) {
        payload.provider = activeProvider;
    }
    if (resolved) {
        payload.resolved = resolved;
    }
    return Object.keys(payload).length > 0 ? payload : undefined;
}
