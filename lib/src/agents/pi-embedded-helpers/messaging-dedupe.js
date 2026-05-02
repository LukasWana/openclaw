"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTextForComparison = normalizeTextForComparison;
exports.isMessagingToolDuplicateNormalized = isMessagingToolDuplicateNormalized;
exports.isMessagingToolDuplicate = isMessagingToolDuplicate;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const MIN_DUPLICATE_TEXT_LENGTH = 10;
/**
 * Normalize text for duplicate comparison.
 * - Trims whitespace
 * - Lowercases
 * - Strips emoji (Emoji_Presentation and Extended_Pictographic)
 * - Collapses multiple spaces to single space
 */
function normalizeTextForComparison(text) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(text)
        .replace(/\p{Emoji_Presentation}|\p{Extended_Pictographic}/gu, "")
        .replace(/\s+/g, " ")
        .trim();
}
function isMessagingToolDuplicateNormalized(normalized, normalizedSentTexts) {
    if (normalizedSentTexts.length === 0) {
        return false;
    }
    if (!normalized || normalized.length < MIN_DUPLICATE_TEXT_LENGTH) {
        return false;
    }
    return normalizedSentTexts.some((normalizedSent) => {
        if (!normalizedSent || normalizedSent.length < MIN_DUPLICATE_TEXT_LENGTH) {
            return false;
        }
        return normalized.includes(normalizedSent) || normalizedSent.includes(normalized);
    });
}
function isMessagingToolDuplicate(text, sentTexts) {
    if (sentTexts.length === 0) {
        return false;
    }
    const normalized = normalizeTextForComparison(text);
    if (!normalized || normalized.length < MIN_DUPLICATE_TEXT_LENGTH) {
        return false;
    }
    return isMessagingToolDuplicateNormalized(normalized, sentTexts.map(normalizeTextForComparison));
}
