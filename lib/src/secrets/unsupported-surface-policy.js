"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUnsupportedSecretRefSurfacePatterns = getUnsupportedSecretRefSurfacePatterns;
exports.collectUnsupportedSecretRefConfigCandidates = collectUnsupportedSecretRefConfigCandidates;
const bundled_channel_config_metadata_generated_js_1 = require("../config/bundled-channel-config-metadata.generated.js");
const utils_js_1 = require("../utils.js");
const CORE_UNSUPPORTED_SECRETREF_SURFACE_PATTERNS = [
    "commands.ownerDisplaySecret",
    "hooks.token",
    "hooks.gmail.pushToken",
    "hooks.mappings[].sessionKey",
    "auth-profiles.oauth.*",
];
const CORE_UNSUPPORTED_SECRETREF_CONFIG_CANDIDATE_PATTERNS = [
    "commands.ownerDisplaySecret",
    "hooks.token",
    "hooks.gmail.pushToken",
    "hooks.mappings[].sessionKey",
];
const bundledChannelUnsupportedSecretRefSurfacePatterns = [
    ...new Set(bundled_channel_config_metadata_generated_js_1.GENERATED_BUNDLED_CHANNEL_CONFIG_METADATA.flatMap((entry) => "unsupportedSecretRefSurfacePatterns" in entry
        ? (entry.unsupportedSecretRefSurfacePatterns ?? [])
        : [])),
];
const unsupportedSecretRefSurfacePatterns = [
    ...CORE_UNSUPPORTED_SECRETREF_SURFACE_PATTERNS,
    ...bundledChannelUnsupportedSecretRefSurfacePatterns,
];
const unsupportedSecretRefConfigCandidatePatterns = [
    ...CORE_UNSUPPORTED_SECRETREF_CONFIG_CANDIDATE_PATTERNS,
    ...bundledChannelUnsupportedSecretRefSurfacePatterns,
];
const parsedPatternCache = new Map();
function parseUnsupportedSecretRefSurfacePattern(pattern) {
    const cached = parsedPatternCache.get(pattern);
    if (cached) {
        return cached;
    }
    const parsed = pattern
        .split(".")
        .filter((segment) => segment.length > 0)
        .map((segment) => {
        if (segment === "*") {
            return { kind: "wildcard" };
        }
        if (segment.endsWith("[]")) {
            return {
                kind: "array",
                key: segment.slice(0, -2),
            };
        }
        return {
            kind: "key",
            key: segment,
        };
    });
    parsedPatternCache.set(pattern, parsed);
    return parsed;
}
function collectPatternCandidates(params) {
    if (params.tokenIndex >= params.tokens.length) {
        params.candidates.push({
            path: params.pathSegments.join("."),
            value: params.current,
        });
        return;
    }
    const token = params.tokens[params.tokenIndex];
    if (!token) {
        return;
    }
    if (token.kind === "wildcard") {
        if (Array.isArray(params.current)) {
            for (const [index, value] of params.current.entries()) {
                collectPatternCandidates({
                    ...params,
                    current: value,
                    tokenIndex: params.tokenIndex + 1,
                    pathSegments: [...params.pathSegments, String(index)],
                });
            }
            return;
        }
        if (!(0, utils_js_1.isRecord)(params.current)) {
            return;
        }
        for (const [key, value] of Object.entries(params.current)) {
            collectPatternCandidates({
                ...params,
                current: value,
                tokenIndex: params.tokenIndex + 1,
                pathSegments: [...params.pathSegments, key],
            });
        }
        return;
    }
    if (!(0, utils_js_1.isRecord)(params.current)) {
        return;
    }
    if (token.kind === "array") {
        if (!Object.hasOwn(params.current, token.key)) {
            return;
        }
        const value = params.current[token.key];
        if (!Array.isArray(value)) {
            return;
        }
        for (const [index, entry] of value.entries()) {
            collectPatternCandidates({
                ...params,
                current: entry,
                tokenIndex: params.tokenIndex + 1,
                pathSegments: [...params.pathSegments, token.key, String(index)],
            });
        }
        return;
    }
    if (!Object.hasOwn(params.current, token.key)) {
        return;
    }
    collectPatternCandidates({
        ...params,
        current: params.current[token.key],
        tokenIndex: params.tokenIndex + 1,
        pathSegments: [...params.pathSegments, token.key],
    });
}
function getUnsupportedSecretRefSurfacePatterns() {
    return [...unsupportedSecretRefSurfacePatterns];
}
function collectUnsupportedSecretRefConfigCandidates(raw) {
    if (!(0, utils_js_1.isRecord)(raw)) {
        return [];
    }
    const candidates = [];
    for (const pattern of unsupportedSecretRefConfigCandidatePatterns) {
        collectPatternCandidates({
            current: raw,
            tokens: parseUnsupportedSecretRefSurfacePattern(pattern),
            tokenIndex: 0,
            pathSegments: [],
            candidates,
        });
    }
    return candidates;
}
