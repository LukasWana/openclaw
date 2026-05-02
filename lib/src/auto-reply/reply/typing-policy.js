"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRunTypingPolicy = resolveRunTypingPolicy;
const message_channel_js_1 = require("../../utils/message-channel.js");
function resolveRunTypingPolicy(params) {
    const typingPolicy = params.isHeartbeat
        ? "heartbeat"
        : params.originatingChannel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL
            ? "internal_webchat"
            : params.systemEvent
                ? "system_event"
                : (params.requestedPolicy ?? "auto");
    const suppressTyping = params.suppressTyping === true ||
        typingPolicy === "heartbeat" ||
        typingPolicy === "system_event" ||
        typingPolicy === "internal_webchat";
    return { typingPolicy, suppressTyping };
}
