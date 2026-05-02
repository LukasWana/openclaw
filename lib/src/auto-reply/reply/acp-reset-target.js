"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveEffectiveResetTargetSessionKey = resolveEffectiveResetTargetSessionKey;
const persistent_bindings_types_js_1 = require("../../acp/persistent-bindings.types.js");
const binding_registry_js_1 = require("../../channels/plugins/binding-registry.js");
const bindings_js_1 = require("../../config/bindings.js");
const session_binding_service_js_1 = require("../../infra/outbound/session-binding-service.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const acpResetTargetDeps = {
    getSessionBindingService: session_binding_service_js_1.getSessionBindingService,
    listAcpBindings: bindings_js_1.listAcpBindings,
    resolveConfiguredBindingRecord: binding_registry_js_1.resolveConfiguredBindingRecord,
};
exports.__testing = {
    setDepsForTest(overrides) {
        acpResetTargetDeps.getSessionBindingService =
            overrides?.getSessionBindingService ?? session_binding_service_js_1.getSessionBindingService;
        acpResetTargetDeps.listAcpBindings = overrides?.listAcpBindings ?? bindings_js_1.listAcpBindings;
        acpResetTargetDeps.resolveConfiguredBindingRecord =
            overrides?.resolveConfiguredBindingRecord ?? binding_registry_js_1.resolveConfiguredBindingRecord;
    },
};
function resolveResetTargetAccountId(params) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(params.accountId) ?? "";
    if (explicit) {
        return explicit;
    }
    const channelCfg = params.cfg.channels[params.channel];
    const configuredDefault = channelCfg?.defaultAccount;
    return (0, string_coerce_js_1.normalizeOptionalString)(configuredDefault) ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
}
function resolveRawConfiguredAcpSessionKey(params) {
    for (const binding of acpResetTargetDeps.listAcpBindings(params.cfg)) {
        const bindingChannel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(binding.match.channel));
        if (!bindingChannel || bindingChannel !== params.channel) {
            continue;
        }
        const bindingAccountId = (0, string_coerce_js_1.normalizeOptionalString)(binding.match.accountId) ?? "";
        if (bindingAccountId && bindingAccountId !== "*" && bindingAccountId !== params.accountId) {
            continue;
        }
        const peerId = (0, string_coerce_js_1.normalizeOptionalString)(binding.match.peer?.id) ?? "";
        const matchedConversationId = peerId === params.conversationId
            ? params.conversationId
            : peerId && peerId === params.parentConversationId
                ? params.parentConversationId
                : undefined;
        if (!matchedConversationId) {
            continue;
        }
        const acp = (0, persistent_bindings_types_js_1.normalizeBindingConfig)(binding.acp);
        return (0, persistent_bindings_types_js_1.buildConfiguredAcpSessionKey)({
            channel: params.channel,
            accountId: bindingAccountId && bindingAccountId !== "*" ? bindingAccountId : params.accountId,
            conversationId: matchedConversationId,
            ...(params.parentConversationId ? { parentConversationId: params.parentConversationId } : {}),
            agentId: binding.agentId,
            mode: acp.mode === "oneshot" ? "oneshot" : "persistent",
            ...(acp.cwd ? { cwd: acp.cwd } : {}),
            ...(acp.backend ? { backend: acp.backend } : {}),
            ...(acp.label ? { label: acp.label } : {}),
        });
    }
    return undefined;
}
function resolveEffectiveResetTargetSessionKey(params) {
    const activeSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.activeSessionKey);
    const activeAcpSessionKey = activeSessionKey && (0, session_key_js_1.isAcpSessionKey)(activeSessionKey) ? activeSessionKey : undefined;
    const activeIsNonAcp = Boolean(activeSessionKey) && !activeAcpSessionKey;
    const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(params.channel));
    const conversationId = (0, string_coerce_js_1.normalizeOptionalString)(params.conversationId) ?? "";
    if (!channel || !conversationId) {
        return activeAcpSessionKey;
    }
    const accountId = resolveResetTargetAccountId({
        cfg: params.cfg,
        channel,
        accountId: params.accountId,
    });
    const parentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(params.parentConversationId) || undefined;
    const allowNonAcpBindingSessionKey = Boolean(params.allowNonAcpBindingSessionKey);
    const serviceBinding = acpResetTargetDeps.getSessionBindingService().resolveByConversation({
        channel,
        accountId,
        conversationId,
        parentConversationId,
    });
    const serviceSessionKey = serviceBinding?.targetKind === "session" ? serviceBinding.targetSessionKey.trim() : "";
    if (serviceSessionKey) {
        if (allowNonAcpBindingSessionKey) {
            return serviceSessionKey;
        }
        return (0, session_key_js_1.isAcpSessionKey)(serviceSessionKey) ? serviceSessionKey : undefined;
    }
    if (activeIsNonAcp && params.skipConfiguredFallbackWhenActiveSessionNonAcp) {
        return undefined;
    }
    const configuredBinding = acpResetTargetDeps.resolveConfiguredBindingRecord({
        cfg: params.cfg,
        channel,
        accountId,
        conversationId,
        parentConversationId,
    });
    const configuredSessionKey = configuredBinding?.record.targetKind === "session"
        ? configuredBinding.record.targetSessionKey.trim()
        : "";
    if (configuredSessionKey) {
        if (allowNonAcpBindingSessionKey) {
            return configuredSessionKey;
        }
        return (0, session_key_js_1.isAcpSessionKey)(configuredSessionKey) ? configuredSessionKey : undefined;
    }
    const rawConfiguredSessionKey = resolveRawConfiguredAcpSessionKey({
        cfg: params.cfg,
        channel,
        accountId,
        conversationId,
        ...(parentConversationId ? { parentConversationId } : {}),
    });
    if (rawConfiguredSessionKey) {
        return rawConfiguredSessionKey;
    }
    if (params.fallbackToActiveAcpWhenUnbound === false) {
        return undefined;
    }
    return activeAcpSessionKey;
}
