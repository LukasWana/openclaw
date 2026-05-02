"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOL_NAME_SEPARATOR = void 0;
exports.sanitizeServerName = sanitizeServerName;
exports.sanitizeToolName = sanitizeToolName;
exports.normalizeReservedToolNames = normalizeReservedToolNames;
exports.buildSafeToolName = buildSafeToolName;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const TOOL_NAME_SAFE_RE = /[^A-Za-z0-9_-]/g;
exports.TOOL_NAME_SEPARATOR = "__";
const TOOL_NAME_MAX_PREFIX = 30;
const TOOL_NAME_MAX_TOTAL = 64;
function sanitizeToolFragment(raw, fallback, maxChars) {
    const cleaned = raw.trim().replace(TOOL_NAME_SAFE_RE, "-");
    const normalized = cleaned || fallback;
    if (!maxChars) {
        return normalized;
    }
    return normalized.length > maxChars ? normalized.slice(0, maxChars) : normalized;
}
function sanitizeServerName(raw, usedNames) {
    const base = sanitizeToolFragment(raw, "mcp", TOOL_NAME_MAX_PREFIX);
    let candidate = base;
    let n = 2;
    while (usedNames.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(candidate))) {
        const suffix = `-${n}`;
        candidate = `${base.slice(0, Math.max(1, TOOL_NAME_MAX_PREFIX - suffix.length))}${suffix}`;
        n += 1;
    }
    usedNames.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(candidate));
    return candidate;
}
function sanitizeToolName(raw) {
    return sanitizeToolFragment(raw, "tool");
}
function normalizeReservedToolNames(names) {
    return new Set(Array.from(names ?? [], (name) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(name)).filter((name) => Boolean(name)));
}
function buildSafeToolName(params) {
    const cleanedToolName = sanitizeToolName(params.toolName);
    const maxToolChars = Math.max(1, TOOL_NAME_MAX_TOTAL - params.serverName.length - exports.TOOL_NAME_SEPARATOR.length);
    const truncatedToolName = cleanedToolName.slice(0, maxToolChars);
    let candidateToolName = truncatedToolName || "tool";
    let candidate = `${params.serverName}${exports.TOOL_NAME_SEPARATOR}${candidateToolName}`;
    let n = 2;
    while (params.reservedNames.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(candidate))) {
        const suffix = `-${n}`;
        candidateToolName = `${(truncatedToolName || "tool").slice(0, Math.max(1, maxToolChars - suffix.length))}${suffix}`;
        candidate = `${params.serverName}${exports.TOOL_NAME_SEPARATOR}${candidateToolName}`;
        n += 1;
    }
    return candidate;
}
