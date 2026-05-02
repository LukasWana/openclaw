"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeConversationTargetRef = normalizeConversationTargetRef;
exports.normalizeConversationRef = normalizeConversationRef;
exports.buildChannelAccountKey = buildChannelAccountKey;
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeConversationTargetRef(ref) {
    const conversationId = (0, string_coerce_js_1.normalizeOptionalString)(ref.conversationId) ?? "";
    const parentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(ref.parentConversationId);
    const { parentConversationId: _ignoredParentConversationId, ...rest } = ref;
    return {
        ...rest,
        conversationId,
        ...(parentConversationId && parentConversationId !== conversationId
            ? { parentConversationId }
            : {}),
    };
}
function normalizeConversationRef(ref) {
    const normalizedTarget = normalizeConversationTargetRef(ref);
    return {
        ...normalizedTarget,
        channel: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ref.channel),
        accountId: (0, session_key_js_1.normalizeAccountId)(ref.accountId),
    };
}
function buildChannelAccountKey(params) {
    return `${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.channel)}:${(0, session_key_js_1.normalizeAccountId)(params.accountId)}`;
}
