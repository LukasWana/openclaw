"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkBrowserOrigin = checkBrowserOrigin;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const net_js_1 = require("./net.js");
function parseOrigin(originRaw) {
    const trimmed = (originRaw ?? "").trim();
    if (!trimmed || trimmed === "null") {
        return null;
    }
    try {
        const url = new URL(trimmed);
        return {
            origin: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.origin),
            host: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.host),
            hostname: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.hostname),
        };
    }
    catch {
        return null;
    }
}
function checkBrowserOrigin(params) {
    const parsedOrigin = parseOrigin(params.origin);
    if (!parsedOrigin) {
        return { ok: false, reason: "origin missing or invalid" };
    }
    const allowlist = new Set((params.allowedOrigins ?? [])
        .map((value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value))
        .filter(Boolean));
    if (allowlist.has("*") || allowlist.has(parsedOrigin.origin)) {
        return { ok: true, matchedBy: "allowlist" };
    }
    const requestHost = (0, net_js_1.normalizeHostHeader)(params.requestHost);
    if (params.allowHostHeaderOriginFallback === true &&
        requestHost &&
        parsedOrigin.host === requestHost) {
        return { ok: true, matchedBy: "host-header-fallback" };
    }
    // Dev fallback only for genuinely local socket clients, not Host-header claims.
    if (params.isLocalClient && (0, net_js_1.isLoopbackHost)(parsedOrigin.hostname)) {
        return { ok: true, matchedBy: "local-loopback" };
    }
    return { ok: false, reason: "origin not allowed" };
}
