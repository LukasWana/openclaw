"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeDeliveryContext = normalizeDeliveryContext;
exports.normalizeSessionDeliveryFields = normalizeSessionDeliveryFields;
exports.deliveryContextFromSession = deliveryContextFromSession;
exports.mergeDeliveryContext = mergeDeliveryContext;
exports.deliveryContextKey = deliveryContextKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const account_id_js_1 = require("./account-id.js");
const message_channel_core_js_1 = require("./message-channel-core.js");
function normalizeDeliveryContext(context) {
    if (!context) {
        return undefined;
    }
    const channel = typeof context.channel === "string"
        ? ((0, message_channel_core_js_1.normalizeMessageChannel)(context.channel) ?? context.channel.trim())
        : undefined;
    const to = (0, string_coerce_js_1.normalizeOptionalString)(context.to);
    const accountId = (0, account_id_js_1.normalizeAccountId)(context.accountId);
    const threadId = typeof context.threadId === "number" && Number.isFinite(context.threadId)
        ? Math.trunc(context.threadId)
        : typeof context.threadId === "string"
            ? (0, string_coerce_js_1.normalizeOptionalString)(context.threadId)
            : undefined;
    const normalizedThreadId = typeof threadId === "string" ? (threadId ? threadId : undefined) : threadId;
    if (!channel && !to && !accountId && normalizedThreadId == null) {
        return undefined;
    }
    const normalized = {
        channel: channel || undefined,
        to: to || undefined,
        accountId,
    };
    if (normalizedThreadId != null) {
        normalized.threadId = normalizedThreadId;
    }
    return normalized;
}
function normalizeSessionDeliveryFields(source) {
    if (!source) {
        return {
            deliveryContext: undefined,
            lastChannel: undefined,
            lastTo: undefined,
            lastAccountId: undefined,
            lastThreadId: undefined,
        };
    }
    const merged = mergeDeliveryContext(normalizeDeliveryContext({
        channel: source.lastChannel ?? source.channel,
        to: source.lastTo,
        accountId: source.lastAccountId,
        threadId: source.lastThreadId,
    }), normalizeDeliveryContext(source.deliveryContext));
    if (!merged) {
        return {
            deliveryContext: undefined,
            lastChannel: undefined,
            lastTo: undefined,
            lastAccountId: undefined,
            lastThreadId: undefined,
        };
    }
    return {
        deliveryContext: merged,
        lastChannel: merged.channel,
        lastTo: merged.to,
        lastAccountId: merged.accountId,
        lastThreadId: merged.threadId,
    };
}
function deliveryContextFromSession(entry) {
    if (!entry) {
        return undefined;
    }
    const source = {
        channel: entry.channel ?? entry.origin?.provider,
        lastChannel: entry.lastChannel,
        lastTo: entry.lastTo,
        lastAccountId: entry.lastAccountId ?? entry.origin?.accountId,
        lastThreadId: entry.lastThreadId ?? entry.deliveryContext?.threadId ?? entry.origin?.threadId,
        origin: entry.origin,
        deliveryContext: entry.deliveryContext,
    };
    return normalizeSessionDeliveryFields(source).deliveryContext;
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
        // Keep route fields paired to their channel; avoid crossing fields between
        // unrelated channels during session context merges.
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
function deliveryContextKey(context) {
    const normalized = normalizeDeliveryContext(context);
    if (!normalized?.channel || !normalized?.to) {
        return undefined;
    }
    const threadId = normalized.threadId != null && normalized.threadId !== "" ? String(normalized.threadId) : "";
    return `${normalized.channel}|${normalized.to}|${normalized.accountId ?? ""}|${threadId}`;
}
