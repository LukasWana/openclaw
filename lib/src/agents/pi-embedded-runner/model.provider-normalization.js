"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeResolvedProviderModel = normalizeResolvedProviderModel;
const provider_model_compat_js_1 = require("../../plugins/provider-model-compat.js");
function normalizeResolvedProviderModel(params) {
    return (0, provider_model_compat_js_1.normalizeModelCompat)(params.model);
}
