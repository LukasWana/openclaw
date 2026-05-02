"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveThinkingDefault = resolveThinkingDefault;
const thinking_shared_js_1 = require("../auto-reply/thinking.shared.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const model_selection_normalize_js_1 = require("./model-selection-normalize.js");
const model_selection_resolve_js_1 = require("./model-selection-resolve.js");
function resolveThinkingDefault(params) {
    const normalizedProvider = (0, model_selection_normalize_js_1.normalizeProviderId)(params.provider);
    const normalizedModel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.model).replace(/\./g, "-");
    const catalogCandidate = Array.isArray(params.catalog)
        ? params.catalog.find((entry) => entry.provider === params.provider && entry.id === params.model)
        : undefined;
    const configuredModels = params.cfg.agents?.defaults?.models;
    const canonicalKey = (0, model_selection_normalize_js_1.modelKey)(params.provider, params.model);
    const legacyKey = (0, model_selection_normalize_js_1.legacyModelKey)(params.provider, params.model);
    const normalizedCanonicalKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(canonicalKey);
    const normalizedLegacyKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(legacyKey);
    const primarySelection = (0, model_selection_resolve_js_1.normalizeModelSelection)(params.cfg.agents?.defaults?.model);
    const normalizedPrimarySelection = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(primarySelection);
    const explicitModelConfigured = (configuredModels ? canonicalKey in configuredModels : false) ||
        Boolean(legacyKey && configuredModels && legacyKey in configuredModels) ||
        normalizedPrimarySelection === normalizedCanonicalKey ||
        Boolean(normalizedLegacyKey && normalizedPrimarySelection === normalizedLegacyKey) ||
        normalizedPrimarySelection === (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.model);
    const perModelThinking = configuredModels?.[canonicalKey]?.params?.thinking ??
        (legacyKey ? configuredModels?.[legacyKey]?.params?.thinking : undefined);
    if (perModelThinking === "off" ||
        perModelThinking === "minimal" ||
        perModelThinking === "low" ||
        perModelThinking === "medium" ||
        perModelThinking === "high" ||
        perModelThinking === "xhigh" ||
        perModelThinking === "adaptive") {
        return perModelThinking;
    }
    const configured = params.cfg.agents?.defaults?.thinkingDefault;
    if (configured) {
        return configured;
    }
    if (normalizedProvider === "anthropic" &&
        (normalizedModel.startsWith("claude-opus-4-7") || normalizedModel.startsWith("claude-opus-4.7"))) {
        return "off";
    }
    if (normalizedProvider === "anthropic" &&
        explicitModelConfigured &&
        typeof catalogCandidate?.name === "string" &&
        /4\.6\b/.test(catalogCandidate.name) &&
        (normalizedModel.startsWith("claude-opus-4-6") ||
            normalizedModel.startsWith("claude-sonnet-4-6"))) {
        return "adaptive";
    }
    return (0, thinking_shared_js_1.resolveThinkingDefaultForModel)({
        provider: params.provider,
        model: params.model,
        catalog: params.catalog,
    });
}
