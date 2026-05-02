"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidProfileName = isValidProfileName;
exports.normalizeProfileName = normalizeProfileName;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const PROFILE_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
function isValidProfileName(value) {
    if (!value) {
        return false;
    }
    // Keep it path-safe + shell-friendly.
    return PROFILE_NAME_RE.test(value);
}
function normalizeProfileName(raw) {
    const profile = raw?.trim();
    if (!profile) {
        return null;
    }
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(profile) === "default") {
        return null;
    }
    if (!isValidProfileName(profile)) {
        return null;
    }
    return profile;
}
