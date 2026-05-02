"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRuntimeSyntheticAuthProviderRefs = resolveRuntimeSyntheticAuthProviderRefs;
const provider_id_js_1 = require("../agents/provider-id.js");
const runtime_state_js_1 = require("./runtime-state.js");
const BUNDLED_SYNTHETIC_AUTH_PROVIDER_REFS = ["claude-cli", "ollama", "xai"];
function uniqueProviderRefs(values) {
    const seen = new Set();
    const next = [];
    for (const raw of values) {
        const trimmed = raw.trim();
        const normalized = (0, provider_id_js_1.normalizeProviderId)(trimmed);
        if (!trimmed || seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        next.push(trimmed);
    }
    return next;
}
function resolveRuntimeSyntheticAuthProviderRefs() {
    const registry = (0, runtime_state_js_1.getPluginRegistryState)()?.activeRegistry;
    if (registry) {
        return uniqueProviderRefs([
            ...(registry.providers ?? [])
                .filter((entry) => "resolveSyntheticAuth" in entry.provider &&
                typeof entry.provider.resolveSyntheticAuth === "function")
                .map((entry) => entry.provider.id),
            ...(registry.cliBackends ?? [])
                .filter((entry) => "resolveSyntheticAuth" in entry.backend &&
                typeof entry.backend.resolveSyntheticAuth === "function")
                .map((entry) => entry.backend.id),
        ]);
    }
    return uniqueProviderRefs(BUNDLED_SYNTHETIC_AUTH_PROVIDER_REFS);
}
