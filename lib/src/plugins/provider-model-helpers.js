"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchesExactOrPrefix = matchesExactOrPrefix;
exports.cloneFirstTemplateModel = cloneFirstTemplateModel;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_model_compat_js_1 = require("./provider-model-compat.js");
function matchesExactOrPrefix(id, values) {
    const normalizedId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(id);
    return values.some((value) => {
        const normalizedValue = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
        return normalizedId === normalizedValue || normalizedId.startsWith(normalizedValue);
    });
}
function cloneFirstTemplateModel(params) {
    const trimmedModelId = params.modelId.trim();
    for (const templateId of [...new Set(params.templateIds)].filter(Boolean)) {
        const template = params.ctx.modelRegistry.find(params.providerId, templateId);
        if (!template) {
            continue;
        }
        return (0, provider_model_compat_js_1.normalizeModelCompat)({
            ...template,
            id: trimmedModelId,
            name: trimmedModelId,
            ...params.patch,
        });
    }
    return undefined;
}
