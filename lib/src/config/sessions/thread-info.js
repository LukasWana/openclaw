"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSessionThreadInfo = parseSessionThreadInfo;
exports.parseSessionThreadInfoFast = parseSessionThreadInfoFast;
const session_conversation_js_1 = require("../../channels/plugins/session-conversation.js");
const session_thread_info_loaded_js_1 = require("../../channels/plugins/session-thread-info-loaded.js");
/**
 * Extract deliveryContext and threadId from a sessionKey.
 * Supports generic :thread: suffixes plus plugin-owned thread/session grammars.
 */
function parseSessionThreadInfo(sessionKey) {
    return (0, session_conversation_js_1.resolveSessionThreadInfo)(sessionKey);
}
function parseSessionThreadInfoFast(sessionKey) {
    return (0, session_thread_info_loaded_js_1.resolveLoadedSessionThreadInfo)(sessionKey);
}
