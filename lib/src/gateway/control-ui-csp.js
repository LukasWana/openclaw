"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeInlineScriptHashes = computeInlineScriptHashes;
exports.buildControlUiCspHeader = buildControlUiCspHeader;
const node_crypto_1 = require("node:crypto");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const SCRIPT_ATTRIBUTE_NAME_RE = /\s([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g;
/**
 * Compute SHA-256 CSP hashes for inline `<script>` blocks in an HTML string.
 * Only scripts without a `src` attribute are considered inline.
 */
function computeInlineScriptHashes(html) {
    const hashes = [];
    const re = /<script(?:\s[^>]*)?>([^]*?)<\/script>/gi;
    let match;
    while ((match = re.exec(html)) !== null) {
        const openTag = match[0].slice(0, match[0].indexOf(">") + 1);
        if (hasScriptSrcAttribute(openTag)) {
            continue;
        }
        const content = match[1];
        if (!content) {
            continue;
        }
        const hash = (0, node_crypto_1.createHash)("sha256").update(content, "utf8").digest("base64");
        hashes.push(`sha256-${hash}`);
    }
    return hashes;
}
function hasScriptSrcAttribute(openTag) {
    return Array.from(openTag.matchAll(SCRIPT_ATTRIBUTE_NAME_RE)).some((match) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(match[1]) === "src");
}
function buildControlUiCspHeader(opts) {
    const hashes = opts?.inlineScriptHashes;
    const scriptSrc = hashes?.length
        ? `script-src 'self' ${hashes.map((h) => `'${h}'`).join(" ")}`
        : "script-src 'self'";
    return [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: https:",
        "font-src 'self' https://fonts.gstatic.com",
        "connect-src 'self' ws: wss:",
    ].join("; ");
}
