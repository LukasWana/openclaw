"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConversationBindingContextFromMessage = resolveConversationBindingContextFromMessage;
exports.resolveConversationBindingContextFromAcpCommand = resolveConversationBindingContextFromAcpCommand;
exports.resolveConversationBindingChannelFromMessage = resolveConversationBindingChannelFromMessage;
exports.resolveConversationBindingAccountIdFromMessage = resolveConversationBindingAccountIdFromMessage;
exports.resolveConversationBindingThreadIdFromMessage = resolveConversationBindingThreadIdFromMessage;
const conversation_id_js_1 = require("../../acp/conversation-id.js");
const conversation_binding_context_js_1 = require("../../channels/conversation-binding-context.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveBindingChannel(ctx, commandChannel) {
    const raw = ctx.OriginatingChannel ?? commandChannel ?? ctx.Surface ?? ctx.Provider;
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, conversation_id_js_1.normalizeConversationText)(raw));
}
function resolveBindingAccountId(params) {
    const channel = resolveBindingChannel(params.ctx, params.commandChannel);
    const plugin = (0, runtime_js_1.getActivePluginChannelRegistry)()?.channels.find((entry) => entry.plugin.id === channel)?.plugin;
    const accountId = (0, conversation_id_js_1.normalizeConversationText)(params.ctx.AccountId);
    return (accountId ||
        (0, conversation_id_js_1.normalizeConversationText)(plugin?.config.defaultAccountId?.(params.cfg)) ||
        "default");
}
function resolveBindingThreadId(threadId) {
    const normalized = threadId != null ? (0, conversation_id_js_1.normalizeConversationText)(String(threadId)) : undefined;
    return normalized || undefined;
}
function resolveConversationBindingContextFromMessage(params) {
    const channel = resolveBindingChannel(params.ctx);
    return (0, conversation_binding_context_js_1.resolveConversationBindingContext)({
        cfg: params.cfg,
        channel,
        accountId: resolveBindingAccountId({
            ctx: params.ctx,
            cfg: params.cfg,
            commandChannel: channel,
        }),
        chatType: params.ctx.ChatType,
        threadId: resolveBindingThreadId(params.ctx.MessageThreadId),
        threadParentId: params.ctx.ThreadParentId,
        senderId: params.senderId ?? params.ctx.SenderId,
        sessionKey: params.sessionKey ?? params.ctx.SessionKey,
        parentSessionKey: params.parentSessionKey ?? params.ctx.ParentSessionKey,
        from: params.ctx.From,
        originatingTo: params.ctx.OriginatingTo,
        commandTo: params.commandTo,
        fallbackTo: params.ctx.To,
        nativeChannelId: params.ctx.NativeChannelId,
    });
}
function resolveConversationBindingContextFromAcpCommand(params) {
    return resolveConversationBindingContextFromMessage({
        cfg: params.cfg,
        ctx: params.ctx,
        senderId: params.command.senderId,
        sessionKey: params.sessionKey,
        parentSessionKey: params.ctx.ParentSessionKey,
        commandTo: params.command.to,
    });
}
function resolveConversationBindingChannelFromMessage(ctx, commandChannel) {
    return resolveBindingChannel(ctx, commandChannel);
}
function resolveConversationBindingAccountIdFromMessage(params) {
    return resolveBindingAccountId(params);
}
function resolveConversationBindingThreadIdFromMessage(ctx) {
    return resolveBindingThreadId(ctx.MessageThreadId);
}
