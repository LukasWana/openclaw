"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAccountMatchPriority = resolveAccountMatchPriority;
exports.resolveCompiledBindingChannel = resolveCompiledBindingChannel;
exports.toConfiguredBindingConversationRef = toConfiguredBindingConversationRef;
exports.materializeConfiguredBindingRecord = materializeConfiguredBindingRecord;
exports.resolveMatchingConfiguredBinding = resolveMatchingConfiguredBinding;
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveAccountMatchPriority(match, actual) {
    const trimmed = (match ?? "").trim();
    if (!trimmed) {
        return actual === session_key_js_1.DEFAULT_ACCOUNT_ID ? 2 : 0;
    }
    if (trimmed === "*") {
        return 1;
    }
    return (0, session_key_js_1.normalizeAccountId)(trimmed) === actual ? 2 : 0;
}
function matchCompiledBindingConversation(params) {
    return params.rule.provider.matchInboundConversation({
        binding: params.rule.binding,
        compiledBinding: params.rule.target,
        conversationId: params.conversationId,
        parentConversationId: params.parentConversationId,
    });
}
function resolveCompiledBindingChannel(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    return normalized ? normalized : null;
}
function toConfiguredBindingConversationRef(conversation) {
    const channel = resolveCompiledBindingChannel(conversation.channel);
    const conversationId = conversation.conversationId.trim();
    if (!channel || !conversationId) {
        return null;
    }
    return {
        channel,
        accountId: (0, session_key_js_1.normalizeAccountId)(conversation.accountId),
        conversationId,
        parentConversationId: (0, string_coerce_js_1.normalizeOptionalString)(conversation.parentConversationId),
    };
}
function materializeConfiguredBindingRecord(params) {
    return params.rule.targetFactory.materialize({
        accountId: (0, session_key_js_1.normalizeAccountId)(params.accountId),
        conversation: params.conversation,
    });
}
function resolveMatchingConfiguredBinding(params) {
    if (!params.conversation) {
        return null;
    }
    let wildcardMatch = null;
    let exactMatch = null;
    for (const rule of params.rules) {
        const accountMatchPriority = resolveAccountMatchPriority(rule.accountPattern, params.conversation.accountId);
        if (accountMatchPriority === 0) {
            continue;
        }
        const match = matchCompiledBindingConversation({
            rule,
            conversationId: params.conversation.conversationId,
            parentConversationId: params.conversation.parentConversationId,
        });
        if (!match) {
            continue;
        }
        const matchPriority = match.matchPriority ?? 0;
        if (accountMatchPriority === 2) {
            if (!exactMatch || matchPriority > (exactMatch.match.matchPriority ?? 0)) {
                exactMatch = { rule, match };
            }
            continue;
        }
        if (!wildcardMatch || matchPriority > (wildcardMatch.match.matchPriority ?? 0)) {
            wildcardMatch = { rule, match };
        }
    }
    return exactMatch ?? wildcardMatch;
}
