"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredBindingRecordBySessionKeyFromRegistry = resolveConfiguredBindingRecordBySessionKeyFromRegistry;
const configured_binding_consumers_js_1 = require("./configured-binding-consumers.js");
const configured_binding_match_js_1 = require("./configured-binding-match.js");
function resolveConfiguredBindingRecordBySessionKeyFromRegistry(params) {
    const sessionKey = params.sessionKey.trim();
    if (!sessionKey) {
        return null;
    }
    for (const consumer of (0, configured_binding_consumers_js_1.listConfiguredBindingConsumers)()) {
        const parsed = consumer.parseSessionKey?.({ sessionKey });
        if (!parsed) {
            continue;
        }
        const channel = (0, configured_binding_match_js_1.resolveCompiledBindingChannel)(parsed.channel);
        if (!channel) {
            continue;
        }
        const rules = params.registry.rulesByChannel.get(channel);
        if (!rules || rules.length === 0) {
            continue;
        }
        let wildcardMatch = null;
        let exactMatch = null;
        for (const rule of rules) {
            if (rule.targetFactory.driverId !== consumer.id) {
                continue;
            }
            const accountMatchPriority = (0, configured_binding_match_js_1.resolveAccountMatchPriority)(rule.accountPattern, parsed.accountId);
            if (accountMatchPriority === 0) {
                continue;
            }
            const materializedTarget = (0, configured_binding_match_js_1.materializeConfiguredBindingRecord)({
                rule,
                accountId: parsed.accountId,
                conversation: rule.target,
            });
            const matchesSessionKey = consumer.matchesSessionKey?.({
                sessionKey,
                compiledBinding: rule,
                accountId: parsed.accountId,
                materializedTarget,
            }) ?? materializedTarget.record.targetSessionKey === sessionKey;
            if (matchesSessionKey) {
                if (accountMatchPriority === 2) {
                    exactMatch = materializedTarget;
                    break;
                }
                wildcardMatch = materializedTarget;
            }
        }
        if (exactMatch) {
            return exactMatch;
        }
        if (wildcardMatch) {
            return wildcardMatch;
        }
    }
    return null;
}
