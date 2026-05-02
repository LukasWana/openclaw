"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSessionDeliveryFields = exports.normalizeDeliveryContext = exports.mergeDeliveryContext = exports.deliveryContextKey = exports.deliveryContextFromSession = void 0;
exports.formatConversationTarget = formatConversationTarget;
exports.resolveConversationDeliveryTarget = resolveConversationDeliveryTarget;
const index_js_1 = require("../channels/plugins/index.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("./message-channel.js");
var delivery_context_shared_js_1 = require("./delivery-context.shared.js");
Object.defineProperty(exports, "deliveryContextFromSession", { enumerable: true, get: function () { return delivery_context_shared_js_1.deliveryContextFromSession; } });
Object.defineProperty(exports, "deliveryContextKey", { enumerable: true, get: function () { return delivery_context_shared_js_1.deliveryContextKey; } });
Object.defineProperty(exports, "mergeDeliveryContext", { enumerable: true, get: function () { return delivery_context_shared_js_1.mergeDeliveryContext; } });
Object.defineProperty(exports, "normalizeDeliveryContext", { enumerable: true, get: function () { return delivery_context_shared_js_1.normalizeDeliveryContext; } });
Object.defineProperty(exports, "normalizeSessionDeliveryFields", { enumerable: true, get: function () { return delivery_context_shared_js_1.normalizeSessionDeliveryFields; } });
function formatConversationTarget(params) {
    const channel = typeof params.channel === "string"
        ? ((0, message_channel_js_1.normalizeMessageChannel)(params.channel) ?? params.channel.trim())
        : undefined;
    const conversationId = typeof params.conversationId === "number" && Number.isFinite(params.conversationId)
        ? String(Math.trunc(params.conversationId))
        : typeof params.conversationId === "string"
            ? (0, string_coerce_js_1.normalizeOptionalString)(params.conversationId)
            : undefined;
    if (!channel || !conversationId) {
        return undefined;
    }
    const parentConversationId = typeof params.parentConversationId === "number" && Number.isFinite(params.parentConversationId)
        ? String(Math.trunc(params.parentConversationId))
        : typeof params.parentConversationId === "string"
            ? (0, string_coerce_js_1.normalizeOptionalString)(params.parentConversationId)
            : undefined;
    const pluginTarget = (0, index_js_1.normalizeChannelId)(channel)
        ? (0, index_js_1.getChannelPlugin)((0, index_js_1.normalizeChannelId)(channel))?.messaging?.resolveDeliveryTarget?.({
            conversationId,
            parentConversationId,
        })
        : null;
    if (pluginTarget?.to?.trim()) {
        return pluginTarget.to.trim();
    }
    return `channel:${conversationId}`;
}
function resolveConversationDeliveryTarget(params) {
    const channel = typeof params.channel === "string"
        ? ((0, message_channel_js_1.normalizeMessageChannel)(params.channel) ?? params.channel.trim())
        : undefined;
    const conversationId = typeof params.conversationId === "number" && Number.isFinite(params.conversationId)
        ? String(Math.trunc(params.conversationId))
        : typeof params.conversationId === "string"
            ? (0, string_coerce_js_1.normalizeOptionalString)(params.conversationId)
            : undefined;
    const parentConversationId = typeof params.parentConversationId === "number" && Number.isFinite(params.parentConversationId)
        ? String(Math.trunc(params.parentConversationId))
        : typeof params.parentConversationId === "string"
            ? (0, string_coerce_js_1.normalizeOptionalString)(params.parentConversationId)
            : undefined;
    const isThreadChild = conversationId && parentConversationId && parentConversationId !== conversationId;
    if (channel && isThreadChild) {
        if (channel === "matrix") {
            return {
                to: `room:${parentConversationId}`,
                threadId: conversationId,
            };
        }
        if (channel === "slack" || channel === "mattermost" || channel === "telegram") {
            return {
                to: `channel:${parentConversationId}`,
                threadId: conversationId,
            };
        }
    }
    const pluginTarget = channel && conversationId
        ? (0, index_js_1.getChannelPlugin)((0, index_js_1.normalizeChannelId)(channel) ?? channel)?.messaging?.resolveDeliveryTarget?.({
            conversationId,
            parentConversationId,
        })
        : null;
    if (pluginTarget) {
        return {
            ...(pluginTarget.to?.trim() ? { to: pluginTarget.to.trim() } : {}),
            ...(pluginTarget.threadId?.trim() ? { threadId: pluginTarget.threadId.trim() } : {}),
        };
    }
    const to = formatConversationTarget(params);
    return { to };
}
