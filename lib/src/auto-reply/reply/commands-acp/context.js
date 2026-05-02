"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAcpCommandChannel = resolveAcpCommandChannel;
exports.resolveAcpCommandAccountId = resolveAcpCommandAccountId;
exports.resolveAcpCommandThreadId = resolveAcpCommandThreadId;
exports.resolveAcpCommandConversationId = resolveAcpCommandConversationId;
exports.resolveAcpCommandParentConversationId = resolveAcpCommandParentConversationId;
exports.resolveAcpCommandBindingContext = resolveAcpCommandBindingContext;
const conversation_id_js_1 = require("../../../acp/conversation-id.js");
const session_binding_normalization_js_1 = require("../../../infra/outbound/session-binding-normalization.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const conversation_binding_input_js_1 = require("../conversation-binding-input.js");
function resolveAcpCommandChannel(params) {
    const resolved = (0, conversation_binding_input_js_1.resolveConversationBindingChannelFromMessage)(params.ctx, params.command.channel);
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, conversation_id_js_1.normalizeConversationText)(resolved));
}
function resolveAcpCommandAccountId(params) {
    return (0, conversation_binding_input_js_1.resolveConversationBindingAccountIdFromMessage)({
        ctx: params.ctx,
        cfg: params.cfg,
        commandChannel: params.command.channel,
    });
}
function resolveAcpCommandThreadId(params) {
    return (0, conversation_binding_input_js_1.resolveConversationBindingThreadIdFromMessage)(params.ctx);
}
function resolveAcpCommandConversationRef(params) {
    const resolved = (0, conversation_binding_input_js_1.resolveConversationBindingContextFromAcpCommand)(params);
    if (!resolved) {
        return null;
    }
    return (0, session_binding_normalization_js_1.normalizeConversationTargetRef)({
        conversationId: resolved.conversationId,
        parentConversationId: resolved.parentConversationId,
    });
}
function resolveAcpCommandConversationId(params) {
    return resolveAcpCommandConversationRef(params)?.conversationId;
}
function resolveAcpCommandParentConversationId(params) {
    return resolveAcpCommandConversationRef(params)?.parentConversationId;
}
function resolveAcpCommandBindingContext(params) {
    const conversationRef = resolveAcpCommandConversationRef(params);
    if (!conversationRef) {
        return {
            channel: resolveAcpCommandChannel(params),
            accountId: resolveAcpCommandAccountId(params),
            threadId: resolveAcpCommandThreadId(params),
        };
    }
    return {
        channel: resolveAcpCommandChannel(params),
        accountId: resolveAcpCommandAccountId(params),
        threadId: resolveAcpCommandThreadId(params),
        conversationId: conversationRef.conversationId,
        ...(conversationRef.parentConversationId
            ? { parentConversationId: conversationRef.parentConversationId }
            : {}),
    };
}
