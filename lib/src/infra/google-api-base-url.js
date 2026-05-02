"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GOOGLE_API_BASE_URL = void 0;
exports.normalizeGoogleApiBaseUrl = normalizeGoogleApiBaseUrl;
const provider_attribution_js_1 = require("../agents/provider-attribution.js");
exports.DEFAULT_GOOGLE_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
function trimTrailingSlashes(value) {
    return value.replace(/\/+$/, "");
}
function isCanonicalGoogleApiOriginShorthand(value) {
    return /^https:\/\/generativelanguage\.googleapis\.com\/?$/i.test(value);
}
function normalizeGoogleApiBaseUrl(baseUrl) {
    const raw = trimTrailingSlashes(baseUrl?.trim() || exports.DEFAULT_GOOGLE_API_BASE_URL);
    try {
        const url = new URL(raw);
        url.hash = "";
        url.search = "";
        if ((0, provider_attribution_js_1.resolveProviderEndpoint)(url.toString()).endpointClass === "google-generative-ai" &&
            trimTrailingSlashes(url.pathname || "") === "") {
            url.pathname = "/v1beta";
        }
        return trimTrailingSlashes(url.toString());
    }
    catch {
        if (isCanonicalGoogleApiOriginShorthand(raw)) {
            return exports.DEFAULT_GOOGLE_API_BASE_URL;
        }
        return raw;
    }
}
