"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasMediaNormalizationEntry = hasMediaNormalizationEntry;
exports.resolveCapabilityModelCandidates = resolveCapabilityModelCandidates;
exports.deriveAspectRatioFromSize = deriveAspectRatioFromSize;
exports.resolveClosestAspectRatio = resolveClosestAspectRatio;
exports.resolveClosestSize = resolveClosestSize;
exports.resolveClosestResolution = resolveClosestResolution;
exports.normalizeDurationToClosestMax = normalizeDurationToClosestMax;
exports.buildMediaGenerationNormalizationMetadata = buildMediaGenerationNormalizationMetadata;
exports.throwCapabilityGenerationFailure = throwCapabilityGenerationFailure;
exports.buildNoCapabilityModelConfiguredMessage = buildNoCapabilityModelConfiguredMessage;
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const auth_profiles_js_2 = require("../agents/auth-profiles.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_auth_env_js_1 = require("../agents/model-auth-env.js");
const model_input_js_1 = require("../config/model-input.js");
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function hasMediaNormalizationEntry(entry) {
    return Boolean(entry &&
        (entry.requested !== undefined ||
            entry.applied !== undefined ||
            entry.derivedFrom !== undefined ||
            (entry.supportedValues?.length ?? 0) > 0));
}
const IMAGE_RESOLUTION_ORDER = ["1K", "2K", "4K"];
function resolveCurrentDefaultProviderId(cfg) {
    const configured = (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg?.agents?.defaults?.model);
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(configured);
    if (!trimmed) {
        return defaults_js_1.DEFAULT_PROVIDER;
    }
    const slash = trimmed.indexOf("/");
    if (slash <= 0) {
        return defaults_js_1.DEFAULT_PROVIDER;
    }
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.slice(0, slash));
    return provider || defaults_js_1.DEFAULT_PROVIDER;
}
function isCapabilityProviderConfigured(params) {
    if (params.provider.isConfigured) {
        return params.provider.isConfigured({
            cfg: params.cfg,
            agentDir: params.agentDir,
        });
    }
    if ((0, model_auth_env_js_1.resolveEnvApiKey)(params.provider.id)?.apiKey) {
        return true;
    }
    const agentDir = (0, string_coerce_js_1.normalizeOptionalString)(params.agentDir);
    if (!agentDir) {
        return false;
    }
    const store = (0, auth_profiles_js_2.ensureAuthProfileStore)(agentDir, {
        allowKeychainPrompt: false,
    });
    return (0, auth_profiles_js_1.listProfilesForProvider)(store, params.provider.id).length > 0;
}
function resolveAutoCapabilityFallbackRefs(params) {
    const providerDefaults = new Map();
    for (const provider of params.listProviders(params.cfg)) {
        const providerId = (0, string_coerce_js_1.normalizeOptionalString)(provider.id);
        const modelId = (0, string_coerce_js_1.normalizeOptionalString)(provider.defaultModel);
        if (!providerId ||
            !modelId ||
            providerDefaults.has(providerId) ||
            !isCapabilityProviderConfigured({
                provider,
                cfg: params.cfg,
                agentDir: params.agentDir,
            })) {
            continue;
        }
        providerDefaults.set(providerId, `${providerId}/${modelId}`);
    }
    const defaultProvider = resolveCurrentDefaultProviderId(params.cfg);
    const orderedProviders = [
        defaultProvider,
        ...[...providerDefaults.keys()]
            .filter((providerId) => providerId !== defaultProvider)
            .toSorted(),
    ];
    return orderedProviders.flatMap((providerId) => {
        const ref = providerDefaults.get(providerId);
        return ref ? [ref] : [];
    });
}
function resolveCapabilityModelCandidates(params) {
    const candidates = [];
    const seen = new Set();
    const add = (raw) => {
        const parsed = params.parseModelRef(raw);
        if (!parsed) {
            return;
        }
        const key = `${parsed.provider}/${parsed.model}`;
        if (seen.has(key)) {
            return;
        }
        seen.add(key);
        candidates.push(parsed);
    };
    add(params.modelOverride);
    add((0, model_input_js_1.resolveAgentModelPrimaryValue)(params.modelConfig));
    for (const fallback of (0, model_input_js_1.resolveAgentModelFallbackValues)(params.modelConfig)) {
        add(fallback);
    }
    const autoProviderFallbackEnabled = params.autoProviderFallback ??
        params.cfg.agents?.defaults?.mediaGenerationAutoProviderFallback !== false;
    if (autoProviderFallbackEnabled && params.listProviders) {
        for (const candidate of resolveAutoCapabilityFallbackRefs({
            cfg: params.cfg,
            agentDir: params.agentDir,
            listProviders: params.listProviders,
        })) {
            add(candidate);
        }
    }
    return candidates;
}
function normalizeSupportedValues(values) {
    return (values ?? []).flatMap((entry) => {
        const normalized = (0, string_coerce_js_1.normalizeOptionalString)(entry);
        return normalized ? [entry] : [];
    });
}
function compareScores(next, best) {
    if (!best) {
        return true;
    }
    if (next.primary !== best.primary) {
        return next.primary < best.primary;
    }
    if (next.secondary !== best.secondary) {
        return next.secondary < best.secondary;
    }
    return next.tertiary.localeCompare(best.tertiary) < 0;
}
function parseAspectRatioValue(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!trimmed) {
        return null;
    }
    const match = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(trimmed);
    if (!match) {
        return null;
    }
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return null;
    }
    return {
        width,
        height,
        value: width / height,
    };
}
function parseSizeValue(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!trimmed) {
        return null;
    }
    const match = /^(\d+)\s*x\s*(\d+)$/i.exec(trimmed);
    if (!match) {
        return null;
    }
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return null;
    }
    return {
        width,
        height,
        aspectRatio: width / height,
        area: width * height,
    };
}
function greatestCommonDivisor(a, b) {
    let left = Math.abs(a);
    let right = Math.abs(b);
    while (right !== 0) {
        const next = left % right;
        left = right;
        right = next;
    }
    return left || 1;
}
function deriveAspectRatioFromSize(size) {
    const parsed = parseSizeValue(size);
    if (!parsed) {
        return undefined;
    }
    const divisor = greatestCommonDivisor(parsed.width, parsed.height);
    return `${parsed.width / divisor}:${parsed.height / divisor}`;
}
function resolveClosestAspectRatio(params) {
    const supported = normalizeSupportedValues(params.supportedAspectRatios);
    if (supported.length === 0) {
        return params.requestedAspectRatio ?? deriveAspectRatioFromSize(params.requestedSize);
    }
    if (params.requestedAspectRatio && supported.includes(params.requestedAspectRatio)) {
        return params.requestedAspectRatio;
    }
    const requested = parseAspectRatioValue(params.requestedAspectRatio) ??
        parseAspectRatioValue(deriveAspectRatioFromSize(params.requestedSize));
    if (!requested) {
        return undefined;
    }
    let bestValue;
    let bestScore = null;
    for (const candidate of supported) {
        const parsed = parseAspectRatioValue(candidate);
        if (!parsed) {
            continue;
        }
        const score = {
            primary: Math.abs(Math.log(parsed.value / requested.value)),
            secondary: Math.abs(parsed.width * requested.height - requested.width * parsed.height),
            tertiary: candidate,
        };
        if (compareScores(score, bestScore)) {
            bestValue = candidate;
            bestScore = score;
        }
    }
    return bestValue;
}
function resolveClosestSize(params) {
    const supported = normalizeSupportedValues(params.supportedSizes);
    if (supported.length === 0) {
        return params.requestedSize;
    }
    if (params.requestedSize && supported.includes(params.requestedSize)) {
        return params.requestedSize;
    }
    const requested = parseSizeValue(params.requestedSize);
    const requestedAspectRatio = parseAspectRatioValue(params.requestedAspectRatio);
    if (!requested && !requestedAspectRatio) {
        return undefined;
    }
    let bestValue;
    let bestScore = null;
    for (const candidate of supported) {
        const parsed = parseSizeValue(candidate);
        if (!parsed) {
            continue;
        }
        const score = {
            primary: Math.abs(Math.log(parsed.aspectRatio / (requested?.aspectRatio ?? requestedAspectRatio.value))),
            secondary: requested ? Math.abs(Math.log(parsed.area / requested.area)) : parsed.area,
            tertiary: candidate,
        };
        if (compareScores(score, bestScore)) {
            bestValue = candidate;
            bestScore = score;
        }
    }
    return bestValue;
}
function resolveClosestResolution(params) {
    const supported = normalizeSupportedValues(params.supportedResolutions);
    if (supported.length === 0) {
        return params.requestedResolution;
    }
    if (params.requestedResolution && supported.includes(params.requestedResolution)) {
        return params.requestedResolution;
    }
    const order = params.order ?? IMAGE_RESOLUTION_ORDER;
    const requestedIndex = params.requestedResolution
        ? order.indexOf(params.requestedResolution)
        : -1;
    if (requestedIndex < 0) {
        return undefined;
    }
    let bestValue;
    let bestScore = null;
    for (const candidate of supported) {
        const candidateIndex = order.indexOf(candidate);
        if (candidateIndex < 0) {
            continue;
        }
        const score = {
            primary: Math.abs(candidateIndex - requestedIndex),
            secondary: candidateIndex,
            tertiary: candidate,
        };
        if (compareScores(score, bestScore)) {
            bestValue = candidate;
            bestScore = score;
        }
    }
    return bestValue;
}
function normalizeDurationToClosestMax(durationSeconds, maxDurationSeconds) {
    if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds)) {
        return undefined;
    }
    const rounded = Math.max(1, Math.round(durationSeconds));
    if (typeof maxDurationSeconds !== "number" ||
        !Number.isFinite(maxDurationSeconds) ||
        maxDurationSeconds <= 0) {
        return rounded;
    }
    return Math.min(rounded, Math.max(1, Math.round(maxDurationSeconds)));
}
function buildMediaGenerationNormalizationMetadata(params) {
    const metadata = {};
    const { normalization } = params;
    if (normalization?.size?.requested !== undefined && normalization.size.applied !== undefined) {
        metadata.requestedSize = normalization.size.requested;
        metadata.normalizedSize = normalization.size.applied;
    }
    if (normalization?.aspectRatio?.applied !== undefined) {
        if (normalization.aspectRatio.requested !== undefined) {
            metadata.requestedAspectRatio = normalization.aspectRatio.requested;
        }
        metadata.normalizedAspectRatio = normalization.aspectRatio.applied;
        if (normalization.aspectRatio.derivedFrom === "size" &&
            params.requestedSizeForDerivedAspectRatio) {
            metadata.requestedSize = params.requestedSizeForDerivedAspectRatio;
            metadata.aspectRatioDerivedFromSize = deriveAspectRatioFromSize(params.requestedSizeForDerivedAspectRatio);
        }
    }
    if (normalization?.resolution?.requested !== undefined &&
        normalization.resolution.applied !== undefined) {
        metadata.requestedResolution = normalization.resolution.requested;
        metadata.normalizedResolution = normalization.resolution.applied;
    }
    if (normalization?.durationSeconds?.requested !== undefined &&
        normalization.durationSeconds.applied !== undefined) {
        metadata.requestedDurationSeconds = normalization.durationSeconds.requested;
        metadata.normalizedDurationSeconds = normalization.durationSeconds.applied;
        if (params.includeSupportedDurationSeconds &&
            normalization.durationSeconds.supportedValues?.length) {
            metadata.supportedDurationSeconds = normalization.durationSeconds.supportedValues;
        }
    }
    return metadata;
}
function throwCapabilityGenerationFailure(params) {
    if (params.attempts.length <= 1 && params.lastError) {
        throw params.lastError;
    }
    const summary = params.attempts.length > 0
        ? params.attempts
            .map((attempt) => `${attempt.provider}/${attempt.model}: ${attempt.error}`)
            .join(" | ")
        : "unknown";
    throw new Error(`All ${params.capabilityLabel} models failed (${params.attempts.length}): ${summary}`, {
        cause: params.lastError instanceof Error ? params.lastError : undefined,
    });
}
function buildNoCapabilityModelConfiguredMessage(params) {
    const sampleModel = params.providers.find((provider) => (0, string_coerce_js_1.normalizeOptionalString)(provider.id) && (0, string_coerce_js_1.normalizeOptionalString)(provider.defaultModel));
    const sampleRef = sampleModel
        ? `${sampleModel.id}/${sampleModel.defaultModel}`
        : (params.fallbackSampleRef ?? "<provider>/<model>");
    const authHints = params.providers
        .flatMap((provider) => {
        const envVars = (0, provider_env_vars_js_1.getProviderEnvVars)(provider.id);
        if (envVars.length === 0) {
            return [];
        }
        return [`${provider.id}: ${envVars.join(" / ")}`];
    })
        .slice(0, 3);
    return [
        `No ${params.capabilityLabel} model configured. Set agents.defaults.${params.modelConfigKey}.primary to a provider/model like "${sampleRef}".`,
        authHints.length > 0
            ? `If you want a specific provider, also configure that provider's auth/API key first (${authHints.join("; ")}).`
            : "If you want a specific provider, also configure that provider's auth/API key first.",
    ].join(" ");
}
