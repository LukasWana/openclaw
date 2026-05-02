"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAuthProfileId = buildAuthProfileId;
exports.resolveAuthProfileMetadata = resolveAuthProfileMetadata;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveStoredMetadata(store, profileId) {
    const profile = store?.profiles[profileId];
    if (!profile) {
        return {};
    }
    return {
        displayName: "displayName" in profile ? (0, string_coerce_js_1.normalizeOptionalString)(profile.displayName) : undefined,
        email: "email" in profile ? (0, string_coerce_js_1.normalizeOptionalString)(profile.email) : undefined,
    };
}
function buildAuthProfileId(params) {
    const profilePrefix = (0, string_coerce_js_1.normalizeOptionalString)(params.profilePrefix) ?? params.providerId;
    const profileName = (0, string_coerce_js_1.normalizeOptionalString)(params.profileName) ?? "default";
    return `${profilePrefix}:${profileName}`;
}
function resolveAuthProfileMetadata(params) {
    const configured = params.cfg?.auth?.profiles?.[params.profileId];
    const stored = resolveStoredMetadata(params.store, params.profileId);
    return {
        displayName: (0, string_coerce_js_1.normalizeOptionalString)(configured?.displayName) ?? stored.displayName,
        email: (0, string_coerce_js_1.normalizeOptionalString)(configured?.email) ?? stored.email,
    };
}
