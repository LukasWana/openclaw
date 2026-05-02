"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSuppressBuiltInModel = shouldSuppressBuiltInModel;
exports.buildSuppressedBuiltInModelError = buildSuppressedBuiltInModelError;
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_id_js_1 = require("./provider-id.js");
function resolveBuiltInModelSuppression(params) {
    const provider = (0, provider_id_js_1.normalizeProviderId)(params.provider ?? "");
    const modelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.id);
    if (!provider || !modelId) {
        return undefined;
    }
    return (0, provider_runtime_js_1.resolveProviderBuiltInModelSuppression)({
        ...(params.config ? { config: params.config } : {}),
        env: process.env,
        context: {
            ...(params.config ? { config: params.config } : {}),
            env: process.env,
            provider,
            modelId,
            ...(params.baseUrl ? { baseUrl: params.baseUrl } : {}),
        },
    });
}
function shouldSuppressBuiltInModel(params) {
    return resolveBuiltInModelSuppression(params)?.suppress ?? false;
}
function buildSuppressedBuiltInModelError(params) {
    return resolveBuiltInModelSuppression(params)?.errorMessage;
}
