"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderMatch = resolveProviderMatch;
exports.pickAuthMethod = pickAuthMethod;
exports.mergeConfigPatch = mergeConfigPatch;
exports.applyProviderAuthConfigPatch = applyProviderAuthConfigPatch;
exports.applyDefaultModel = applyDefaultModel;
const model_selection_js_1 = require("../agents/model-selection.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveProviderMatch(providers, rawProvider) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(rawProvider);
    if (!raw) {
        return null;
    }
    const normalized = (0, model_selection_js_1.normalizeProviderId)(raw);
    return (providers.find((provider) => (0, model_selection_js_1.normalizeProviderId)(provider.id) === normalized) ??
        providers.find((provider) => provider.aliases?.some((alias) => (0, model_selection_js_1.normalizeProviderId)(alias) === normalized) ?? false) ??
        null);
}
function pickAuthMethod(provider, rawMethod) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(rawMethod);
    if (!raw) {
        return null;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    return (provider.auth.find((method) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(method.id) === normalized) ??
        provider.auth.find((method) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(method.label) === normalized) ??
        null);
}
function isPlainRecord(value) {
    return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function mergeConfigPatch(base, patch) {
    if (!isPlainRecord(base) || !isPlainRecord(patch)) {
        return patch;
    }
    const next = { ...base };
    for (const [key, value] of Object.entries(patch)) {
        const existing = next[key];
        if (isPlainRecord(existing) && isPlainRecord(value)) {
            next[key] = mergeConfigPatch(existing, value);
        }
        else {
            next[key] = value;
        }
    }
    return next;
}
function applyProviderAuthConfigPatch(cfg, patch) {
    const merged = mergeConfigPatch(cfg, patch);
    if (!isPlainRecord(patch)) {
        return merged;
    }
    const patchModels = patch.agents?.defaults
        ?.models;
    if (!isPlainRecord(patchModels)) {
        return merged;
    }
    return {
        ...merged,
        agents: {
            ...merged.agents,
            defaults: {
                ...merged.agents?.defaults,
                // Provider auth migrations can intentionally replace the exact allowlist.
                models: patchModels,
            },
        },
    };
}
function applyDefaultModel(cfg, model) {
    const models = { ...cfg.agents?.defaults?.models };
    models[model] = models[model] ?? {};
    const existingModel = cfg.agents?.defaults?.model;
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...cfg.agents?.defaults,
                models,
                model: {
                    ...(existingModel && typeof existingModel === "object" && "fallbacks" in existingModel
                        ? { fallbacks: existingModel.fallbacks }
                        : undefined),
                    primary: model,
                },
            },
        },
    };
}
