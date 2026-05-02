"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTokenExpiryState = resolveTokenExpiryState;
exports.evaluateStoredCredentialEligibility = evaluateStoredCredentialEligibility;
const types_secrets_js_1 = require("../../config/types.secrets.js");
function resolveTokenExpiryState(expires, now = Date.now()) {
    if (expires === undefined) {
        return "missing";
    }
    if (typeof expires !== "number") {
        return "invalid_expires";
    }
    if (!Number.isFinite(expires) || expires <= 0) {
        return "invalid_expires";
    }
    return now >= expires ? "expired" : "valid";
}
function hasConfiguredSecretRef(value) {
    return (0, types_secrets_js_1.coerceSecretRef)(value) !== null;
}
function hasConfiguredSecretString(value) {
    return (0, types_secrets_js_1.normalizeSecretInputString)(value) !== undefined;
}
function evaluateStoredCredentialEligibility(params) {
    const now = params.now ?? Date.now();
    const credential = params.credential;
    if (credential.type === "api_key") {
        const hasKey = hasConfiguredSecretString(credential.key);
        const hasKeyRef = hasConfiguredSecretRef(credential.keyRef);
        if (!hasKey && !hasKeyRef) {
            return { eligible: false, reasonCode: "missing_credential" };
        }
        return { eligible: true, reasonCode: "ok" };
    }
    if (credential.type === "token") {
        const hasToken = hasConfiguredSecretString(credential.token);
        const hasTokenRef = hasConfiguredSecretRef(credential.tokenRef);
        if (!hasToken && !hasTokenRef) {
            return { eligible: false, reasonCode: "missing_credential" };
        }
        const expiryState = resolveTokenExpiryState(credential.expires, now);
        if (expiryState === "invalid_expires") {
            return { eligible: false, reasonCode: "invalid_expires" };
        }
        if (expiryState === "expired") {
            return { eligible: false, reasonCode: "expired" };
        }
        return { eligible: true, reasonCode: "ok" };
    }
    if ((0, types_secrets_js_1.normalizeSecretInputString)(credential.access) === undefined &&
        (0, types_secrets_js_1.normalizeSecretInputString)(credential.refresh) === undefined) {
        return { eligible: false, reasonCode: "missing_credential" };
    }
    return { eligible: true, reasonCode: "ok" };
}
