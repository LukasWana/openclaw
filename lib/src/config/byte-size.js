"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseNonNegativeByteSize = parseNonNegativeByteSize;
exports.isValidNonNegativeByteSizeString = isValidNonNegativeByteSizeString;
const parse_bytes_js_1 = require("../cli/parse-bytes.js");
/**
 * Parse an optional byte-size value from config.
 * Accepts non-negative numbers or strings like "2mb".
 */
function parseNonNegativeByteSize(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        const int = Math.floor(value);
        return int >= 0 ? int : null;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            return null;
        }
        try {
            const bytes = (0, parse_bytes_js_1.parseByteSize)(trimmed, { defaultUnit: "b" });
            return bytes >= 0 ? bytes : null;
        }
        catch {
            return null;
        }
    }
    return null;
}
function isValidNonNegativeByteSizeString(value) {
    return parseNonNegativeByteSize(value) !== null;
}
