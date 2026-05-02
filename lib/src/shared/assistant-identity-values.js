"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.coerceIdentityValue = coerceIdentityValue;
const string_coerce_js_1 = require("./string-coerce.js");
function coerceIdentityValue(value, maxLength) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.length <= maxLength) {
        return trimmed;
    }
    return trimmed.slice(0, maxLength);
}
