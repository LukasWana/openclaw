"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredMediaEntryCapabilities = resolveConfiguredMediaEntryCapabilities;
exports.resolveEffectiveMediaEntryCapabilities = resolveEffectiveMediaEntryCapabilities;
exports.matchesMediaEntryCapability = matchesMediaEntryCapability;
const provider_id_js_1 = require("./provider-id.js");
const MEDIA_CAPABILITIES = ["audio", "image", "video"];
function isMediaCapability(value) {
    return typeof value === "string" && MEDIA_CAPABILITIES.includes(value);
}
function resolveEntryType(entry) {
    return entry.type ?? (entry.command ? "cli" : "provider");
}
function resolveConfiguredMediaEntryCapabilities(entry) {
    if (!Array.isArray(entry.capabilities)) {
        return undefined;
    }
    const capabilities = entry.capabilities.filter(isMediaCapability);
    return capabilities.length > 0 ? capabilities : undefined;
}
function resolveEffectiveMediaEntryCapabilities(params) {
    const configured = resolveConfiguredMediaEntryCapabilities(params.entry);
    if (configured) {
        return configured;
    }
    if (params.source !== "shared") {
        return undefined;
    }
    if (resolveEntryType(params.entry) === "cli") {
        return undefined;
    }
    const providerId = (0, provider_id_js_1.normalizeMediaProviderId)(params.entry.provider ?? "");
    if (!providerId) {
        return undefined;
    }
    return params.providerRegistry.get(providerId)?.capabilities;
}
function matchesMediaEntryCapability(params) {
    const capabilities = resolveEffectiveMediaEntryCapabilities(params);
    if (!capabilities || capabilities.length === 0) {
        return params.source === "capability";
    }
    return capabilities.includes(params.capability);
}
