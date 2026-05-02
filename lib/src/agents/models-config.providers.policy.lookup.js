"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderPluginLookupKey = resolveProviderPluginLookupKey;
const types_models_js_1 = require("../config/types.models.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const GENERIC_PROVIDER_APIS = new Set([
    "openai-completions",
    "openai-responses",
    "anthropic-messages",
    "google-generative-ai",
]);
function resolveProviderPluginLookupKey(providerKey, provider) {
    const api = (0, string_coerce_js_1.normalizeOptionalString)(provider?.api) ?? "";
    if (providerKey === "google-antigravity" ||
        providerKey === "google-vertex" ||
        api === "google-generative-ai") {
        return "google";
    }
    if (provider?.models?.some((model) => (0, string_coerce_js_1.normalizeOptionalString)(model.api) === "google-generative-ai")) {
        return "google";
    }
    if (api &&
        types_models_js_1.MODEL_APIS.includes(api) &&
        !GENERIC_PROVIDER_APIS.has(api)) {
        return api;
    }
    return providerKey;
}
