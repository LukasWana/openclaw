"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripEnvelope = void 0;
exports.stripEnvelopeFromMessage = stripEnvelopeFromMessage;
exports.stripEnvelopeFromMessages = stripEnvelopeFromMessages;
const strip_inbound_meta_js_1 = require("../auto-reply/reply/strip-inbound-meta.js");
const chat_envelope_js_1 = require("../shared/chat-envelope.js");
Object.defineProperty(exports, "stripEnvelope", { enumerable: true, get: function () { return chat_envelope_js_1.stripEnvelope; } });
const string_coerce_js_1 = require("../shared/string-coerce.js");
function extractMessageSenderLabel(entry) {
    if (typeof entry.senderLabel === "string" && entry.senderLabel.trim()) {
        return entry.senderLabel.trim();
    }
    if (typeof entry.content === "string") {
        return (0, strip_inbound_meta_js_1.extractInboundSenderLabel)(entry.content);
    }
    if (Array.isArray(entry.content)) {
        for (const item of entry.content) {
            if (!item || typeof item !== "object") {
                continue;
            }
            const text = item.text;
            if (typeof text !== "string") {
                continue;
            }
            const senderLabel = (0, strip_inbound_meta_js_1.extractInboundSenderLabel)(text);
            if (senderLabel) {
                return senderLabel;
            }
        }
    }
    if (typeof entry.text === "string") {
        return (0, strip_inbound_meta_js_1.extractInboundSenderLabel)(entry.text);
    }
    return null;
}
function stripEnvelopeFromContentWithRole(content, stripUserEnvelope) {
    let changed = false;
    const next = content.map((item) => {
        if (!item || typeof item !== "object") {
            return item;
        }
        const entry = item;
        if (entry.type !== "text" || typeof entry.text !== "string") {
            return item;
        }
        const inboundStripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(entry.text);
        const stripped = stripUserEnvelope
            ? (0, chat_envelope_js_1.stripMessageIdHints)((0, chat_envelope_js_1.stripEnvelope)(inboundStripped))
            : inboundStripped;
        if (stripped === entry.text) {
            return item;
        }
        changed = true;
        return {
            ...entry,
            text: stripped,
        };
    });
    return { content: next, changed };
}
function stripEnvelopeFromMessage(message) {
    if (!message || typeof message !== "object") {
        return message;
    }
    const entry = message;
    const role = typeof entry.role === "string" ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(entry.role) : "";
    const stripUserEnvelope = role === "user";
    let changed = false;
    const next = { ...entry };
    const senderLabel = stripUserEnvelope ? extractMessageSenderLabel(entry) : null;
    if (senderLabel && entry.senderLabel !== senderLabel) {
        next.senderLabel = senderLabel;
        changed = true;
    }
    if (typeof entry.content === "string") {
        const inboundStripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(entry.content);
        const stripped = stripUserEnvelope
            ? (0, chat_envelope_js_1.stripMessageIdHints)((0, chat_envelope_js_1.stripEnvelope)(inboundStripped))
            : inboundStripped;
        if (stripped !== entry.content) {
            next.content = stripped;
            changed = true;
        }
    }
    else if (Array.isArray(entry.content)) {
        const updated = stripEnvelopeFromContentWithRole(entry.content, stripUserEnvelope);
        if (updated.changed) {
            next.content = updated.content;
            changed = true;
        }
    }
    else if (typeof entry.text === "string") {
        const inboundStripped = (0, strip_inbound_meta_js_1.stripInboundMetadata)(entry.text);
        const stripped = stripUserEnvelope
            ? (0, chat_envelope_js_1.stripMessageIdHints)((0, chat_envelope_js_1.stripEnvelope)(inboundStripped))
            : inboundStripped;
        if (stripped !== entry.text) {
            next.text = stripped;
            changed = true;
        }
    }
    return changed ? next : message;
}
function stripEnvelopeFromMessages(messages) {
    if (messages.length === 0) {
        return messages;
    }
    let changed = false;
    const next = messages.map((message) => {
        const stripped = stripEnvelopeFromMessage(message);
        if (stripped !== message) {
            changed = true;
        }
        return stripped;
    });
    return changed ? next : messages;
}
