"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatProviderModelRef = formatProviderModelRef;
exports.resolveSelectedAndActiveModel = resolveSelectedAndActiveModel;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function formatProviderModelRef(providerRaw, modelRaw) {
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(providerRaw) ?? "";
    const model = (0, string_coerce_js_1.normalizeOptionalString)(modelRaw) ?? "";
    if (!provider) {
        return model;
    }
    if (!model) {
        return provider;
    }
    const prefix = `${provider}/`;
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model).startsWith((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(prefix))) {
        const normalizedModel = model.slice(prefix.length).trim();
        if (normalizedModel) {
            return `${provider}/${normalizedModel}`;
        }
    }
    return `${provider}/${model}`;
}
function normalizeModelWithinProvider(provider, modelRaw) {
    const model = (0, string_coerce_js_1.normalizeOptionalString)(modelRaw) ?? "";
    if (!provider || !model) {
        return model;
    }
    const prefix = `${provider}/`;
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model).startsWith((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(prefix))) {
        const withoutPrefix = model.slice(prefix.length).trim();
        if (withoutPrefix) {
            return withoutPrefix;
        }
    }
    return model;
}
function normalizeModelRef(rawModel, fallbackProvider, parseEmbeddedProvider = false) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(rawModel) ?? "";
    const slashIndex = parseEmbeddedProvider ? trimmed.indexOf("/") : -1;
    if (slashIndex > 0) {
        const provider = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.slice(0, slashIndex)) ?? "";
        const model = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.slice(slashIndex + 1)) ?? "";
        if (provider && model) {
            return {
                provider,
                model,
                label: `${provider}/${model}`,
            };
        }
    }
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(fallbackProvider) ?? "";
    const dedupedModel = normalizeModelWithinProvider(provider, trimmed);
    return {
        provider,
        model: dedupedModel || trimmed,
        label: provider ? formatProviderModelRef(provider, dedupedModel || trimmed) : trimmed,
    };
}
function resolveSelectedAndActiveModel(params) {
    const selected = normalizeModelRef(params.selectedModel, params.selectedProvider);
    const runtimeModel = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionEntry?.model);
    const runtimeProvider = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionEntry?.modelProvider);
    const active = runtimeModel
        ? normalizeModelRef(runtimeModel, runtimeProvider || selected.provider, !runtimeProvider)
        : selected;
    const activeDiffers = active.provider !== selected.provider || active.model !== selected.model;
    return {
        selected,
        active,
        activeDiffers,
    };
}
