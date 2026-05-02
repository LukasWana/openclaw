"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatOutboundDeliverySummary = formatOutboundDeliverySummary;
exports.buildOutboundDeliveryJson = buildOutboundDeliveryJson;
exports.formatGatewaySummary = formatGatewaySummary;
const chat_meta_js_1 = require("../../channels/chat-meta.js");
const index_js_1 = require("../../channels/plugins/index.js");
const registry_js_1 = require("../../channels/registry.js");
const resolveChannelLabel = (channel) => {
    const pluginLabel = (0, index_js_1.getChannelPlugin)(channel)?.meta.label;
    if (pluginLabel) {
        return pluginLabel;
    }
    const normalized = (0, registry_js_1.normalizeChatChannelId)(channel);
    if (normalized) {
        return (0, chat_meta_js_1.getChatChannelMeta)(normalized).label;
    }
    return channel;
};
function formatOutboundDeliverySummary(channel, result) {
    if (!result) {
        return `✅ Sent via ${resolveChannelLabel(channel)}. Message ID: unknown`;
    }
    const label = resolveChannelLabel(result.channel);
    const base = `✅ Sent via ${label}. Message ID: ${result.messageId}`;
    if ("chatId" in result) {
        return `${base} (chat ${result.chatId})`;
    }
    if ("channelId" in result) {
        return `${base} (channel ${result.channelId})`;
    }
    if ("roomId" in result) {
        return `${base} (room ${result.roomId})`;
    }
    if ("conversationId" in result) {
        return `${base} (conversation ${result.conversationId})`;
    }
    return base;
}
function buildOutboundDeliveryJson(params) {
    const { channel, to, result } = params;
    const messageId = result?.messageId ?? "unknown";
    const payload = {
        channel,
        via: params.via ?? "direct",
        to,
        messageId,
        mediaUrl: params.mediaUrl ?? null,
    };
    if (result && "chatId" in result && result.chatId !== undefined) {
        payload.chatId = result.chatId;
    }
    if (result && "channelId" in result && result.channelId !== undefined) {
        payload.channelId = result.channelId;
    }
    if (result && "roomId" in result && result.roomId !== undefined) {
        payload.roomId = result.roomId;
    }
    if (result && "conversationId" in result && result.conversationId !== undefined) {
        payload.conversationId = result.conversationId;
    }
    if (result && "timestamp" in result && result.timestamp !== undefined) {
        payload.timestamp = result.timestamp;
    }
    if (result && "toJid" in result && result.toJid !== undefined) {
        payload.toJid = result.toJid;
    }
    if (result && "meta" in result && result.meta !== undefined) {
        payload.meta = result.meta;
    }
    return payload;
}
function formatGatewaySummary(params) {
    const action = params.action ?? "Sent";
    const channelSuffix = params.channel ? ` (${params.channel})` : "";
    const messageId = params.messageId ?? "unknown";
    return `✅ ${action} via gateway${channelSuffix}. Message ID: ${messageId}`;
}
