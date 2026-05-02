"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isQmdScopeAllowed = isQmdScopeAllowed;
exports.deriveQmdScopeChannel = deriveQmdScopeChannel;
exports.deriveQmdScopeChatType = deriveQmdScopeChatType;
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function isQmdScopeAllowed(scope, sessionKey) {
    if (!scope) {
        return true;
    }
    const parsed = parseQmdSessionScope(sessionKey);
    const channel = parsed.channel;
    const chatType = parsed.chatType;
    const normalizedKey = parsed.normalizedKey ?? "";
    const rawKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    for (const rule of scope.rules ?? []) {
        if (!rule) {
            continue;
        }
        const match = rule.match ?? {};
        if (match.channel && match.channel !== channel) {
            continue;
        }
        if (match.chatType && match.chatType !== chatType) {
            continue;
        }
        const normalizedPrefix = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match.keyPrefix);
        const rawPrefix = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match.rawKeyPrefix);
        if (rawPrefix && !rawKey.startsWith(rawPrefix)) {
            continue;
        }
        if (normalizedPrefix) {
            // Backward compat: older configs used `keyPrefix: "agent:<id>:..."` to match raw keys.
            const isLegacyRaw = normalizedPrefix.startsWith("agent:");
            if (isLegacyRaw) {
                if (!rawKey.startsWith(normalizedPrefix)) {
                    continue;
                }
            }
            else if (!normalizedKey.startsWith(normalizedPrefix)) {
                continue;
            }
        }
        return rule.action === "allow";
    }
    const fallback = scope.default ?? "allow";
    return fallback === "allow";
}
function deriveQmdScopeChannel(key) {
    return parseQmdSessionScope(key).channel;
}
function deriveQmdScopeChatType(key) {
    return parseQmdSessionScope(key).chatType;
}
function parseQmdSessionScope(key) {
    const normalized = normalizeQmdSessionKey(key);
    if (!normalized) {
        return {};
    }
    const parts = normalized.split(":").filter(Boolean);
    let chatType;
    if (parts.length >= 2 &&
        (parts[1] === "group" || parts[1] === "channel" || parts[1] === "direct" || parts[1] === "dm")) {
        if (parts.includes("group")) {
            chatType = "group";
        }
        else if (parts.includes("channel")) {
            chatType = "channel";
        }
        return {
            normalizedKey: normalized,
            channel: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[0]),
            chatType: chatType ?? "direct",
        };
    }
    if (normalized.includes(":group:")) {
        return { normalizedKey: normalized, chatType: "group" };
    }
    if (normalized.includes(":channel:")) {
        return { normalizedKey: normalized, chatType: "channel" };
    }
    return { normalizedKey: normalized, chatType: "direct" };
}
function normalizeQmdSessionKey(key) {
    if (!key) {
        return undefined;
    }
    const trimmed = key.trim();
    if (!trimmed) {
        return undefined;
    }
    const parsed = (0, session_key_utils_js_1.parseAgentSessionKey)(trimmed);
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed?.rest ?? trimmed);
    if (normalized.startsWith("subagent:")) {
        return undefined;
    }
    return normalized;
}
