"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractLinksFromMessage = extractLinksFromMessage;
const ssrf_js_1 = require("../infra/net/ssrf.js");
const defaults_js_1 = require("./defaults.js");
// Remove markdown link syntax so only bare URLs are considered.
const MARKDOWN_LINK_RE = /\[[^\]]*]\((https?:\/\/\S+?)\)/gi;
const BARE_LINK_RE = /https?:\/\/\S+/gi;
function stripMarkdownLinks(message) {
    return message.replace(MARKDOWN_LINK_RE, " ");
}
function resolveMaxLinks(value) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
        return Math.floor(value);
    }
    return defaults_js_1.DEFAULT_MAX_LINKS;
}
function isAllowedUrl(raw) {
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return false;
        }
        if ((0, ssrf_js_1.isBlockedHostnameOrIp)(parsed.hostname)) {
            return false;
        }
        return true;
    }
    catch {
        return false;
    }
}
function extractLinksFromMessage(message, opts) {
    const source = message?.trim();
    if (!source) {
        return [];
    }
    const maxLinks = resolveMaxLinks(opts?.maxLinks);
    const sanitized = stripMarkdownLinks(source);
    const seen = new Set();
    const results = [];
    for (const match of sanitized.matchAll(BARE_LINK_RE)) {
        const raw = match[0]?.trim();
        if (!raw) {
            continue;
        }
        if (!isAllowedUrl(raw)) {
            continue;
        }
        if (seen.has(raw)) {
            continue;
        }
        seen.add(raw);
        results.push(raw);
        if (results.length >= maxLinks) {
            break;
        }
    }
    return results;
}
