"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeStringEntries = normalizeStringEntries;
exports.normalizeStringEntriesLower = normalizeStringEntriesLower;
exports.normalizeTrimmedStringList = normalizeTrimmedStringList;
exports.normalizeOptionalTrimmedStringList = normalizeOptionalTrimmedStringList;
exports.normalizeArrayBackedTrimmedStringList = normalizeArrayBackedTrimmedStringList;
exports.normalizeSingleOrTrimmedStringList = normalizeSingleOrTrimmedStringList;
exports.normalizeCsvOrLooseStringList = normalizeCsvOrLooseStringList;
exports.normalizeHyphenSlug = normalizeHyphenSlug;
exports.normalizeAtHashSlug = normalizeAtHashSlug;
const string_coerce_js_1 = require("./string-coerce.js");
function normalizeStringEntries(list) {
    return (list ?? []).map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(String(entry)) ?? "").filter(Boolean);
}
function normalizeStringEntriesLower(list) {
    return normalizeStringEntries(list).map((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry) ?? "");
}
function normalizeTrimmedStringList(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((entry) => {
        const normalized = (0, string_coerce_js_1.normalizeOptionalString)(entry);
        return normalized ? [normalized] : [];
    });
}
function normalizeOptionalTrimmedStringList(value) {
    const normalized = normalizeTrimmedStringList(value);
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeArrayBackedTrimmedStringList(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    return normalizeTrimmedStringList(value);
}
function normalizeSingleOrTrimmedStringList(value) {
    if (Array.isArray(value)) {
        return normalizeTrimmedStringList(value);
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(value);
    return normalized ? [normalized] : [];
}
function normalizeCsvOrLooseStringList(value) {
    if (Array.isArray(value)) {
        return normalizeStringEntries(value);
    }
    if (typeof value === "string") {
        return value
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
    }
    return [];
}
function normalizeHyphenSlug(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw) ?? "";
    if (!trimmed) {
        return "";
    }
    const dashed = trimmed.replace(/\s+/g, "-");
    const cleaned = dashed.replace(/[^a-z0-9#@._+-]+/g, "-");
    return cleaned.replace(/-{2,}/g, "-").replace(/^[-.]+|[-.]+$/g, "");
}
function normalizeAtHashSlug(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw) ?? "";
    if (!trimmed) {
        return "";
    }
    const withoutPrefix = trimmed.replace(/^[@#]+/, "");
    const dashed = withoutPrefix.replace(/[\s_]+/g, "-");
    const cleaned = dashed.replace(/[^a-z0-9-]+/g, "-");
    return cleaned.replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
}
