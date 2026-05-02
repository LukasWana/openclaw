"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergeDmAllowFromSources = mergeDmAllowFromSources;
exports.resolveGroupAllowFromSources = resolveGroupAllowFromSources;
exports.firstDefined = firstDefined;
exports.isSenderIdAllowed = isSenderIdAllowed;
const string_normalization_js_1 = require("../shared/string-normalization.js");
function mergeDmAllowFromSources(params) {
    const storeEntries = params.dmPolicy === "allowlist" ? [] : (params.storeAllowFrom ?? []);
    return (0, string_normalization_js_1.normalizeStringEntries)([...(params.allowFrom ?? []), ...storeEntries]);
}
function resolveGroupAllowFromSources(params) {
    const explicitGroupAllowFrom = Array.isArray(params.groupAllowFrom) && params.groupAllowFrom.length > 0
        ? params.groupAllowFrom
        : undefined;
    const scoped = explicitGroupAllowFrom
        ? explicitGroupAllowFrom
        : params.fallbackToAllowFrom === false
            ? []
            : (params.allowFrom ?? []);
    return (0, string_normalization_js_1.normalizeStringEntries)(scoped);
}
function firstDefined(...values) {
    for (const value of values) {
        if (typeof value !== "undefined") {
            return value;
        }
    }
    return undefined;
}
function isSenderIdAllowed(allow, senderId, allowWhenEmpty) {
    if (!allow.hasEntries) {
        return allowWhenEmpty;
    }
    if (allow.hasWildcard) {
        return true;
    }
    if (!senderId) {
        return false;
    }
    return allow.entries.includes(senderId);
}
