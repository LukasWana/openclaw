"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentModelPrimaryValue = resolveAgentModelPrimaryValue;
exports.resolveAgentModelFallbackValues = resolveAgentModelFallbackValues;
exports.toAgentModelListLike = toAgentModelListLike;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveAgentModelPrimaryValue(model) {
    return (0, string_coerce_js_1.resolvePrimaryStringValue)(model);
}
function resolveAgentModelFallbackValues(model) {
    if (!model || typeof model !== "object") {
        return [];
    }
    return Array.isArray(model.fallbacks) ? model.fallbacks : [];
}
function toAgentModelListLike(model) {
    if (typeof model === "string") {
        const primary = (0, string_coerce_js_1.normalizeOptionalString)(model);
        return primary ? { primary } : undefined;
    }
    if (!model || typeof model !== "object") {
        return undefined;
    }
    return model;
}
