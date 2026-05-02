"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchesExecAllowlistPattern = matchesExecAllowlistPattern;
const node_fs_1 = __importDefault(require("node:fs"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const home_dir_js_1 = require("./home-dir.js");
const GLOB_REGEX_CACHE_LIMIT = 512;
const globRegexCache = new Map();
function normalizeMatchTarget(value) {
    if (process.platform === "win32") {
        const stripped = value.replace(/^\\\\[?.]\\/, "");
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(stripped.replace(/\\/g, "/"));
    }
    return value.replace(/\\\\/g, "/");
}
function tryRealpath(value) {
    try {
        return node_fs_1.default.realpathSync(value);
    }
    catch {
        return null;
    }
}
function escapeRegExpLiteral(input) {
    return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function compileGlobRegex(pattern) {
    const cacheKey = `${process.platform}:${pattern}`;
    const cached = globRegexCache.get(cacheKey);
    if (cached) {
        return cached;
    }
    let regex = "^";
    let i = 0;
    while (i < pattern.length) {
        const ch = pattern[i];
        if (ch === "*") {
            const next = pattern[i + 1];
            if (next === "*") {
                regex += ".*";
                i += 2;
                continue;
            }
            regex += "[^/]*";
            i += 1;
            continue;
        }
        if (ch === "?") {
            regex += "[^/]";
            i += 1;
            continue;
        }
        regex += escapeRegExpLiteral(ch);
        i += 1;
    }
    regex += "$";
    const compiled = new RegExp(regex, process.platform === "win32" ? "i" : "");
    if (globRegexCache.size >= GLOB_REGEX_CACHE_LIMIT) {
        globRegexCache.clear();
    }
    globRegexCache.set(cacheKey, compiled);
    return compiled;
}
function matchesExecAllowlistPattern(pattern, target) {
    const trimmed = pattern.trim();
    if (!trimmed) {
        return false;
    }
    const expanded = trimmed.startsWith("~") ? (0, home_dir_js_1.expandHomePrefix)(trimmed) : trimmed;
    const hasWildcard = /[*?]/.test(expanded);
    let normalizedPattern = expanded;
    let normalizedTarget = target;
    if (process.platform === "win32" && !hasWildcard) {
        normalizedPattern = tryRealpath(expanded) ?? expanded;
        normalizedTarget = tryRealpath(target) ?? target;
    }
    normalizedPattern = normalizeMatchTarget(normalizedPattern);
    normalizedTarget = normalizeMatchTarget(normalizedTarget);
    return compileGlobRegex(normalizedPattern).test(normalizedTarget);
}
