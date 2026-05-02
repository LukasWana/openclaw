"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEDUPE_MAX = exports.DEDUPE_TTL_MS = exports.HEALTH_REFRESH_INTERVAL_MS = exports.TICK_INTERVAL_MS = exports.__setMaxChatHistoryMessagesBytesForTest = exports.getMaxChatHistoryMessagesBytes = exports.MAX_PREAUTH_PAYLOAD_BYTES = exports.MAX_BUFFERED_BYTES = exports.MAX_PAYLOAD_BYTES = void 0;
// Keep server maxPayload aligned with gateway client maxPayload so high-res canvas snapshots
// don't get disconnected mid-invoke with "Max payload size exceeded".
exports.MAX_PAYLOAD_BYTES = 25 * 1024 * 1024;
exports.MAX_BUFFERED_BYTES = 50 * 1024 * 1024; // per-connection send buffer limit (2x max payload)
exports.MAX_PREAUTH_PAYLOAD_BYTES = 64 * 1024;
const DEFAULT_MAX_CHAT_HISTORY_MESSAGES_BYTES = 6 * 1024 * 1024; // keep history responses comfortably under client WS limits
let maxChatHistoryMessagesBytes = DEFAULT_MAX_CHAT_HISTORY_MESSAGES_BYTES;
const getMaxChatHistoryMessagesBytes = () => maxChatHistoryMessagesBytes;
exports.getMaxChatHistoryMessagesBytes = getMaxChatHistoryMessagesBytes;
const __setMaxChatHistoryMessagesBytesForTest = (value) => {
    if (!process.env.VITEST && process.env.NODE_ENV !== "test") {
        return;
    }
    if (value === undefined) {
        maxChatHistoryMessagesBytes = DEFAULT_MAX_CHAT_HISTORY_MESSAGES_BYTES;
        return;
    }
    if (Number.isFinite(value) && value > 0) {
        maxChatHistoryMessagesBytes = value;
    }
};
exports.__setMaxChatHistoryMessagesBytesForTest = __setMaxChatHistoryMessagesBytesForTest;
exports.TICK_INTERVAL_MS = 30000;
exports.HEALTH_REFRESH_INTERVAL_MS = 60000;
exports.DEDUPE_TTL_MS = 5 * 60000;
exports.DEDUPE_MAX = 1000;
