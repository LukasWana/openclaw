"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAnnounceOrigin = resolveAnnounceOrigin;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
function normalizeDeliveryContext(context) {
    if (!context) {
        return undefined;
    }
    const normalized = {
        channel: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(context.channel),
        to: (0, string_coerce_js_1.normalizeOptionalString)(context.to),
        accountId: (0, string_coerce_js_1.normalizeOptionalString)(context.accountId),
    };
    const threadId = (0, string_coerce_js_1.normalizeOptionalThreadValue)(context.threadId);
    if (threadId != null) {
        normalized.threadId = threadId;
    }
    if (!normalized.channel &&
        !normalized.to &&
        !normalized.accountId &&
        normalized.threadId == null) {
        return undefined;
    }
    return normalized;
}
function mergeDeliveryContext(primary, fallback) {
    const normalizedPrimary = normalizeDeliveryContext(primary);
    const normalizedFallback = normalizeDeliveryContext(fallback);
    if (!normalizedPrimary && !normalizedFallback) {
        return undefined;
    }
    const channelsConflict = normalizedPrimary?.channel &&
        normalizedFallback?.channel &&
        normalizedPrimary.channel !== normalizedFallback.channel;
    return normalizeDeliveryContext({
        channel: normalizedPrimary?.channel ?? normalizedFallback?.channel,
        to: channelsConflict
            ? normalizedPrimary?.to
            : (normalizedPrimary?.to ?? normalizedFallback?.to),
        accountId: channelsConflict
            ? normalizedPrimary?.accountId
            : (normalizedPrimary?.accountId ?? normalizedFallback?.accountId),
        threadId: channelsConflict
            ? normalizedPrimary?.threadId
            : (normalizedPrimary?.threadId ?? normalizedFallback?.threadId),
    });
}
function deliveryContextFromSession(entry) {
    if (!entry) {
        return undefined;
    }
    return normalizeDeliveryContext({
        channel: entry.deliveryContext?.channel ??
            entry.lastChannel ??
            entry.channel ??
            entry.origin?.provider,
        to: entry.deliveryContext?.to ?? entry.lastTo,
        accountId: entry.deliveryContext?.accountId ?? entry.lastAccountId ?? entry.origin?.accountId,
        threadId: entry.deliveryContext?.threadId ?? entry.lastThreadId ?? entry.origin?.threadId,
    });
}
function normalizeTelegramAnnounceTarget(target) {
    const trimmed = target?.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.startsWith("group:")) {
        return `telegram:${trimmed.slice("group:".length)}`;
    }
    if (!trimmed.startsWith("telegram:")) {
        return undefined;
    }
    const raw = trimmed.slice("telegram:".length);
    const topicMatch = /^(.*):topic:[^:]+$/u.exec(raw);
    return `telegram:${topicMatch?.[1] ?? raw}`;
}
function shouldStripThreadFromAnnounceEntry(normalizedRequester, normalizedEntry) {
    if (!normalizedRequester?.to ||
        normalizedRequester.threadId != null ||
        normalizedEntry?.threadId == null) {
        return false;
    }
    const requesterChannel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(normalizedRequester.channel);
    if (requesterChannel === "telegram") {
        const requesterTarget = normalizeTelegramAnnounceTarget(normalizedRequester.to);
        const entryTarget = normalizeTelegramAnnounceTarget(normalizedEntry?.to);
        if (requesterTarget && entryTarget) {
            return requesterTarget !== entryTarget;
        }
    }
    const requesterTarget = (0, string_coerce_js_1.normalizeOptionalString)(normalizedRequester.to);
    const entryTarget = (0, string_coerce_js_1.normalizeOptionalString)(normalizedEntry?.to);
    if (requesterTarget && entryTarget) {
        return requesterTarget !== entryTarget;
    }
    return false;
}
function resolveAnnounceOrigin(entry, requesterOrigin) {
    const normalizedRequester = normalizeDeliveryContext(requesterOrigin);
    const normalizedEntry = deliveryContextFromSession(entry);
    if (normalizedRequester?.channel && (0, message_channel_js_1.isInternalMessageChannel)(normalizedRequester.channel)) {
        return mergeDeliveryContext({
            accountId: normalizedRequester.accountId,
            threadId: normalizedRequester.threadId,
        }, normalizedEntry);
    }
    const entryForMerge = normalizedEntry && shouldStripThreadFromAnnounceEntry(normalizedRequester, normalizedEntry)
        ? (() => {
            const { threadId: _ignore, ...rest } = normalizedEntry;
            return rest;
        })()
        : normalizedEntry;
    return mergeDeliveryContext(normalizedRequester, entryForMerge);
}
