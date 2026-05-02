"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelModelOverride = resolveChannelModelOverride;
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const channel_config_js_1 = require("./channel-config.js");
const chat_type_js_1 = require("./chat-type.js");
const registry_js_1 = require("./plugins/registry.js");
const session_conversation_js_1 = require("./plugins/session-conversation.js");
function resolveProviderEntry(modelByChannel, channel) {
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(channel) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? "";
    return (modelByChannel?.[normalized] ??
        modelByChannel?.[Object.keys(modelByChannel ?? {}).find((key) => {
            const normalizedKey = (0, message_channel_js_1.normalizeMessageChannel)(key) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key) ?? "";
            return normalizedKey === normalized;
        }) ?? ""]);
}
function buildChannelCandidates(params) {
    const normalizedChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.channel ?? "") ??
        (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const groupId = (0, string_coerce_js_1.normalizeOptionalString)(params.groupId);
    const sessionConversation = (0, session_conversation_js_1.resolveSessionConversationRef)(params.parentSessionKey);
    const feishuParentOverrideFallbacks = normalizedChannel === "feishu"
        ? buildFeishuParentOverrideCandidates(sessionConversation?.rawId)
        : [];
    const parentOverrideFallbacks = (normalizedChannel
        ? (0, registry_js_1.getChannelPlugin)(normalizedChannel)?.conversationBindings?.buildModelOverrideParentCandidates?.({
            parentConversationId: sessionConversation?.rawId,
        })
        : null) ?? [];
    const groupConversationKind = (0, chat_type_js_1.normalizeChatType)(params.groupChatType ?? undefined) === "channel"
        ? "channel"
        : sessionConversation?.kind === "channel"
            ? "channel"
            : "group";
    const groupConversation = (0, session_conversation_js_1.resolveSessionConversation)({
        channel: normalizedChannel ?? "",
        kind: groupConversationKind,
        rawId: groupId ?? "",
    });
    const groupChannel = (0, string_coerce_js_1.normalizeOptionalString)(params.groupChannel);
    const groupSubject = (0, string_coerce_js_1.normalizeOptionalString)(params.groupSubject);
    const channelBare = groupChannel ? groupChannel.replace(/^#/, "") : undefined;
    const subjectBare = groupSubject ? groupSubject.replace(/^#/, "") : undefined;
    const channelSlug = channelBare ? (0, channel_config_js_1.normalizeChannelSlug)(channelBare) : undefined;
    const subjectSlug = subjectBare ? (0, channel_config_js_1.normalizeChannelSlug)(subjectBare) : undefined;
    return {
        keys: (0, channel_config_js_1.buildChannelKeyCandidates)(groupId, sessionConversation?.rawId, ...(groupConversation?.parentConversationCandidates ?? []), ...(sessionConversation?.parentConversationCandidates ?? []), ...feishuParentOverrideFallbacks, ...parentOverrideFallbacks),
        parentKeys: (0, channel_config_js_1.buildChannelKeyCandidates)(groupChannel, channelBare, channelSlug, groupSubject, subjectBare, subjectSlug),
    };
}
function buildGenericParentOverrideCandidates(sessionKey) {
    const raw = (0, session_key_utils_js_1.parseRawSessionConversationRef)(sessionKey);
    if (!raw) {
        return [];
    }
    const { baseSessionKey, threadId } = (0, session_key_utils_js_1.parseThreadSessionSuffix)(raw.rawId);
    return (0, channel_config_js_1.buildChannelKeyCandidates)(threadId ? baseSessionKey : raw.rawId);
}
function buildFeishuParentOverrideCandidates(rawId) {
    const value = (0, string_coerce_js_1.normalizeOptionalString)(rawId);
    if (!value) {
        return [];
    }
    const topicSenderMatch = value.match(/^(.+):topic:([^:]+):sender:([^:]+)$/i);
    if (topicSenderMatch) {
        const chatId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(topicSenderMatch[1]);
        const topicId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(topicSenderMatch[2]);
        return [`${chatId}:topic:${topicId}`, chatId].filter((entry) => Boolean(entry));
    }
    const topicMatch = value.match(/^(.+):topic:([^:]+)$/i);
    if (topicMatch) {
        const chatId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(topicMatch[1]);
        const topicId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(topicMatch[2]);
        return [`${chatId}:topic:${topicId}`, chatId].filter((entry) => Boolean(entry));
    }
    const senderMatch = value.match(/^(.+):sender:([^:]+)$/i);
    if (senderMatch) {
        const chatId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(senderMatch[1]);
        return chatId ? [chatId] : [];
    }
    return [];
}
function resolveDirectChannelModelMatch(params) {
    const rawParent = (0, session_key_utils_js_1.parseRawSessionConversationRef)(params.parentSessionKey);
    const directKeys = (0, channel_config_js_1.buildChannelKeyCandidates)(params.groupId, ...buildGenericParentOverrideCandidates(params.parentSessionKey), ...((0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel) === "feishu"
        ? buildFeishuParentOverrideCandidates(rawParent?.rawId)
        : []));
    if (directKeys.length === 0) {
        return null;
    }
    const match = (0, channel_config_js_1.resolveChannelEntryMatchWithFallback)({
        entries: params.providerEntries,
        keys: directKeys,
        parentKeys: [],
        wildcardKey: "*",
        normalizeKey: (value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? "",
    });
    const raw = match.entry ?? match.wildcardEntry;
    if (typeof raw !== "string") {
        return null;
    }
    const model = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!model) {
        return null;
    }
    return { model, matchKey: match.matchKey, matchSource: match.matchSource };
}
function resolveChannelModelOverride(params) {
    const channel = (0, string_coerce_js_1.normalizeOptionalString)(params.channel);
    if (!channel) {
        return null;
    }
    const modelByChannel = params.cfg.channels?.modelByChannel;
    if (!modelByChannel) {
        return null;
    }
    const providerEntries = resolveProviderEntry(modelByChannel, channel);
    if (!providerEntries) {
        return null;
    }
    const directMatch = resolveDirectChannelModelMatch({
        channel,
        providerEntries,
        groupId: params.groupId,
        parentSessionKey: params.parentSessionKey,
    });
    if (directMatch) {
        return {
            channel: (0, message_channel_js_1.normalizeMessageChannel)(channel) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? "",
            model: directMatch.model,
            matchKey: directMatch.matchKey,
            matchSource: directMatch.matchSource,
        };
    }
    const { keys, parentKeys } = buildChannelCandidates(params);
    if (keys.length === 0 && parentKeys.length === 0) {
        return null;
    }
    const match = (0, channel_config_js_1.resolveChannelEntryMatchWithFallback)({
        entries: providerEntries,
        keys,
        parentKeys,
        wildcardKey: "*",
        normalizeKey: (value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? "",
    });
    const raw = match.entry ?? match.wildcardEntry;
    if (typeof raw !== "string") {
        return null;
    }
    const model = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!model) {
        return null;
    }
    return {
        channel: (0, message_channel_js_1.normalizeMessageChannel)(channel) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? "",
        model,
        matchKey: match.matchKey,
        matchSource: match.matchSource,
    };
}
