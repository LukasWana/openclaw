"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseGenerationModelRef = parseGenerationModelRef;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function parseGenerationModelRef(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!trimmed) {
        return null;
    }
    const slashIndex = trimmed.indexOf("/");
    if (slashIndex <= 0 || slashIndex === trimmed.length - 1) {
        return null;
    }
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.slice(0, slashIndex));
    const model = (0, string_coerce_js_1.normalizeOptionalString)(trimmed.slice(slashIndex + 1));
    if (!provider || !model) {
        return null;
    }
    return { provider, model };
}
