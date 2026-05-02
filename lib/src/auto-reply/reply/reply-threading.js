"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConfiguredReplyToMode = resolveConfiguredReplyToMode;
exports.resolveReplyToModeWithThreading = resolveReplyToModeWithThreading;
exports.resolveReplyToMode = resolveReplyToMode;
exports.createReplyToModeFilter = createReplyToModeFilter;
exports.resolveImplicitCurrentMessageReplyAllowance = resolveImplicitCurrentMessageReplyAllowance;
exports.resolveBatchedReplyThreadingPolicy = resolveBatchedReplyThreadingPolicy;
exports.createReplyToModeFilterForChannel = createReplyToModeFilterForChannel;
const registry_js_1 = require("../../channels/registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const reply_reference_js_1 = require("./reply-reference.js");
function normalizeReplyToModeChatType(chatType) {
    return chatType === "direct" || chatType === "group" || chatType === "channel"
        ? chatType
        : undefined;
}
function resolveConfiguredReplyToMode(cfg, channel, chatType) {
    const provider = (0, registry_js_1.normalizeAnyChannelId)(channel) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel);
    if (!provider) {
        return "all";
    }
    const channelConfig = cfg.channels?.[provider];
    const normalizedChatType = normalizeReplyToModeChatType(chatType);
    if (normalizedChatType) {
        const scopedMode = channelConfig?.replyToModeByChatType?.[normalizedChatType];
        if (scopedMode !== undefined) {
            return scopedMode;
        }
    }
    if (normalizedChatType === "direct") {
        const legacyDirectMode = channelConfig?.dm?.replyToMode;
        if (legacyDirectMode !== undefined) {
            return legacyDirectMode;
        }
    }
    return channelConfig?.replyToMode ?? "all";
}
function resolveReplyToModeWithThreading(cfg, threading, params = {}) {
    const resolved = threading?.resolveReplyToMode?.({
        cfg,
        accountId: params.accountId,
        chatType: params.chatType,
    });
    return resolved ?? resolveConfiguredReplyToMode(cfg, params.channel, params.chatType);
}
function resolveReplyToMode(cfg, channel, accountId, chatType) {
    void accountId;
    return resolveConfiguredReplyToMode(cfg, channel, chatType);
}
function createReplyToModeFilter(mode, opts = {}) {
    let hasThreaded = false;
    return (payload) => {
        if (!payload.replyToId) {
            return payload;
        }
        if (mode === "off") {
            const isExplicit = Boolean(payload.replyToTag) || Boolean(payload.replyToCurrent);
            // Compaction notices must never be threaded when replyToMode=off — even
            // if they carry explicit reply tags (replyToCurrent).  Honouring the
            // explicit tag here would make status notices appear in-thread while
            // normal assistant replies stay off-thread, contradicting the off-mode
            // expectation.  Strip replyToId unconditionally for compaction payloads.
            if (opts.allowExplicitReplyTagsWhenOff && isExplicit && !payload.isCompactionNotice) {
                return payload;
            }
            return { ...payload, replyToId: undefined };
        }
        if (mode === "all") {
            return payload;
        }
        if ((0, reply_reference_js_1.isSingleUseReplyToMode)(mode) && hasThreaded) {
            // Compaction notices are transient status messages that should always
            // appear in-thread, even after the first assistant block has already
            // consumed the "first" slot.  Let them keep their replyToId.
            if (payload.isCompactionNotice) {
                return payload;
            }
            return { ...payload, replyToId: undefined };
        }
        // Compaction notices are transient status messages — they should be
        // threaded (so they appear in-context), but they must not consume the
        // "first" slot of the replyToMode=first|batched filter.  Skip advancing
        // hasThreaded so the real assistant reply still gets replyToId.
        if ((0, reply_reference_js_1.isSingleUseReplyToMode)(mode) && !payload.isCompactionNotice) {
            hasThreaded = true;
        }
        return payload;
    };
}
function resolveImplicitCurrentMessageReplyAllowance(mode, policy) {
    const implicitCurrentMessage = policy?.implicitCurrentMessage ?? "default";
    if (implicitCurrentMessage === "allow") {
        return true;
    }
    if (implicitCurrentMessage === "deny") {
        return false;
    }
    return mode !== "batched";
}
function resolveBatchedReplyThreadingPolicy(mode, isBatched) {
    if (mode !== "batched") {
        return undefined;
    }
    return {
        implicitCurrentMessage: isBatched ? "allow" : "deny",
    };
}
function createReplyToModeFilterForChannel(mode, channel) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel);
    const isWebchat = normalized === "webchat";
    // Default: allow explicit reply tags/directives even when replyToMode is "off".
    // Unknown channels fail closed; internal webchat stays allowed.
    const allowExplicitReplyTagsWhenOff = normalized ? true : isWebchat;
    return createReplyToModeFilter(mode, {
        allowExplicitReplyTagsWhenOff,
    });
}
