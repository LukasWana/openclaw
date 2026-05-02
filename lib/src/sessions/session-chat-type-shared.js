"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveSessionChatTypeFromScopedKey = deriveSessionChatTypeFromScopedKey;
exports.deriveSessionChatTypeFromKey = deriveSessionChatTypeFromKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const session_key_utils_js_1 = require("./session-key-utils.js");
function deriveBuiltInLegacySessionChatType(scopedSessionKey) {
    if (/^group:[^:]+$/.test(scopedSessionKey)) {
        return "group";
    }
    if (/^[0-9]+(?:-[0-9]+)*@g\.us$/.test(scopedSessionKey)) {
        return "group";
    }
    if (/^whatsapp:(?!.*:group:).+@g\.us$/.test(scopedSessionKey)) {
        return "group";
    }
    if (/^discord:(?:[^:]+:)?guild-[^:]+:channel-[^:]+$/.test(scopedSessionKey)) {
        return "channel";
    }
    return undefined;
}
function deriveSessionChatTypeFromScopedKey(scopedSessionKey, deriveLegacySessionChatTypes = []) {
    const tokens = new Set(scopedSessionKey.split(":").filter(Boolean));
    if (tokens.has("group")) {
        return "group";
    }
    if (tokens.has("channel")) {
        return "channel";
    }
    if (tokens.has("direct") || tokens.has("dm")) {
        return "direct";
    }
    const builtInLegacy = deriveBuiltInLegacySessionChatType(scopedSessionKey);
    if (builtInLegacy) {
        return builtInLegacy;
    }
    for (const deriveLegacySessionChatType of deriveLegacySessionChatTypes) {
        const derived = deriveLegacySessionChatType(scopedSessionKey);
        if (derived) {
            return derived;
        }
    }
    return "unknown";
}
/**
 * Best-effort chat-type extraction from session keys across canonical and legacy formats.
 */
function deriveSessionChatTypeFromKey(sessionKey, deriveLegacySessionChatTypes = []) {
    const raw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    if (!raw) {
        return "unknown";
    }
    const scoped = (0, session_key_utils_js_1.parseAgentSessionKey)(raw)?.rest ?? raw;
    return deriveSessionChatTypeFromScopedKey(scoped, deriveLegacySessionChatTypes);
}
