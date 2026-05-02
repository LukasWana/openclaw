"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertAuthProfileCredentialToPi = convertAuthProfileCredentialToPi;
exports.resolvePiCredentialMapFromStore = resolvePiCredentialMapFromStore;
exports.piCredentialsEqual = piCredentialsEqual;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_id_js_1 = require("./provider-id.js");
function convertAuthProfileCredentialToPi(cred) {
    if (cred.type === "api_key") {
        const key = (0, string_coerce_js_1.normalizeOptionalString)(cred.key) ?? "";
        if (!key) {
            return null;
        }
        return { type: "api_key", key };
    }
    if (cred.type === "token") {
        const token = (0, string_coerce_js_1.normalizeOptionalString)(cred.token) ?? "";
        if (!token) {
            return null;
        }
        if (typeof cred.expires === "number" &&
            Number.isFinite(cred.expires) &&
            Date.now() >= cred.expires) {
            return null;
        }
        return { type: "api_key", key: token };
    }
    if (cred.type === "oauth") {
        const access = (0, string_coerce_js_1.normalizeOptionalString)(cred.access) ?? "";
        const refresh = (0, string_coerce_js_1.normalizeOptionalString)(cred.refresh) ?? "";
        if (!access || !refresh || !Number.isFinite(cred.expires) || cred.expires <= 0) {
            return null;
        }
        return {
            type: "oauth",
            access,
            refresh,
            expires: cred.expires,
        };
    }
    return null;
}
function resolvePiCredentialMapFromStore(store) {
    const credentials = {};
    for (const credential of Object.values(store.profiles)) {
        const provider = (0, provider_id_js_1.normalizeProviderId)(credential.provider ?? "");
        if (!provider || credentials[provider]) {
            continue;
        }
        const converted = convertAuthProfileCredentialToPi(credential);
        if (converted) {
            credentials[provider] = converted;
        }
    }
    return credentials;
}
function piCredentialsEqual(a, b) {
    if (!a || typeof a !== "object") {
        return false;
    }
    if (a.type !== b.type) {
        return false;
    }
    if (a.type === "api_key" && b.type === "api_key") {
        return a.key === b.key;
    }
    if (a.type === "oauth" && b.type === "oauth") {
        return a.access === b.access && a.refresh === b.refresh && a.expires === b.expires;
    }
    return false;
}
