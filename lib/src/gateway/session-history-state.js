"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionHistorySseState = void 0;
exports.resolveMessageSeq = resolveMessageSeq;
exports.paginateSessionMessages = paginateSessionMessages;
exports.buildSessionHistorySnapshot = buildSessionHistorySnapshot;
const chat_js_1 = require("./server-methods/chat.js");
const session_utils_js_1 = require("./session-utils.js");
function resolveCursorSeq(cursor) {
    if (!cursor) {
        return undefined;
    }
    const normalized = cursor.startsWith("seq:") ? cursor.slice(4) : cursor;
    const value = Number.parseInt(normalized, 10);
    return Number.isFinite(value) && value > 0 ? value : undefined;
}
function toSessionHistoryMessages(messages) {
    return messages.filter((message) => Boolean(message) && typeof message === "object" && !Array.isArray(message));
}
function buildPaginatedSessionHistory(params) {
    return {
        items: params.messages,
        messages: params.messages,
        hasMore: params.hasMore,
        ...(params.nextCursor ? { nextCursor: params.nextCursor } : {}),
    };
}
function resolveMessageSeq(message) {
    const seq = message?.__openclaw?.seq;
    return typeof seq === "number" && Number.isFinite(seq) && seq > 0 ? seq : undefined;
}
function paginateSessionMessages(messages, limit, cursor) {
    const cursorSeq = resolveCursorSeq(cursor);
    let endExclusive = messages.length;
    if (typeof cursorSeq === "number") {
        endExclusive = messages.findIndex((message, index) => {
            const seq = resolveMessageSeq(message);
            if (typeof seq === "number") {
                return seq >= cursorSeq;
            }
            return index + 1 >= cursorSeq;
        });
        if (endExclusive < 0) {
            endExclusive = messages.length;
        }
    }
    const start = typeof limit === "number" && limit > 0 ? Math.max(0, endExclusive - limit) : 0;
    const paginatedMessages = messages.slice(start, endExclusive);
    const firstSeq = resolveMessageSeq(paginatedMessages[0]);
    return buildPaginatedSessionHistory({
        messages: paginatedMessages,
        hasMore: start > 0,
        ...(start > 0 && typeof firstSeq === "number" ? { nextCursor: String(firstSeq) } : {}),
    });
}
function buildSessionHistorySnapshot(params) {
    const history = paginateSessionMessages(toSessionHistoryMessages((0, chat_js_1.sanitizeChatHistoryMessages)(params.rawMessages, params.maxChars ?? chat_js_1.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS)), params.limit, params.cursor);
    const rawHistoryMessages = toSessionHistoryMessages(params.rawMessages);
    return {
        history,
        rawTranscriptSeq: resolveMessageSeq(rawHistoryMessages.at(-1)) ?? rawHistoryMessages.length,
    };
}
class SessionHistorySseState {
    static fromRawSnapshot(params) {
        return new SessionHistorySseState({
            target: params.target,
            maxChars: params.maxChars,
            limit: params.limit,
            cursor: params.cursor,
            initialRawMessages: params.rawMessages,
        });
    }
    constructor(params) {
        this.target = params.target;
        this.maxChars = params.maxChars ?? chat_js_1.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS;
        this.limit = params.limit;
        this.cursor = params.cursor;
        const rawMessages = params.initialRawMessages ?? this.readRawMessages();
        const snapshot = buildSessionHistorySnapshot({
            rawMessages,
            maxChars: this.maxChars,
            limit: this.limit,
            cursor: this.cursor,
        });
        this.sentHistory = snapshot.history;
        this.rawTranscriptSeq = snapshot.rawTranscriptSeq;
    }
    snapshot() {
        return this.sentHistory;
    }
    appendInlineMessage(update) {
        if (this.limit !== undefined || this.cursor !== undefined) {
            return null;
        }
        this.rawTranscriptSeq += 1;
        const nextMessage = (0, session_utils_js_1.attachOpenClawTranscriptMeta)(update.message, {
            ...(typeof update.messageId === "string" ? { id: update.messageId } : {}),
            seq: this.rawTranscriptSeq,
        });
        const sanitized = (0, chat_js_1.sanitizeChatHistoryMessages)([nextMessage], this.maxChars);
        if (sanitized.length === 0) {
            return null;
        }
        const [sanitizedMessage] = toSessionHistoryMessages(sanitized);
        if (!sanitizedMessage) {
            return null;
        }
        const nextMessages = [...this.sentHistory.messages, sanitizedMessage];
        this.sentHistory = buildPaginatedSessionHistory({
            messages: nextMessages,
            hasMore: false,
        });
        return {
            message: sanitizedMessage,
            messageSeq: resolveMessageSeq(sanitizedMessage),
        };
    }
    refresh() {
        const snapshot = buildSessionHistorySnapshot({
            rawMessages: this.readRawMessages(),
            maxChars: this.maxChars,
            limit: this.limit,
            cursor: this.cursor,
        });
        this.rawTranscriptSeq = snapshot.rawTranscriptSeq;
        this.sentHistory = snapshot.history;
        return snapshot.history;
    }
    readRawMessages() {
        return (0, session_utils_js_1.readSessionMessages)(this.target.sessionId, this.target.storePath, this.target.sessionFile);
    }
}
exports.SessionHistorySseState = SessionHistorySseState;
