"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripSenderPrefix = stripSenderPrefix;
exports.parseExplicitElevatedAllowEntry = parseExplicitElevatedAllowEntry;
exports.addFormattedTokens = addFormattedTokens;
exports.matchesFormattedTokens = matchesFormattedTokens;
exports.buildMutableTokens = buildMutableTokens;
exports.matchesMutableTokens = matchesMutableTokens;
const registry_js_1 = require("../../channels/registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const INTERNAL_ALLOWLIST_CHANNEL = "webchat";
const EXPLICIT_ELEVATED_ALLOW_FIELDS = new Set([
    "id",
    "from",
    "e164",
    "name",
    "username",
    "tag",
]);
const SENDER_PREFIXES = [
    ...registry_js_1.CHAT_CHANNEL_ORDER,
    INTERNAL_ALLOWLIST_CHANNEL,
    "user",
    "group",
    "channel",
];
const SENDER_PREFIX_RE = new RegExp(`^(${SENDER_PREFIXES.join("|")}):`, "i");
function stripSenderPrefix(value) {
    if (!value) {
        return "";
    }
    const trimmed = value.trim();
    return trimmed.replace(SENDER_PREFIX_RE, "");
}
function parseExplicitElevatedAllowEntry(entry) {
    const separatorIndex = entry.indexOf(":");
    if (separatorIndex <= 0) {
        return null;
    }
    const fieldRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.slice(0, separatorIndex));
    if (!EXPLICIT_ELEVATED_ALLOW_FIELDS.has(fieldRaw)) {
        return null;
    }
    const value = entry.slice(separatorIndex + 1).trim();
    if (!value) {
        return null;
    }
    return {
        field: fieldRaw,
        value,
    };
}
function slugAllowToken(value) {
    return (0, string_normalization_js_1.normalizeAtHashSlug)(value);
}
function addTokenVariants(tokens, value) {
    if (!value) {
        return;
    }
    tokens.add(value);
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
    if (normalized) {
        tokens.add(normalized);
    }
}
function addFormattedTokens(params) {
    const formatted = params.formatAllowFrom(params.values);
    for (const entry of formatted) {
        addTokenVariants(params.tokens, entry);
    }
}
function matchesFormattedTokens(params) {
    const probeTokens = new Set();
    const values = params.includeStripped
        ? [params.value, stripSenderPrefix(params.value)].filter(Boolean)
        : [params.value];
    addFormattedTokens({
        formatAllowFrom: params.formatAllowFrom,
        values,
        tokens: probeTokens,
    });
    for (const token of probeTokens) {
        if (params.tokens.has(token)) {
            return true;
        }
    }
    return false;
}
function buildMutableTokens(value) {
    const tokens = new Set();
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return tokens;
    }
    addTokenVariants(tokens, trimmed);
    const slugged = slugAllowToken(trimmed);
    if (slugged) {
        addTokenVariants(tokens, slugged);
    }
    return tokens;
}
function matchesMutableTokens(value, tokens) {
    if (!value || tokens.size === 0) {
        return false;
    }
    const probes = new Set();
    addTokenVariants(probes, value);
    const slugged = slugAllowToken(value);
    if (slugged) {
        addTokenVariants(probes, slugged);
    }
    for (const probe of probes) {
        if (tokens.has(probe)) {
            return true;
        }
    }
    return false;
}
