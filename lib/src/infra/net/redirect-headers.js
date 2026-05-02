"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.retainSafeHeadersForCrossOriginRedirect = retainSafeHeadersForCrossOriginRedirect;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const CROSS_ORIGIN_REDIRECT_SAFE_HEADERS = new Set([
    "accept",
    "accept-encoding",
    "accept-language",
    "cache-control",
    "content-language",
    "content-type",
    "if-match",
    "if-modified-since",
    "if-none-match",
    "if-unmodified-since",
    "pragma",
    "range",
    "user-agent",
]);
function retainSafeHeadersForCrossOriginRedirect(headers) {
    if (!headers) {
        return headers;
    }
    const incoming = new Headers(headers);
    const safeHeaders = {};
    for (const [key, value] of incoming.entries()) {
        if (CROSS_ORIGIN_REDIRECT_SAFE_HEADERS.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key))) {
            safeHeaders[key] = value;
        }
    }
    return safeHeaders;
}
