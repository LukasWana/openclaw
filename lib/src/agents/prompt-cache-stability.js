"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeStructuredPromptSection = normalizeStructuredPromptSection;
exports.normalizePromptCapabilityIds = normalizePromptCapabilityIds;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeStructuredPromptSection(text) {
    return text
        .replace(/\r\n?/g, "\n")
        .replace(/[ \t]+$/gm, "")
        .trim();
}
function normalizePromptCapabilityIds(capabilities) {
    const seen = new Set();
    const normalized = [];
    for (const capability of capabilities) {
        const value = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizeStructuredPromptSection(capability));
        if (!value || seen.has(value)) {
            continue;
        }
        seen.add(value);
        normalized.push(value);
    }
    return normalized.toSorted((left, right) => left.localeCompare(right));
}
