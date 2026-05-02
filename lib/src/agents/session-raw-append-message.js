"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRawSessionAppendMessage = getRawSessionAppendMessage;
exports.setRawSessionAppendMessage = setRawSessionAppendMessage;
const RAW_APPEND_MESSAGE = Symbol("openclaw.session.rawAppendMessage");
/**
 * Return the unguarded appendMessage implementation for a session manager.
 */
function getRawSessionAppendMessage(sessionManager) {
    const rawAppend = sessionManager[RAW_APPEND_MESSAGE];
    return rawAppend ?? sessionManager.appendMessage.bind(sessionManager);
}
function setRawSessionAppendMessage(sessionManager, appendMessage) {
    sessionManager[RAW_APPEND_MESSAGE] = appendMessage;
}
