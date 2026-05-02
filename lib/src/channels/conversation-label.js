"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConversationLabel = resolveConversationLabel;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const chat_type_js_1 = require("./chat-type.js");
function extractConversationId(from) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(from);
    if (!trimmed) {
        return undefined;
    }
    const parts = trimmed.split(":").filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1] : trimmed;
}
function shouldAppendId(id) {
    if (/^[0-9]+$/.test(id)) {
        return true;
    }
    if (id.includes("@g.us")) {
        return true;
    }
    return false;
}
function resolveConversationLabel(ctx) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ConversationLabel);
    if (explicit) {
        return explicit;
    }
    const threadLabel = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ThreadLabel);
    if (threadLabel) {
        return threadLabel;
    }
    const chatType = (0, chat_type_js_1.normalizeChatType)(ctx.ChatType);
    if (chatType === "direct") {
        return (0, string_coerce_js_1.normalizeOptionalString)(ctx.SenderName) ?? (0, string_coerce_js_1.normalizeOptionalString)(ctx.From);
    }
    const base = (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupChannel) ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSubject) ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSpace) ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.From) ||
        "";
    if (!base) {
        return undefined;
    }
    const id = extractConversationId(ctx.From);
    if (!id) {
        return base;
    }
    if (!shouldAppendId(id)) {
        return base;
    }
    if (base === id) {
        return base;
    }
    if (base.includes(id)) {
        return base;
    }
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(base).includes(" id:")) {
        return base;
    }
    if (base.startsWith("#") || base.startsWith("@")) {
        return base;
    }
    return `${base} id:${id}`;
}
