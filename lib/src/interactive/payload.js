"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeInteractiveReply = normalizeInteractiveReply;
exports.hasInteractiveReplyBlocks = hasInteractiveReplyBlocks;
exports.hasReplyChannelData = hasReplyChannelData;
exports.hasReplyContent = hasReplyContent;
exports.hasReplyPayloadContent = hasReplyPayloadContent;
exports.resolveInteractiveTextFallback = resolveInteractiveTextFallback;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeButtonStyle(value) {
    const style = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return style === "primary" || style === "secondary" || style === "success" || style === "danger"
        ? style
        : undefined;
}
function normalizeInteractiveButton(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return undefined;
    }
    const record = raw;
    const label = (0, string_coerce_js_1.normalizeOptionalString)(record.label) ?? (0, string_coerce_js_1.normalizeOptionalString)(record.text);
    const value = (0, string_coerce_js_1.normalizeOptionalString)(record.value) ??
        (0, string_coerce_js_1.normalizeOptionalString)(record.callbackData) ??
        (0, string_coerce_js_1.normalizeOptionalString)(record.callback_data);
    if (!label || !value) {
        return undefined;
    }
    return {
        label,
        value,
        style: normalizeButtonStyle(record.style),
    };
}
function normalizeInteractiveOption(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return undefined;
    }
    const record = raw;
    const label = (0, string_coerce_js_1.normalizeOptionalString)(record.label) ?? (0, string_coerce_js_1.normalizeOptionalString)(record.text);
    const value = (0, string_coerce_js_1.normalizeOptionalString)(record.value);
    if (!label || !value) {
        return undefined;
    }
    return { label, value };
}
function normalizeInteractiveBlock(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return undefined;
    }
    const record = raw;
    const type = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(record.type);
    if (type === "text") {
        const text = (0, string_coerce_js_1.normalizeOptionalString)(record.text);
        return text ? { type: "text", text } : undefined;
    }
    if (type === "buttons") {
        const buttons = Array.isArray(record.buttons)
            ? record.buttons
                .map((entry) => normalizeInteractiveButton(entry))
                .filter((entry) => Boolean(entry))
            : [];
        return buttons.length > 0 ? { type: "buttons", buttons } : undefined;
    }
    if (type === "select") {
        const options = Array.isArray(record.options)
            ? record.options
                .map((entry) => normalizeInteractiveOption(entry))
                .filter((entry) => Boolean(entry))
            : [];
        return options.length > 0
            ? {
                type: "select",
                placeholder: (0, string_coerce_js_1.normalizeOptionalString)(record.placeholder),
                options,
            }
            : undefined;
    }
    return undefined;
}
function normalizeInteractiveReply(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return undefined;
    }
    const record = raw;
    const blocks = Array.isArray(record.blocks)
        ? record.blocks
            .map((entry) => normalizeInteractiveBlock(entry))
            .filter((entry) => Boolean(entry))
        : [];
    return blocks.length > 0 ? { blocks } : undefined;
}
function hasInteractiveReplyBlocks(value) {
    return Boolean(normalizeInteractiveReply(value));
}
function hasReplyChannelData(value) {
    return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}
function hasReplyContent(params) {
    const text = (0, string_coerce_js_1.normalizeOptionalString)(params.text);
    const mediaUrl = (0, string_coerce_js_1.normalizeOptionalString)(params.mediaUrl);
    return Boolean(text ||
        mediaUrl ||
        params.mediaUrls?.some((entry) => Boolean((0, string_coerce_js_1.normalizeOptionalString)(entry))) ||
        hasInteractiveReplyBlocks(params.interactive) ||
        params.hasChannelData ||
        params.extraContent);
}
function hasReplyPayloadContent(payload, options) {
    return hasReplyContent({
        text: options?.trimText ? payload.text?.trim() : payload.text,
        mediaUrl: payload.mediaUrl,
        mediaUrls: payload.mediaUrls,
        interactive: payload.interactive,
        hasChannelData: options?.hasChannelData ?? hasReplyChannelData(payload.channelData),
        extraContent: options?.extraContent,
    });
}
function resolveInteractiveTextFallback(params) {
    const text = (0, string_coerce_js_1.normalizeOptionalString)(params.text);
    if (text) {
        return params.text;
    }
    const interactiveText = (params.interactive?.blocks ?? [])
        .filter((block) => block.type === "text")
        .map((block) => block.text.trim())
        .filter(Boolean)
        .join("\n\n");
    return interactiveText || params.text;
}
