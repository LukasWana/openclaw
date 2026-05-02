"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSpeechProviderId = normalizeSpeechProviderId;
exports.listSpeechProviders = listSpeechProviders;
exports.getSpeechProvider = getSpeechProvider;
exports.canonicalizeSpeechProviderId = canonicalizeSpeechProviderId;
const capability_provider_runtime_js_1 = require("../plugins/capability-provider-runtime.js");
const provider_registry_shared_js_1 = require("../plugins/provider-registry-shared.js");
function normalizeSpeechProviderId(providerId) {
    return (0, provider_registry_shared_js_1.normalizeCapabilityProviderId)(providerId);
}
function resolveSpeechProviderPluginEntries(cfg) {
    return (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "speechProviders",
        cfg,
    });
}
function buildProviderMaps(cfg) {
    return (0, provider_registry_shared_js_1.buildCapabilityProviderMaps)(resolveSpeechProviderPluginEntries(cfg));
}
function listSpeechProviders(cfg) {
    return [...buildProviderMaps(cfg).canonical.values()];
}
function getSpeechProvider(providerId, cfg) {
    const normalized = normalizeSpeechProviderId(providerId);
    if (!normalized) {
        return undefined;
    }
    return buildProviderMaps(cfg).aliases.get(normalized);
}
function canonicalizeSpeechProviderId(providerId, cfg) {
    const normalized = normalizeSpeechProviderId(providerId);
    if (!normalized) {
        return undefined;
    }
    return getSpeechProvider(normalized, cfg)?.id ?? normalized;
}
