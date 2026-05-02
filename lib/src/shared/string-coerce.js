"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readStringValue = readStringValue;
exports.normalizeNullableString = normalizeNullableString;
exports.normalizeOptionalString = normalizeOptionalString;
exports.normalizeStringifiedOptionalString = normalizeStringifiedOptionalString;
exports.normalizeOptionalLowercaseString = normalizeOptionalLowercaseString;
exports.normalizeLowercaseStringOrEmpty = normalizeLowercaseStringOrEmpty;
exports.lowercasePreservingWhitespace = lowercasePreservingWhitespace;
exports.localeLowercasePreservingWhitespace = localeLowercasePreservingWhitespace;
exports.resolvePrimaryStringValue = resolvePrimaryStringValue;
exports.normalizeOptionalThreadValue = normalizeOptionalThreadValue;
exports.normalizeOptionalStringifiedId = normalizeOptionalStringifiedId;
exports.hasNonEmptyString = hasNonEmptyString;
function readStringValue(value) {
    return typeof value === "string" ? value : undefined;
}
function normalizeNullableString(value) {
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}
function normalizeOptionalString(value) {
    return normalizeNullableString(value) ?? undefined;
}
function normalizeStringifiedOptionalString(value) {
    if (typeof value === "string") {
        return normalizeOptionalString(value);
    }
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
        return normalizeOptionalString(String(value));
    }
    return undefined;
}
function normalizeOptionalLowercaseString(value) {
    return normalizeOptionalString(value)?.toLowerCase();
}
function normalizeLowercaseStringOrEmpty(value) {
    return normalizeOptionalLowercaseString(value) ?? "";
}
function lowercasePreservingWhitespace(value) {
    return value.toLowerCase();
}
function localeLowercasePreservingWhitespace(value) {
    return value.toLocaleLowerCase();
}
function resolvePrimaryStringValue(value) {
    if (typeof value === "string") {
        return normalizeOptionalString(value);
    }
    if (!value || typeof value !== "object") {
        return undefined;
    }
    return normalizeOptionalString(value.primary);
}
function normalizeOptionalThreadValue(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? Math.trunc(value) : undefined;
    }
    return normalizeOptionalString(value);
}
function normalizeOptionalStringifiedId(value) {
    const normalized = normalizeOptionalThreadValue(value);
    return normalized == null ? undefined : String(normalized);
}
function hasNonEmptyString(value) {
    return normalizeOptionalString(value) !== undefined;
}
