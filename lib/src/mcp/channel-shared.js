"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toText = exports.ClaudePermissionRequestSchema = void 0;
exports.resolveMessageId = resolveMessageId;
exports.summarizeResult = summarizeResult;
exports.resolveConversationChannel = resolveConversationChannel;
exports.toConversation = toConversation;
exports.matchEventFilter = matchEventFilter;
exports.extractAttachmentsFromMessage = extractAttachmentsFromMessage;
exports.normalizeApprovalId = normalizeApprovalId;
const zod_1 = require("zod");
const string_coerce_js_1 = require("../shared/string-coerce.js");
Object.defineProperty(exports, "toText", { enumerable: true, get: function () { return string_coerce_js_1.normalizeOptionalString; } });
const message_channel_js_1 = require("../utils/message-channel.js");
exports.ClaudePermissionRequestSchema = zod_1.z.object({
    method: zod_1.z.literal("notifications/claude/channel/permission_request"),
    params: zod_1.z.object({
        request_id: zod_1.z.string(),
        tool_name: zod_1.z.string(),
        description: zod_1.z.string(),
        input_preview: zod_1.z.string(),
    }),
});
function resolveMessageId(entry) {
    return ((0, string_coerce_js_1.normalizeOptionalString)(entry.id) ??
        (entry.__openclaw && typeof entry.__openclaw === "object"
            ? (0, string_coerce_js_1.normalizeOptionalString)(entry.__openclaw.id)
            : undefined));
}
function summarizeResult(label, count) {
    return {
        content: [{ type: "text", text: `${label}: ${count}` }],
    };
}
function resolveConversationChannel(row) {
    return (0, message_channel_js_1.normalizeMessageChannel)((0, string_coerce_js_1.normalizeOptionalString)(row.deliveryContext?.channel) ??
        (0, string_coerce_js_1.normalizeOptionalString)(row.lastChannel) ??
        (0, string_coerce_js_1.normalizeOptionalString)(row.channel) ??
        (0, string_coerce_js_1.normalizeOptionalString)(row.origin?.provider));
}
function toConversation(row) {
    const channel = resolveConversationChannel(row);
    const to = (0, string_coerce_js_1.normalizeOptionalString)(row.deliveryContext?.to) ?? (0, string_coerce_js_1.normalizeOptionalString)(row.lastTo);
    if (!channel || !to) {
        return null;
    }
    return {
        sessionKey: row.key,
        channel,
        to,
        accountId: (0, string_coerce_js_1.normalizeOptionalString)(row.deliveryContext?.accountId) ??
            (0, string_coerce_js_1.normalizeOptionalString)(row.lastAccountId) ??
            (0, string_coerce_js_1.normalizeOptionalString)(row.origin?.accountId),
        threadId: row.deliveryContext?.threadId ?? row.lastThreadId ?? row.origin?.threadId,
        label: (0, string_coerce_js_1.normalizeOptionalString)(row.label),
        displayName: (0, string_coerce_js_1.normalizeOptionalString)(row.displayName),
        derivedTitle: (0, string_coerce_js_1.normalizeOptionalString)(row.derivedTitle),
        lastMessagePreview: (0, string_coerce_js_1.normalizeOptionalString)(row.lastMessagePreview),
        updatedAt: typeof row.updatedAt === "number" ? row.updatedAt : null,
    };
}
function matchEventFilter(event, filter) {
    if (event.cursor <= filter.afterCursor) {
        return false;
    }
    if (!filter.sessionKey) {
        return true;
    }
    return "sessionKey" in event && event.sessionKey === filter.sessionKey;
}
function extractAttachmentsFromMessage(message) {
    if (!message || typeof message !== "object") {
        return [];
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return [];
    }
    return content.filter((entry) => {
        if (!entry || typeof entry !== "object") {
            return false;
        }
        return (0, string_coerce_js_1.normalizeOptionalString)(entry.type) !== "text";
    });
}
function normalizeApprovalId(value) {
    const id = (0, string_coerce_js_1.normalizeOptionalString)(value);
    return id ? id.trim() : undefined;
}
