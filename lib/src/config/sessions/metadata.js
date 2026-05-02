"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveSessionOrigin = deriveSessionOrigin;
exports.snapshotSessionOrigin = snapshotSessionOrigin;
exports.deriveGroupSessionPatch = deriveGroupSessionPatch;
exports.deriveSessionMetaPatch = deriveSessionMetaPatch;
const chat_type_js_1 = require("../../channels/chat-type.js");
const conversation_label_js_1 = require("../../channels/conversation-label.js");
const index_js_1 = require("../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const group_js_1 = require("./group.js");
const mergeOrigin = (existing, next) => {
    if (!existing && !next) {
        return undefined;
    }
    const merged = existing ? { ...existing } : {};
    if (next?.label) {
        merged.label = next.label;
    }
    if (next?.provider) {
        merged.provider = next.provider;
    }
    if (next?.surface) {
        merged.surface = next.surface;
    }
    if (next?.chatType) {
        merged.chatType = next.chatType;
    }
    if (next?.from) {
        merged.from = next.from;
    }
    if (next?.to) {
        merged.to = next.to;
    }
    if (next?.nativeChannelId) {
        merged.nativeChannelId = next.nativeChannelId;
    }
    if (next?.nativeDirectUserId) {
        merged.nativeDirectUserId = next.nativeDirectUserId;
    }
    if (next?.accountId) {
        merged.accountId = next.accountId;
    }
    if (next?.threadId != null && next.threadId !== "") {
        merged.threadId = next.threadId;
    }
    return Object.keys(merged).length > 0 ? merged : undefined;
};
function deriveSessionOrigin(ctx, opts) {
    const isSystemEventProvider = ctx.Provider === "heartbeat" || ctx.Provider === "cron-event" || ctx.Provider === "exec-event";
    if (opts?.skipSystemEventOrigin && isSystemEventProvider) {
        return undefined;
    }
    const label = (0, string_coerce_js_1.normalizeOptionalString)((0, conversation_label_js_1.resolveConversationLabel)(ctx));
    const providerRaw = (typeof ctx.OriginatingChannel === "string" && ctx.OriginatingChannel) ||
        ctx.Surface ||
        ctx.Provider;
    const provider = (0, message_channel_js_1.normalizeMessageChannel)(providerRaw);
    const surface = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Surface);
    const chatType = (0, chat_type_js_1.normalizeChatType)(ctx.ChatType) ?? undefined;
    const from = (0, string_coerce_js_1.normalizeOptionalString)(ctx.From);
    const to = (0, string_coerce_js_1.normalizeOptionalString)(typeof ctx.OriginatingTo === "string" ? ctx.OriginatingTo : ctx.To);
    const nativeChannelId = (0, string_coerce_js_1.normalizeOptionalString)(ctx.NativeChannelId);
    const nativeDirectUserId = (0, string_coerce_js_1.normalizeOptionalString)(ctx.NativeDirectUserId);
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(ctx.AccountId);
    const threadId = ctx.MessageThreadId ?? undefined;
    const origin = {};
    if (label) {
        origin.label = label;
    }
    if (provider) {
        origin.provider = provider;
    }
    if (surface) {
        origin.surface = surface;
    }
    if (chatType) {
        origin.chatType = chatType;
    }
    if (from) {
        origin.from = from;
    }
    if (to) {
        origin.to = to;
    }
    if (nativeChannelId) {
        origin.nativeChannelId = nativeChannelId;
    }
    if (nativeDirectUserId) {
        origin.nativeDirectUserId = nativeDirectUserId;
    }
    if (accountId) {
        origin.accountId = accountId;
    }
    if (threadId != null && threadId !== "") {
        origin.threadId = threadId;
    }
    return Object.keys(origin).length > 0 ? origin : undefined;
}
function snapshotSessionOrigin(entry) {
    if (!entry?.origin) {
        return undefined;
    }
    return { ...entry.origin };
}
function deriveGroupSessionPatch(params) {
    const resolution = params.groupResolution ?? (0, group_js_1.resolveGroupSessionKey)(params.ctx);
    if (!resolution?.channel) {
        return null;
    }
    const channel = resolution.channel;
    const subject = params.ctx.GroupSubject?.trim();
    const space = params.ctx.GroupSpace?.trim();
    const explicitChannel = params.ctx.GroupChannel?.trim();
    const subjectLooksChannel = Boolean(subject?.startsWith("#"));
    const normalizedChannel = subjectLooksChannel && resolution.chatType !== "channel" ? (0, index_js_1.normalizeChannelId)(channel) : null;
    const isChannelProvider = Boolean(normalizedChannel &&
        (0, index_js_1.getChannelPlugin)(normalizedChannel)?.capabilities.chatTypes.includes("channel"));
    const nextGroupChannel = explicitChannel ??
        (subjectLooksChannel && subject && (resolution.chatType === "channel" || isChannelProvider)
            ? subject
            : undefined);
    const nextSubject = nextGroupChannel ? undefined : subject;
    const patch = {
        chatType: resolution.chatType ?? "group",
        channel,
        groupId: resolution.id,
    };
    if (nextSubject) {
        patch.subject = nextSubject;
    }
    if (nextGroupChannel) {
        patch.groupChannel = nextGroupChannel;
    }
    if (space) {
        patch.space = space;
    }
    const displayName = (0, group_js_1.buildGroupDisplayName)({
        provider: channel,
        subject: nextSubject ?? params.existing?.subject,
        groupChannel: nextGroupChannel ?? params.existing?.groupChannel,
        space: space ?? params.existing?.space,
        id: resolution.id,
        key: params.sessionKey,
    });
    if (displayName) {
        patch.displayName = displayName;
    }
    return patch;
}
function deriveSessionMetaPatch(params) {
    const groupPatch = deriveGroupSessionPatch(params);
    const origin = deriveSessionOrigin(params.ctx, {
        skipSystemEventOrigin: params.skipSystemEventOrigin,
    });
    if (!groupPatch && !origin) {
        return null;
    }
    const patch = groupPatch ? { ...groupPatch } : {};
    const mergedOrigin = mergeOrigin(params.existing?.origin, origin);
    if (mergedOrigin) {
        patch.origin = mergedOrigin;
    }
    return Object.keys(patch).length > 0 ? patch : null;
}
