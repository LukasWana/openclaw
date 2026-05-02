"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripToolMessages = stripToolMessages;
exports.sanitizeTextContent = sanitizeTextContent;
exports.hasAssistantPhaseMetadata = hasAssistantPhaseMetadata;
exports.extractAssistantText = extractAssistantText;
const chat_message_content_js_1 = require("../../shared/chat-message-content.js");
const assistant_visible_text_js_1 = require("../../shared/text/assistant-visible-text.js");
const sanitize_user_facing_text_js_1 = require("../pi-embedded-helpers/sanitize-user-facing-text.js");
function stripToolMessages(messages) {
    return messages.filter((msg) => {
        if (!msg || typeof msg !== "object") {
            return true;
        }
        const role = msg.role;
        return role !== "toolResult" && role !== "tool";
    });
}
/**
 * Sanitize text content to strip tool call markers and thinking tags.
 * This ensures user-facing text doesn't leak internal tool representations.
 */
function sanitizeTextContent(text) {
    return (0, assistant_visible_text_js_1.sanitizeAssistantVisibleTextWithProfile)(text, "history");
}
function hasAssistantPhaseMetadata(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    if (message.role !== "assistant") {
        return false;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return false;
    }
    return content.some((block) => block &&
        typeof block === "object" &&
        typeof block.textSignature === "string");
}
function extractAssistantText(message) {
    if (!message || typeof message !== "object") {
        return undefined;
    }
    if (message.role !== "assistant") {
        return undefined;
    }
    const joined = (0, chat_message_content_js_1.extractAssistantTextForPhase)(message, {
        phase: "final_answer",
        sanitizeText: sanitizeTextContent,
        joinWith: "",
    }) ??
        (0, chat_message_content_js_1.extractAssistantTextForPhase)(message, {
            sanitizeText: sanitizeTextContent,
            joinWith: "",
        });
    const stopReason = message.stopReason;
    // Gate on stopReason only — a non-error response with a stale/background errorMessage
    // should not have its content rewritten with error templates (#13935).
    const errorContext = stopReason === "error";
    return joined ? (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(joined, { errorContext }) : undefined;
}
