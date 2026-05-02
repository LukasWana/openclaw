"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.primeConfiguredBindingRegistry = primeConfiguredBindingRegistry;
exports.resolveConfiguredBindingRecord = resolveConfiguredBindingRecord;
exports.resolveConfiguredBindingRecordForConversation = resolveConfiguredBindingRecordForConversation;
exports.resolveConfiguredBinding = resolveConfiguredBinding;
exports.resolveConfiguredBindingRecordBySessionKey = resolveConfiguredBindingRecordBySessionKey;
const configured_binding_compiler_js_1 = require("./configured-binding-compiler.js");
const configured_binding_match_js_1 = require("./configured-binding-match.js");
const configured_binding_session_lookup_js_1 = require("./configured-binding-session-lookup.js");
function resolveMaterializedConfiguredBinding(params) {
    const conversation = (0, configured_binding_match_js_1.toConfiguredBindingConversationRef)(params.conversation);
    if (!conversation) {
        return null;
    }
    const rules = (0, configured_binding_compiler_js_1.resolveCompiledBindingRegistry)(params.cfg).rulesByChannel.get(conversation.channel);
    if (!rules || rules.length === 0) {
        return null;
    }
    const resolved = (0, configured_binding_match_js_1.resolveMatchingConfiguredBinding)({
        rules,
        conversation,
    });
    if (!resolved) {
        return null;
    }
    return {
        conversation,
        resolved,
        materializedTarget: (0, configured_binding_match_js_1.materializeConfiguredBindingRecord)({
            rule: resolved.rule,
            accountId: conversation.accountId,
            conversation: resolved.match,
        }),
    };
}
function primeConfiguredBindingRegistry(params) {
    return (0, configured_binding_compiler_js_1.countCompiledBindingRegistry)((0, configured_binding_compiler_js_1.primeCompiledBindingRegistry)(params.cfg));
}
function resolveConfiguredBindingRecord(params) {
    const conversation = (0, configured_binding_match_js_1.toConfiguredBindingConversationRef)({
        channel: params.channel,
        accountId: params.accountId,
        conversationId: params.conversationId,
        parentConversationId: params.parentConversationId,
    });
    if (!conversation) {
        return null;
    }
    return resolveConfiguredBindingRecordForConversation({
        cfg: params.cfg,
        conversation,
    });
}
function resolveConfiguredBindingRecordForConversation(params) {
    const resolved = resolveMaterializedConfiguredBinding(params);
    if (!resolved) {
        return null;
    }
    return resolved.materializedTarget;
}
function resolveConfiguredBinding(params) {
    const resolved = resolveMaterializedConfiguredBinding(params);
    if (!resolved) {
        return null;
    }
    return {
        conversation: resolved.conversation,
        compiledBinding: resolved.resolved.rule,
        match: resolved.resolved.match,
        ...resolved.materializedTarget,
    };
}
function resolveConfiguredBindingRecordBySessionKey(params) {
    return (0, configured_binding_session_lookup_js_1.resolveConfiguredBindingRecordBySessionKeyFromRegistry)({
        registry: (0, configured_binding_compiler_js_1.resolveCompiledBindingRegistry)(params.cfg),
        sessionKey: params.sessionKey,
    });
}
