"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeFingerprint = normalizeFingerprint;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeFingerprint(input) {
    const trimmed = input.trim();
    const withoutPrefix = trimmed.replace(/^sha-?256\s*:?\s*/i, "");
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(withoutPrefix.replace(/[^a-fA-F0-9]/g, ""));
}
