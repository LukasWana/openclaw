"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveLoadedSessionThreadInfo = resolveLoadedSessionThreadInfo;
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const registry_loaded_read_js_1 = require("./registry-loaded-read.js");
function resolveLoadedSessionConversationThreadInfo(sessionKey) {
    const raw = (0, session_key_utils_js_1.parseRawSessionConversationRef)(sessionKey);
    if (!raw) {
        return null;
    }
    const rawId = raw.rawId.trim();
    if (!rawId) {
        return null;
    }
    const messaging = (0, registry_loaded_read_js_1.getLoadedChannelPluginForRead)(raw.channel)?.messaging;
    const resolved = messaging?.resolveSessionConversation?.({
        kind: raw.kind,
        rawId,
    });
    if (!resolved?.id?.trim()) {
        return null;
    }
    const id = resolved.id.trim();
    const threadId = (0, string_coerce_js_1.normalizeOptionalString)(resolved.threadId);
    return {
        baseSessionKey: threadId ? `${raw.prefix}:${id}` : (0, string_coerce_js_1.normalizeOptionalString)(sessionKey),
        threadId,
    };
}
function resolveLoadedSessionThreadInfo(sessionKey) {
    return (resolveLoadedSessionConversationThreadInfo(sessionKey) ?? (0, session_key_utils_js_1.parseThreadSessionSuffix)(sessionKey));
}
