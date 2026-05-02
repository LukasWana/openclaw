"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCapabilityProviderId = normalizeCapabilityProviderId;
exports.buildCapabilityProviderMaps = buildCapabilityProviderMaps;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeCapabilityProviderId(providerId) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerId);
}
function buildCapabilityProviderMaps(providers, normalizeId = normalizeCapabilityProviderId) {
    const canonical = new Map();
    const aliases = new Map();
    for (const provider of providers) {
        const id = normalizeId(provider.id);
        if (!id) {
            continue;
        }
        canonical.set(id, provider);
        aliases.set(id, provider);
        for (const alias of provider.aliases ?? []) {
            const normalizedAlias = normalizeId(alias);
            if (normalizedAlias) {
                aliases.set(normalizedAlias, provider);
            }
        }
    }
    return { canonical, aliases };
}
