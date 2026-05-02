"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConversationBindingContext = resolveConversationBindingContext;
const conversation_id_js_1 = require("../infra/outbound/conversation-id.js");
const runtime_js_1 = require("../plugins/runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const target_parsing_js_1 = require("./plugins/target-parsing.js");
const registry_js_1 = require("./registry.js");
const CANONICAL_TARGET_PREFIXES = [
    "user:",
    "channel:",
    "conversation:",
    "group:",
    "room:",
    "dm:",
    "spaces/",
];
function getLoadedChannelPlugin(rawChannel) {
    const normalized = (0, registry_js_1.normalizeAnyChannelId)(rawChannel) ?? (0, string_coerce_js_1.normalizeOptionalString)(rawChannel);
    if (!normalized) {
        return undefined;
    }
    return (0, runtime_js_1.getActivePluginChannelRegistry)()?.channels.find((entry) => entry.plugin.id === normalized)
        ?.plugin;
}
function shouldDefaultParentConversationToSelf(plugin) {
    return plugin?.bindings?.selfParentConversationByDefault === true;
}
function resolveBindingAccountId(params) {
    return ((0, string_coerce_js_1.normalizeOptionalString)(params.rawAccountId) ||
        (0, string_coerce_js_1.normalizeOptionalString)(params.plugin?.config.defaultAccountId?.(params.cfg)) ||
        "default");
}
function resolveChannelTargetId(params) {
    const target = (0, string_coerce_js_1.normalizeOptionalString)(params.target);
    if (!target) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(target);
    const channelPrefix = `${params.channel}:`;
    if (lower.startsWith(channelPrefix)) {
        return resolveChannelTargetId({
            channel: params.channel,
            target: target.slice(channelPrefix.length),
        });
    }
    if (CANONICAL_TARGET_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
        return target;
    }
    const parsed = (0, target_parsing_js_1.parseExplicitTargetForChannel)(params.channel, target);
    const parsedTarget = (0, string_coerce_js_1.normalizeOptionalString)(parsed?.to);
    if (parsedTarget) {
        return ((0, conversation_id_js_1.resolveConversationIdFromTargets)({
            targets: [parsedTarget],
        }) ?? parsedTarget);
    }
    const explicitConversationId = (0, conversation_id_js_1.resolveConversationIdFromTargets)({
        targets: [target],
    });
    return explicitConversationId ?? target;
}
function buildThreadingContext(params) {
    const to = (0, string_coerce_js_1.normalizeOptionalString)(params.originatingTo) ?? (0, string_coerce_js_1.normalizeOptionalString)(params.fallbackTo);
    return {
        ...(to ? { To: to } : {}),
        ...(params.from ? { From: params.from } : {}),
        ...(params.chatType ? { ChatType: params.chatType } : {}),
        ...(params.threadId ? { MessageThreadId: params.threadId } : {}),
        ...(params.nativeChannelId ? { NativeChannelId: params.nativeChannelId } : {}),
    };
}
function resolveConversationBindingContext(params) {
    const channel = (0, registry_js_1.normalizeAnyChannelId)(params.channel) ??
        (0, registry_js_1.normalizeChannelId)(params.channel) ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    if (!channel) {
        return null;
    }
    const loadedPlugin = getLoadedChannelPlugin(channel);
    const accountId = resolveBindingAccountId({
        rawAccountId: params.accountId,
        plugin: loadedPlugin,
        cfg: params.cfg,
    });
    const threadId = (0, string_coerce_js_1.normalizeOptionalString)(params.threadId != null ? String(params.threadId) : undefined);
    const resolvedByProvider = loadedPlugin?.bindings?.resolveCommandConversation?.({
        accountId,
        threadId,
        threadParentId: (0, string_coerce_js_1.normalizeOptionalString)(params.threadParentId),
        senderId: (0, string_coerce_js_1.normalizeOptionalString)(params.senderId),
        sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey),
        parentSessionKey: (0, string_coerce_js_1.normalizeOptionalString)(params.parentSessionKey),
        from: (0, string_coerce_js_1.normalizeOptionalString)(params.from),
        chatType: (0, string_coerce_js_1.normalizeOptionalString)(params.chatType),
        originatingTo: params.originatingTo ?? undefined,
        commandTo: params.commandTo ?? undefined,
        fallbackTo: params.fallbackTo ?? undefined,
    });
    if (resolvedByProvider?.conversationId) {
        const providerConversationId = (0, string_coerce_js_1.normalizeOptionalString)(resolvedByProvider.conversationId);
        if (!providerConversationId) {
            return null;
        }
        const providerParentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(resolvedByProvider.parentConversationId);
        const resolvedParentConversationId = shouldDefaultParentConversationToSelf(loadedPlugin) &&
            !threadId &&
            !providerParentConversationId
            ? providerConversationId
            : providerParentConversationId;
        return {
            channel,
            accountId,
            conversationId: providerConversationId,
            ...(resolvedParentConversationId
                ? { parentConversationId: resolvedParentConversationId }
                : {}),
            ...(threadId ? { threadId } : {}),
        };
    }
    const focusedBinding = loadedPlugin?.threading?.resolveFocusedBinding?.({
        cfg: params.cfg,
        accountId,
        context: buildThreadingContext({
            fallbackTo: params.fallbackTo ?? undefined,
            originatingTo: params.originatingTo ?? undefined,
            threadId,
            from: (0, string_coerce_js_1.normalizeOptionalString)(params.from),
            chatType: (0, string_coerce_js_1.normalizeOptionalString)(params.chatType),
            nativeChannelId: (0, string_coerce_js_1.normalizeOptionalString)(params.nativeChannelId),
        }),
    });
    if (focusedBinding?.conversationId) {
        const focusedConversationId = (0, string_coerce_js_1.normalizeOptionalString)(focusedBinding.conversationId);
        if (!focusedConversationId) {
            return null;
        }
        const focusedParentConversationId = (0, string_coerce_js_1.normalizeOptionalString)(focusedBinding.parentConversationId);
        return {
            channel,
            accountId,
            conversationId: focusedConversationId,
            ...(focusedParentConversationId ? { parentConversationId: focusedParentConversationId } : {}),
            ...(threadId ? { threadId } : {}),
        };
    }
    const baseConversationId = resolveChannelTargetId({
        channel,
        target: params.originatingTo,
    }) ??
        resolveChannelTargetId({
            channel,
            target: params.commandTo,
        }) ??
        resolveChannelTargetId({
            channel,
            target: params.fallbackTo,
        });
    const parentConversationId = resolveChannelTargetId({
        channel,
        target: params.threadParentId,
    }) ??
        (threadId && baseConversationId && baseConversationId !== threadId
            ? baseConversationId
            : undefined);
    const conversationId = threadId || baseConversationId;
    if (!conversationId) {
        return null;
    }
    const normalizedParentConversationId = shouldDefaultParentConversationToSelf(loadedPlugin) && !threadId && !parentConversationId
        ? conversationId
        : parentConversationId;
    return {
        channel,
        accountId,
        conversationId,
        ...(normalizedParentConversationId
            ? { parentConversationId: normalizedParentConversationId }
            : {}),
        ...(threadId ? { threadId } : {}),
    };
}
