"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onSessionTranscriptUpdate = onSessionTranscriptUpdate;
exports.emitSessionTranscriptUpdate = emitSessionTranscriptUpdate;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const SESSION_TRANSCRIPT_LISTENERS = new Set();
function onSessionTranscriptUpdate(listener) {
    SESSION_TRANSCRIPT_LISTENERS.add(listener);
    return () => {
        SESSION_TRANSCRIPT_LISTENERS.delete(listener);
    };
}
function emitSessionTranscriptUpdate(update) {
    const normalized = typeof update === "string"
        ? { sessionFile: update }
        : {
            sessionFile: update.sessionFile,
            sessionKey: update.sessionKey,
            message: update.message,
            messageId: update.messageId,
        };
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(normalized.sessionFile);
    if (!trimmed) {
        return;
    }
    const nextUpdate = {
        sessionFile: trimmed,
        ...((0, string_coerce_js_1.normalizeOptionalString)(normalized.sessionKey)
            ? { sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(normalized.sessionKey) }
            : {}),
        ...(normalized.message !== undefined ? { message: normalized.message } : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(normalized.messageId)
            ? { messageId: (0, string_coerce_js_1.normalizeOptionalString)(normalized.messageId) }
            : {}),
    };
    for (const listener of SESSION_TRANSCRIPT_LISTENERS) {
        try {
            listener(nextUpdate);
        }
        catch {
            /* ignore */
        }
    }
}
