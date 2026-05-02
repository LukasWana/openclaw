"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractMessageText = extractMessageText;
const chat_history_text_js_1 = require("../../agents/tools/chat-history-text.js");
const chat_content_js_1 = require("../../shared/chat-content.js");
function extractMessageText(message) {
    const role = typeof message.role === "string" ? message.role : "";
    const shouldSanitize = role === "assistant";
    const text = (0, chat_content_js_1.extractTextFromChatContent)(message.content, {
        sanitizeText: shouldSanitize ? chat_history_text_js_1.sanitizeTextContent : undefined,
    });
    return text ? { role, text } : null;
}
