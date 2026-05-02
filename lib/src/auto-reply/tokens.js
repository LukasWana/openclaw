"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SILENT_REPLY_TOKEN = exports.HEARTBEAT_TOKEN = void 0;
exports.isSilentReplyText = isSilentReplyText;
exports.isSilentReplyEnvelopeText = isSilentReplyEnvelopeText;
exports.isSilentReplyPayloadText = isSilentReplyPayloadText;
exports.stripSilentToken = stripSilentToken;
exports.stripLeadingSilentToken = stripLeadingSilentToken;
exports.startsWithSilentToken = startsWithSilentToken;
exports.isSilentReplyPrefixText = isSilentReplyPrefixText;
const utils_js_1 = require("../utils.js");
exports.HEARTBEAT_TOKEN = "HEARTBEAT_OK";
exports.SILENT_REPLY_TOKEN = "NO_REPLY";
const silentExactRegexByToken = new Map();
const silentTrailingRegexByToken = new Map();
const silentLeadingAttachedRegexByToken = new Map();
function getSilentExactRegex(token) {
    const cached = silentExactRegexByToken.get(token);
    if (cached) {
        return cached;
    }
    const escaped = (0, utils_js_1.escapeRegExp)(token);
    const regex = new RegExp(`^\\s*${escaped}\\s*$`, "i");
    silentExactRegexByToken.set(token, regex);
    return regex;
}
function getSilentTrailingRegex(token) {
    const cached = silentTrailingRegexByToken.get(token);
    if (cached) {
        return cached;
    }
    const escaped = (0, utils_js_1.escapeRegExp)(token);
    const regex = new RegExp(`(?:^|\\s+|\\*+)${escaped}\\s*$`, "i");
    silentTrailingRegexByToken.set(token, regex);
    return regex;
}
function isSilentReplyText(text, token = exports.SILENT_REPLY_TOKEN) {
    if (!text) {
        return false;
    }
    // Match only the exact silent token with optional surrounding whitespace.
    // This prevents substantive replies ending with NO_REPLY from being suppressed (#19537).
    return getSilentExactRegex(token).test(text);
}
function isSilentReplyEnvelopeText(text, token = exports.SILENT_REPLY_TOKEN) {
    if (!text) {
        return false;
    }
    const trimmed = text.trim();
    if (!trimmed || !trimmed.startsWith("{") || !trimmed.endsWith("}") || !trimmed.includes(token)) {
        return false;
    }
    try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return false;
        }
        const keys = Object.keys(parsed);
        return (keys.length === 1 &&
            keys[0] === "action" &&
            typeof parsed.action === "string" &&
            parsed.action.trim() === token);
    }
    catch {
        return false;
    }
}
function isSilentReplyPayloadText(text, token = exports.SILENT_REPLY_TOKEN) {
    return isSilentReplyText(text, token) || isSilentReplyEnvelopeText(text, token);
}
/**
 * Strip a trailing silent reply token from mixed-content text.
 * Returns the remaining text with the token removed (trimmed).
 * If the result is empty, the entire message should be treated as silent.
 */
function stripSilentToken(text, token = exports.SILENT_REPLY_TOKEN) {
    return text.replace(getSilentTrailingRegex(token), "").trim();
}
const silentLeadingRegexByToken = new Map();
function getSilentLeadingAttachedRegex(token) {
    const cached = silentLeadingAttachedRegexByToken.get(token);
    if (cached) {
        return cached;
    }
    const escaped = (0, utils_js_1.escapeRegExp)(token);
    // Match one or more leading occurrences of the token where the final token
    // is glued directly to visible word-start content (for example
    // `NO_REPLYhello`), without treating punctuation-start text like
    // `NO_REPLY: explanation` as a silent prefix.
    const regex = new RegExp(`^\\s*(?:${escaped}\\s+)*${escaped}(?=[\\p{L}\\p{N}])`, "iu");
    silentLeadingAttachedRegexByToken.set(token, regex);
    return regex;
}
function getSilentLeadingRegex(token) {
    const cached = silentLeadingRegexByToken.get(token);
    if (cached) {
        return cached;
    }
    const escaped = (0, utils_js_1.escapeRegExp)(token);
    // Match one or more leading occurrences of the token, each optionally followed by whitespace
    const regex = new RegExp(`^(?:\\s*${escaped})+\\s*`, "i");
    silentLeadingRegexByToken.set(token, regex);
    return regex;
}
/**
 * Strip leading silent reply tokens from text.
 * Handles cases like "NO_REPLYThe user is saying..." where the token
 * is not separated from the following text.
 */
function stripLeadingSilentToken(text, token = exports.SILENT_REPLY_TOKEN) {
    return text.replace(getSilentLeadingRegex(token), "").trim();
}
/**
 * Check whether text starts with one or more leading silent reply tokens where
 * the final token is glued directly to visible content.
 */
function startsWithSilentToken(text, token = exports.SILENT_REPLY_TOKEN) {
    if (!text) {
        return false;
    }
    return getSilentLeadingAttachedRegex(token).test(text);
}
function isSilentReplyPrefixText(text, token = exports.SILENT_REPLY_TOKEN) {
    if (!text) {
        return false;
    }
    const trimmed = text.trimStart();
    if (!trimmed) {
        return false;
    }
    // Guard against suppressing natural-language "No..." text while still
    // catching uppercase lead fragments like "NO" from streamed NO_REPLY.
    if (trimmed !== trimmed.toUpperCase()) {
        return false;
    }
    const normalized = trimmed.toUpperCase();
    if (!normalized) {
        return false;
    }
    if (normalized.length < 2) {
        return false;
    }
    if (/[^A-Z_]/.test(normalized)) {
        return false;
    }
    const tokenUpper = token.toUpperCase();
    if (!tokenUpper.startsWith(normalized)) {
        return false;
    }
    if (normalized.includes("_")) {
        return true;
    }
    // Keep underscore guard for generic tokens to avoid suppressing unrelated
    // uppercase words (e.g. HEART/HE with HEARTBEAT_OK). Only allow bare "NO"
    // because NO_REPLY streaming can transiently emit that fragment.
    return tokenUpper === exports.SILENT_REPLY_TOKEN && normalized === "NO";
}
