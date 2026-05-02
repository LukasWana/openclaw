"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMessageSecretScope = resolveMessageSecretScope;
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
function resolveScopedChannelCandidate(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const normalized = (0, message_channel_js_1.normalizeMessageChannel)(value);
    if (!normalized || !(0, message_channel_js_1.isDeliverableMessageChannel)(normalized)) {
        return undefined;
    }
    return normalized;
}
function resolveChannelFromTargetValue(target) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(target);
    if (!trimmed) {
        return undefined;
    }
    const separator = trimmed.indexOf(":");
    if (separator <= 0) {
        return undefined;
    }
    return resolveScopedChannelCandidate(trimmed.slice(0, separator));
}
function resolveChannelFromTargets(targets) {
    if (!Array.isArray(targets)) {
        return undefined;
    }
    const seen = new Set();
    for (const target of targets) {
        const channel = resolveChannelFromTargetValue(target);
        if (channel) {
            seen.add(channel);
        }
    }
    if (seen.size !== 1) {
        return undefined;
    }
    return [...seen][0];
}
function resolveScopedAccountId(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAccountId)(trimmed);
}
function resolveMessageSecretScope(params) {
    const channel = resolveScopedChannelCandidate(params.channel) ??
        resolveChannelFromTargetValue(params.target) ??
        resolveChannelFromTargets(params.targets) ??
        resolveScopedChannelCandidate(params.fallbackChannel);
    const accountId = resolveScopedAccountId(params.accountId) ??
        resolveScopedAccountId(params.fallbackAccountId ?? undefined);
    return {
        ...(channel ? { channel } : {}),
        ...(accountId ? { accountId } : {}),
    };
}
