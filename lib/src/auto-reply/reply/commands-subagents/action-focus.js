"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsFocusAction = handleSubagentsFocusAction;
const session_identifiers_js_1 = require("../../../acp/runtime/session-identifiers.js");
const session_meta_js_1 = require("../../../acp/runtime/session-meta.js");
const chat_type_js_1 = require("../../../channels/chat-type.js");
const thread_bindings_messages_js_1 = require("../../../channels/thread-bindings-messages.js");
const thread_bindings_policy_js_1 = require("../../../channels/thread-bindings-policy.js");
const session_binding_normalization_js_1 = require("../../../infra/outbound/session-binding-normalization.js");
const session_binding_service_js_1 = require("../../../infra/outbound/session-binding-service.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const conversation_binding_input_js_1 = require("../conversation-binding-input.js");
const shared_js_1 = require("./shared.js");
function resolveFocusBindingContext(params) {
    const bindingContext = (0, conversation_binding_input_js_1.resolveConversationBindingContextFromAcpCommand)(params);
    if (!bindingContext) {
        return null;
    }
    const chatType = (0, chat_type_js_1.normalizeChatType)(params.ctx.ChatType);
    const conversation = (0, session_binding_normalization_js_1.normalizeConversationRef)({
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        parentConversationId: bindingContext.parentConversationId,
    });
    return {
        channel: conversation.channel,
        accountId: conversation.accountId,
        conversationId: conversation.conversationId,
        ...(conversation.parentConversationId
            ? { parentConversationId: conversation.parentConversationId }
            : {}),
        placement: chatType === "direct"
            ? "current"
            : (0, thread_bindings_policy_js_1.resolveThreadBindingPlacementForCurrentContext)({
                channel: bindingContext.channel,
                threadId: bindingContext.threadId || undefined,
            }),
    };
}
async function handleSubagentsFocusAction(ctx) {
    const { params, runs, restTokens } = ctx;
    const token = restTokens.join(" ").trim();
    if (!token) {
        return (0, shared_js_1.stopWithText)("Usage: /focus <subagent-label|session-key|session-id|session-label>");
    }
    const bindingContext = resolveFocusBindingContext(params);
    if (!bindingContext) {
        return (0, shared_js_1.stopWithText)("⚠️ /focus must be run inside a bindable conversation.");
    }
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const capabilities = bindingService.getCapabilities({
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
    });
    if (!capabilities.adapterAvailable || !capabilities.bindSupported) {
        return (0, shared_js_1.stopWithText)("⚠️ Conversation bindings are unavailable for this account.");
    }
    const focusTarget = await (0, shared_js_1.resolveFocusTargetSession)({ runs, token });
    if (!focusTarget) {
        return (0, shared_js_1.stopWithText)(`⚠️ Unable to resolve focus target: ${token}`);
    }
    if (bindingContext.placement === "child") {
        const spawnPolicy = (0, thread_bindings_policy_js_1.resolveThreadBindingSpawnPolicy)({
            cfg: params.cfg,
            channel: bindingContext.channel,
            accountId: bindingContext.accountId,
            kind: "subagent",
        });
        if (!spawnPolicy.enabled) {
            return (0, shared_js_1.stopWithText)(`⚠️ ${(0, thread_bindings_policy_js_1.formatThreadBindingDisabledError)({
                channel: spawnPolicy.channel,
                accountId: spawnPolicy.accountId,
                kind: "subagent",
            })}`);
        }
        if (bindingContext.placement === "child" && !spawnPolicy.spawnEnabled) {
            return (0, shared_js_1.stopWithText)(`⚠️ ${(0, thread_bindings_policy_js_1.formatThreadBindingSpawnDisabledError)({
                channel: spawnPolicy.channel,
                accountId: spawnPolicy.accountId,
                kind: "subagent",
            })}`);
        }
    }
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(params.command.senderId) ?? "";
    const conversationRef = (0, session_binding_normalization_js_1.normalizeConversationRef)({
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        parentConversationId: bindingContext.parentConversationId,
    });
    const existingBinding = bindingService.resolveByConversation(conversationRef);
    const boundBy = typeof existingBinding?.metadata?.boundBy === "string"
        ? existingBinding.metadata.boundBy.trim()
        : "";
    if (existingBinding && boundBy && boundBy !== "system" && senderId && senderId !== boundBy) {
        return (0, shared_js_1.stopWithText)(`⚠️ Only ${boundBy} can refocus this conversation.`);
    }
    const label = focusTarget.label || token;
    const accountId = bindingContext.accountId;
    const acpMeta = focusTarget.targetKind === "acp"
        ? (0, session_meta_js_1.readAcpSessionEntry)({
            cfg: params.cfg,
            sessionKey: focusTarget.targetSessionKey,
        })?.acp
        : undefined;
    if (!capabilities.placements.includes(bindingContext.placement)) {
        return (0, shared_js_1.stopWithText)("⚠️ Conversation bindings are unavailable for this account.");
    }
    let binding;
    try {
        binding = await bindingService.bind({
            targetSessionKey: focusTarget.targetSessionKey,
            targetKind: focusTarget.targetKind === "acp" ? "session" : "subagent",
            conversation: (0, session_binding_normalization_js_1.normalizeConversationRef)({
                channel: bindingContext.channel,
                accountId: bindingContext.accountId,
                conversationId: bindingContext.conversationId,
                parentConversationId: bindingContext.parentConversationId,
            }),
            placement: bindingContext.placement,
            metadata: {
                threadName: (0, thread_bindings_messages_js_1.resolveThreadBindingThreadName)({
                    agentId: focusTarget.agentId,
                    label,
                }),
                agentId: focusTarget.agentId,
                label,
                boundBy: senderId || "unknown",
                introText: (0, thread_bindings_messages_js_1.resolveThreadBindingIntroText)({
                    agentId: focusTarget.agentId,
                    label,
                    idleTimeoutMs: (0, thread_bindings_policy_js_1.resolveThreadBindingIdleTimeoutMsForChannel)({
                        cfg: params.cfg,
                        channel: bindingContext.channel,
                        accountId,
                    }),
                    maxAgeMs: (0, thread_bindings_policy_js_1.resolveThreadBindingMaxAgeMsForChannel)({
                        cfg: params.cfg,
                        channel: bindingContext.channel,
                        accountId,
                    }),
                    sessionCwd: focusTarget.targetKind === "acp" ? (0, session_identifiers_js_1.resolveAcpSessionCwd)(acpMeta) : undefined,
                    sessionDetails: focusTarget.targetKind === "acp"
                        ? (0, session_identifiers_js_1.resolveAcpThreadSessionDetailLines)({
                            sessionKey: focusTarget.targetSessionKey,
                            meta: acpMeta,
                        })
                        : [],
                }),
            },
        });
    }
    catch {
        return (0, shared_js_1.stopWithText)("⚠️ Failed to bind this conversation to the target session.");
    }
    const actionText = bindingContext.placement === "child"
        ? `created child conversation ${binding.conversation.conversationId} and bound it to ${binding.targetSessionKey}`
        : `bound this conversation to ${binding.targetSessionKey}`;
    return (0, shared_js_1.stopWithText)(`✅ ${actionText} (${focusTarget.targetKind}).`);
}
