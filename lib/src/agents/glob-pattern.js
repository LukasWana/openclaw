"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.compileGlobPattern = compileGlobPattern;
exports.compileGlobPatterns = compileGlobPatterns;
exports.matchesAnyGlobPattern = matchesAnyGlobPattern;
function escapeRegex(value) {
    // Standard "escape string for regex literal" pattern.
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function compileGlobPattern(params) {
    const normalized = params.normalize(params.raw);
    if (!normalized) {
        return { kind: "exact", value: "" };
    }
    if (normalized === "*") {
        return { kind: "all" };
    }
    if (!normalized.includes("*")) {
        return { kind: "exact", value: normalized };
    }
    return {
        kind: "regex",
        value: new RegExp(`^${escapeRegex(normalized).replaceAll("\\*", ".*")}$`),
    };
}
function compileGlobPatterns(params) {
    if (!Array.isArray(params.raw)) {
        return [];
    }
    return params.raw
        .map((raw) => compileGlobPattern({ raw, normalize: params.normalize }))
        .filter((pattern) => pattern.kind !== "exact" || pattern.value);
}
function matchesAnyGlobPattern(value, patterns) {
    for (const pattern of patterns) {
        if (pattern.kind === "all") {
            return true;
        }
        if (pattern.kind === "exact" && value === pattern.value) {
            return true;
        }
        if (pattern.kind === "regex" && pattern.value.test(value)) {
            return true;
        }
    }
    return false;
}
