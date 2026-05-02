"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveInboundMessageHookContext = deriveInboundMessageHookContext;
exports.buildCanonicalSentMessageHookContext = buildCanonicalSentMessageHookContext;
exports.toPluginMessageContext = toPluginMessageContext;
exports.toPluginInboundClaimContext = toPluginInboundClaimContext;
exports.toPluginInboundClaimEvent = toPluginInboundClaimEvent;
exports.toPluginMessageReceivedEvent = toPluginMessageReceivedEvent;
exports.toPluginMessageSentEvent = toPluginMessageSentEvent;
exports.toInternalMessageReceivedContext = toInternalMessageReceivedContext;
exports.toInternalMessageTranscribedContext = toInternalMessageTranscribedContext;
exports.toInternalMessagePreprocessedContext = toInternalMessagePreprocessedContext;
exports.toInternalMessageSentContext = toInternalMessageSentContext;
const index_js_1 = require("../channels/plugins/index.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function deriveInboundMessageHookContext(ctx, overrides) {
    const content = overrides?.content ??
        (typeof ctx.BodyForCommands === "string"
            ? ctx.BodyForCommands
            : typeof ctx.RawBody === "string"
                ? ctx.RawBody
                : typeof ctx.Body === "string"
                    ? ctx.Body
                    : "");
    const channelId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.OriginatingChannel ?? ctx.Surface ?? ctx.Provider ?? "");
    const conversationId = ctx.OriginatingTo ?? ctx.To ?? ctx.From ?? undefined;
    const isGroup = Boolean(ctx.GroupSubject || ctx.GroupChannel);
    const mediaPaths = Array.isArray(ctx.MediaPaths)
        ? ctx.MediaPaths.filter((value) => typeof value === "string" && value.length > 0)
        : undefined;
    const mediaTypes = Array.isArray(ctx.MediaTypes)
        ? ctx.MediaTypes.filter((value) => typeof value === "string" && value.length > 0)
        : undefined;
    return {
        from: ctx.From ?? "",
        to: ctx.To,
        content,
        body: ctx.Body,
        bodyForAgent: ctx.BodyForAgent,
        transcript: ctx.Transcript,
        timestamp: typeof ctx.Timestamp === "number" && Number.isFinite(ctx.Timestamp)
            ? ctx.Timestamp
            : undefined,
        channelId,
        accountId: ctx.AccountId,
        conversationId,
        messageId: overrides?.messageId ??
            ctx.MessageSidFull ??
            ctx.MessageSid ??
            ctx.MessageSidFirst ??
            ctx.MessageSidLast,
        senderId: ctx.SenderId,
        senderName: ctx.SenderName,
        senderUsername: ctx.SenderUsername,
        senderE164: ctx.SenderE164,
        provider: ctx.Provider,
        surface: ctx.Surface,
        threadId: ctx.MessageThreadId,
        mediaPath: ctx.MediaPath ?? mediaPaths?.[0],
        mediaType: ctx.MediaType ?? mediaTypes?.[0],
        mediaPaths,
        mediaTypes,
        originatingChannel: ctx.OriginatingChannel,
        originatingTo: ctx.OriginatingTo,
        guildId: ctx.GroupSpace,
        channelName: ctx.GroupChannel,
        isGroup,
        groupId: isGroup ? conversationId : undefined,
        topicName: ctx.TopicName,
    };
}
function buildCanonicalSentMessageHookContext(params) {
    return {
        to: params.to,
        content: params.content,
        success: params.success,
        error: params.error,
        channelId: params.channelId,
        accountId: params.accountId,
        conversationId: params.conversationId ?? params.to,
        messageId: params.messageId,
        isGroup: params.isGroup,
        groupId: params.groupId,
    };
}
function toPluginMessageContext(canonical) {
    return {
        channelId: canonical.channelId,
        accountId: canonical.accountId,
        conversationId: canonical.conversationId,
    };
}
function stripChannelPrefix(value, channelId) {
    if (!value) {
        return undefined;
    }
    const genericPrefixes = ["channel:", "chat:", "user:"];
    for (const prefix of genericPrefixes) {
        if (value.startsWith(prefix)) {
            return value.slice(prefix.length);
        }
    }
    const prefix = `${channelId}:`;
    return value.startsWith(prefix) ? value.slice(prefix.length) : value;
}
function resolveInboundConversation(canonical) {
    const channelId = (0, index_js_1.normalizeChannelId)(canonical.channelId);
    const pluginResolved = channelId
        ? (0, index_js_1.getChannelPlugin)(channelId)?.messaging?.resolveInboundConversation?.({
            from: canonical.from,
            to: canonical.to ?? canonical.originatingTo,
            conversationId: canonical.conversationId,
            threadId: canonical.threadId,
            isGroup: canonical.isGroup,
        })
        : null;
    if (pluginResolved) {
        return {
            conversationId: (0, string_coerce_js_1.normalizeOptionalString)(pluginResolved.conversationId),
            parentConversationId: (0, string_coerce_js_1.normalizeOptionalString)(pluginResolved.parentConversationId),
        };
    }
    const baseConversationId = stripChannelPrefix(canonical.to ?? canonical.originatingTo ?? canonical.conversationId, canonical.channelId);
    return { conversationId: baseConversationId };
}
function toPluginInboundClaimContext(canonical) {
    const conversation = resolveInboundConversation(canonical);
    return {
        channelId: canonical.channelId,
        accountId: canonical.accountId,
        conversationId: conversation.conversationId,
        parentConversationId: conversation.parentConversationId,
        senderId: canonical.senderId,
        messageId: canonical.messageId,
    };
}
function toPluginInboundClaimEvent(canonical, extras) {
    const context = toPluginInboundClaimContext(canonical);
    return {
        content: canonical.content,
        body: canonical.body,
        bodyForAgent: canonical.bodyForAgent,
        transcript: canonical.transcript,
        timestamp: canonical.timestamp,
        channel: canonical.channelId,
        accountId: canonical.accountId,
        conversationId: context.conversationId,
        parentConversationId: context.parentConversationId,
        senderId: canonical.senderId,
        senderName: canonical.senderName,
        senderUsername: canonical.senderUsername,
        threadId: canonical.threadId,
        messageId: canonical.messageId,
        isGroup: canonical.isGroup,
        commandAuthorized: extras?.commandAuthorized,
        wasMentioned: extras?.wasMentioned,
        metadata: {
            from: canonical.from,
            to: canonical.to,
            provider: canonical.provider,
            surface: canonical.surface,
            originatingChannel: canonical.originatingChannel,
            originatingTo: canonical.originatingTo,
            senderE164: canonical.senderE164,
            mediaPath: canonical.mediaPath,
            mediaType: canonical.mediaType,
            mediaPaths: canonical.mediaPaths,
            mediaTypes: canonical.mediaTypes,
            guildId: canonical.guildId,
            channelName: canonical.channelName,
            groupId: canonical.groupId,
            topicName: canonical.topicName,
        },
    };
}
function toPluginMessageReceivedEvent(canonical) {
    return {
        from: canonical.from,
        content: canonical.content,
        timestamp: canonical.timestamp,
        metadata: {
            to: canonical.to,
            provider: canonical.provider,
            surface: canonical.surface,
            threadId: canonical.threadId,
            originatingChannel: canonical.originatingChannel,
            originatingTo: canonical.originatingTo,
            messageId: canonical.messageId,
            senderId: canonical.senderId,
            senderName: canonical.senderName,
            senderUsername: canonical.senderUsername,
            senderE164: canonical.senderE164,
            guildId: canonical.guildId,
            channelName: canonical.channelName,
            topicName: canonical.topicName,
        },
    };
}
function toPluginMessageSentEvent(canonical) {
    return {
        to: canonical.to,
        content: canonical.content,
        success: canonical.success,
        ...(canonical.error ? { error: canonical.error } : {}),
    };
}
function toInternalMessageReceivedContext(canonical) {
    return {
        from: canonical.from,
        content: canonical.content,
        timestamp: canonical.timestamp,
        channelId: canonical.channelId,
        accountId: canonical.accountId,
        conversationId: canonical.conversationId,
        messageId: canonical.messageId,
        metadata: {
            to: canonical.to,
            provider: canonical.provider,
            surface: canonical.surface,
            threadId: canonical.threadId,
            senderId: canonical.senderId,
            senderName: canonical.senderName,
            senderUsername: canonical.senderUsername,
            senderE164: canonical.senderE164,
            guildId: canonical.guildId,
            channelName: canonical.channelName,
            topicName: canonical.topicName,
        },
    };
}
function toInternalMessageTranscribedContext(canonical, cfg) {
    const shared = toInternalInboundMessageHookContextBase(canonical);
    return {
        ...shared,
        transcript: canonical.transcript ?? "",
        cfg,
    };
}
function toInternalMessagePreprocessedContext(canonical, cfg) {
    const shared = toInternalInboundMessageHookContextBase(canonical);
    return {
        ...shared,
        transcript: canonical.transcript,
        isGroup: canonical.isGroup,
        groupId: canonical.groupId,
        cfg,
    };
}
function toInternalInboundMessageHookContextBase(canonical) {
    return {
        from: canonical.from,
        to: canonical.to,
        body: canonical.body,
        bodyForAgent: canonical.bodyForAgent,
        timestamp: canonical.timestamp,
        channelId: canonical.channelId,
        conversationId: canonical.conversationId,
        messageId: canonical.messageId,
        senderId: canonical.senderId,
        senderName: canonical.senderName,
        senderUsername: canonical.senderUsername,
        provider: canonical.provider,
        surface: canonical.surface,
        mediaPath: canonical.mediaPath,
        mediaType: canonical.mediaType,
    };
}
function toInternalMessageSentContext(canonical) {
    return {
        to: canonical.to,
        content: canonical.content,
        success: canonical.success,
        ...(canonical.error ? { error: canonical.error } : {}),
        channelId: canonical.channelId,
        accountId: canonical.accountId,
        conversationId: canonical.conversationId,
        messageId: canonical.messageId,
        ...(canonical.isGroup != null ? { isGroup: canonical.isGroup } : {}),
        ...(canonical.groupId ? { groupId: canonical.groupId } : {}),
    };
}
