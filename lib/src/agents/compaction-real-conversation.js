"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOL_RESULT_REAL_CONVERSATION_LOOKBACK = void 0;
exports.hasMeaningfulConversationContent = hasMeaningfulConversationContent;
exports.isRealConversationMessage = isRealConversationMessage;
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const tokens_js_1 = require("../auto-reply/tokens.js");
exports.TOOL_RESULT_REAL_CONVERSATION_LOOKBACK = 20;
const NON_CONVERSATION_BLOCK_TYPES = new Set([
    "toolCall",
    "toolUse",
    "functionCall",
    "thinking",
    "reasoning",
]);
function hasMeaningfulText(text) {
    const trimmed = text.trim();
    if (!trimmed) {
        return false;
    }
    if ((0, tokens_js_1.isSilentReplyText)(trimmed)) {
        return false;
    }
    const heartbeat = (0, heartbeat_js_1.stripHeartbeatToken)(trimmed, { mode: "message" });
    if (heartbeat.didStrip) {
        return heartbeat.text.trim().length > 0;
    }
    return true;
}
function hasMeaningfulConversationContent(message) {
    const content = message.content;
    if (typeof content === "string") {
        return hasMeaningfulText(content);
    }
    if (!Array.isArray(content)) {
        return false;
    }
    let sawMeaningfulNonTextBlock = false;
    for (const block of content) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const type = block.type;
        if (type !== "text") {
            // Tool-call metadata and internal reasoning blocks do not make a
            // heartbeat-only transcript count as real conversation.
            if (typeof type === "string" && NON_CONVERSATION_BLOCK_TYPES.has(type)) {
                continue;
            }
            sawMeaningfulNonTextBlock = true;
            continue;
        }
        const text = block.text;
        if (typeof text !== "string") {
            continue;
        }
        if (hasMeaningfulText(text)) {
            return true;
        }
    }
    return sawMeaningfulNonTextBlock;
}
function isRealConversationMessage(message, messages, index) {
    if (message.role === "user" || message.role === "assistant") {
        return hasMeaningfulConversationContent(message);
    }
    if (message.role !== "toolResult") {
        return false;
    }
    const start = Math.max(0, index - exports.TOOL_RESULT_REAL_CONVERSATION_LOOKBACK);
    for (let i = index - 1; i >= start; i -= 1) {
        const candidate = messages[i];
        if (!candidate || candidate.role !== "user") {
            continue;
        }
        if (hasMeaningfulConversationContent(candidate)) {
            return true;
        }
    }
    return false;
}
