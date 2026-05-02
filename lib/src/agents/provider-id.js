"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviderId = normalizeProviderId;
exports.normalizeProviderIdForAuth = normalizeProviderIdForAuth;
exports.findNormalizedProviderValue = findNormalizedProviderValue;
exports.findNormalizedProviderKey = findNormalizedProviderKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeProviderId(provider) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(provider);
    if (normalized === "modelstudio" || normalized === "qwencloud") {
        return "qwen";
    }
    if (normalized === "z.ai" || normalized === "z-ai") {
        return "zai";
    }
    if (normalized === "opencode-zen") {
        return "opencode";
    }
    if (normalized === "opencode-go-auth") {
        return "opencode-go";
    }
    if (normalized === "kimi" || normalized === "kimi-code" || normalized === "kimi-coding") {
        return "kimi";
    }
    if (normalized === "bedrock" || normalized === "aws-bedrock") {
        return "amazon-bedrock";
    }
    // Backward compatibility for older provider naming.
    if (normalized === "bytedance" || normalized === "doubao") {
        return "volcengine";
    }
    return normalized;
}
/** Normalize provider ID before manifest-owned auth alias lookup. */
function normalizeProviderIdForAuth(provider) {
    return normalizeProviderId(provider);
}
function findNormalizedProviderValue(entries, provider) {
    if (!entries) {
        return undefined;
    }
    const providerKey = normalizeProviderId(provider);
    for (const [key, value] of Object.entries(entries)) {
        if (normalizeProviderId(key) === providerKey) {
            return value;
        }
    }
    return undefined;
}
function findNormalizedProviderKey(entries, provider) {
    if (!entries) {
        return undefined;
    }
    const providerKey = normalizeProviderId(provider);
    return Object.keys(entries).find((key) => normalizeProviderId(key) === providerKey);
}
