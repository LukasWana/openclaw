"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviderIdForAuth = exports.normalizeProviderId = exports.findNormalizedProviderValue = exports.findNormalizedProviderKey = void 0;
exports.modelKey = modelKey;
exports.legacyModelKey = legacyModelKey;
exports.normalizeModelRef = normalizeModelRef;
exports.parseModelRef = parseModelRef;
const model_ref_shared_js_1 = require("./model-ref-shared.js");
const provider_id_js_1 = require("./provider-id.js");
Object.defineProperty(exports, "findNormalizedProviderKey", { enumerable: true, get: function () { return provider_id_js_1.findNormalizedProviderKey; } });
Object.defineProperty(exports, "findNormalizedProviderValue", { enumerable: true, get: function () { return provider_id_js_1.findNormalizedProviderValue; } });
Object.defineProperty(exports, "normalizeProviderId", { enumerable: true, get: function () { return provider_id_js_1.normalizeProviderId; } });
Object.defineProperty(exports, "normalizeProviderIdForAuth", { enumerable: true, get: function () { return provider_id_js_1.normalizeProviderIdForAuth; } });
const provider_model_normalization_runtime_js_1 = require("./provider-model-normalization.runtime.js");
function modelKey(provider, model) {
    return (0, model_ref_shared_js_1.modelKey)(provider, model);
}
function legacyModelKey(provider, model) {
    const providerId = provider.trim();
    const modelId = model.trim();
    if (!providerId || !modelId) {
        return null;
    }
    const rawKey = `${providerId}/${modelId}`;
    const canonicalKey = modelKey(providerId, modelId);
    return rawKey === canonicalKey ? null : rawKey;
}
function normalizeProviderModelId(provider, model, options) {
    const staticModelId = (0, model_ref_shared_js_1.normalizeStaticProviderModelId)(provider, model);
    if (options?.allowPluginNormalization === false) {
        return staticModelId;
    }
    return ((0, provider_model_normalization_runtime_js_1.normalizeProviderModelIdWithRuntime)({
        provider,
        context: {
            provider,
            modelId: staticModelId,
        },
    }) ?? staticModelId);
}
function normalizeModelRef(provider, model, options) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(provider);
    const normalizedModel = normalizeProviderModelId(normalizedProvider, model.trim(), options);
    return { provider: normalizedProvider, model: normalizedModel };
}
function parseModelRef(raw, defaultProvider, options) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    const slash = trimmed.indexOf("/");
    if (slash === -1) {
        return normalizeModelRef(defaultProvider, trimmed, options);
    }
    const providerRaw = trimmed.slice(0, slash).trim();
    const model = trimmed.slice(slash + 1).trim();
    if (!providerRaw || !model) {
        return null;
    }
    return normalizeModelRef(providerRaw, model, options);
}
