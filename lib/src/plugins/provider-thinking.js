"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderBinaryThinking = resolveProviderBinaryThinking;
exports.resolveProviderXHighThinking = resolveProviderXHighThinking;
exports.resolveProviderDefaultThinkingLevel = resolveProviderDefaultThinkingLevel;
const provider_id_js_1 = require("../agents/provider-id.js");
const PLUGIN_REGISTRY_STATE = Symbol.for("openclaw.pluginRegistryState");
function matchesProviderId(provider, providerId) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(providerId);
    if (!normalized) {
        return false;
    }
    if ((0, provider_id_js_1.normalizeProviderId)(provider.id) === normalized) {
        return true;
    }
    return (provider.aliases ?? []).some((alias) => (0, provider_id_js_1.normalizeProviderId)(alias) === normalized);
}
function resolveActiveThinkingProvider(providerId) {
    const state = globalThis[PLUGIN_REGISTRY_STATE];
    return state?.activeRegistry?.providers?.find((entry) => {
        return matchesProviderId(entry.provider, providerId);
    })?.provider;
}
function resolveProviderBinaryThinking(params) {
    return resolveActiveThinkingProvider(params.provider)?.isBinaryThinking?.(params.context);
}
function resolveProviderXHighThinking(params) {
    return resolveActiveThinkingProvider(params.provider)?.supportsXHighThinking?.(params.context);
}
function resolveProviderDefaultThinkingLevel(params) {
    return resolveActiveThinkingProvider(params.provider)?.resolveDefaultThinkingLevel?.(params.context);
}
