"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizePackageTagInput = normalizePackageTagInput;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizePackageTagInput(value, packageNames) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return null;
    }
    for (const packageName of packageNames) {
        if (trimmed === packageName) {
            return null;
        }
        const prefix = `${packageName}@`;
        if (trimmed.startsWith(prefix)) {
            const tag = trimmed.slice(prefix.length).trim();
            return tag ? tag : null;
        }
    }
    return trimmed;
}
