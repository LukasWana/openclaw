"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsUnfocusAction = handleSubagentsUnfocusAction;
const session_binding_normalization_js_1 = require("../../../infra/outbound/session-binding-normalization.js");
const session_binding_service_js_1 = require("../../../infra/outbound/session-binding-service.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const conversation_binding_input_js_1 = require("../conversation-binding-input.js");
const shared_js_1 = require("./shared.js");
async function handleSubagentsUnfocusAction(ctx) {
    const { params } = ctx;
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const bindingContext = (0, conversation_binding_input_js_1.resolveConversationBindingContextFromAcpCommand)(params);
    if (!bindingContext) {
        return (0, shared_js_1.stopWithText)("⚠️ /unfocus must be run inside a focused conversation.");
    }
    const binding = bindingService.resolveByConversation((0, session_binding_normalization_js_1.normalizeConversationRef)({
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        parentConversationId: bindingContext.parentConversationId,
    }));
    if (!binding) {
        return (0, shared_js_1.stopWithText)("ℹ️ This conversation is not currently focused.");
    }
    const senderId = (0, string_coerce_js_1.normalizeOptionalString)(params.command.senderId) ?? "";
    const boundBy = (0, string_coerce_js_1.normalizeOptionalString)(binding.metadata?.boundBy) ?? "";
    if (boundBy && boundBy !== "system" && senderId && senderId !== boundBy) {
        return (0, shared_js_1.stopWithText)(`⚠️ Only ${boundBy} can unfocus this conversation.`);
    }
    await bindingService.unbind({
        bindingId: binding.bindingId,
        reason: "manual",
    });
    return (0, shared_js_1.stopWithText)("✅ Conversation unfocused.");
}
