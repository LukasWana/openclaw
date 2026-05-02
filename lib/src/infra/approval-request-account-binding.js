"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveApprovalRequestAccountId = resolveApprovalRequestAccountId;
exports.resolveApprovalRequestChannelAccountId = resolveApprovalRequestChannelAccountId;
exports.doesApprovalRequestMatchChannelAccount = doesApprovalRequestMatchChannelAccount;
const paths_js_1 = require("../config/sessions/paths.js");
const store_load_js_1 = require("../config/sessions/store-load.js");
const account_id_js_1 = require("../routing/account-id.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
function normalizeOptionalChannel(value) {
    return (0, message_channel_js_1.normalizeMessageChannel)(value);
}
function resolvePersistedApprovalRequestSessionBinding(params) {
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.request.request.sessionKey);
    if (!sessionKey) {
        return null;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(sessionKey);
    const agentId = parsed?.agentId ?? params.request.request.agentId ?? "main";
    const storePath = (0, paths_js_1.resolveStorePath)(params.cfg.session?.store, { agentId });
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    const entry = store[sessionKey];
    if (!entry) {
        return null;
    }
    const channel = normalizeOptionalChannel(entry.origin?.provider ?? entry.lastChannel);
    const accountId = (0, account_id_js_1.normalizeOptionalAccountId)(entry.origin?.accountId ?? entry.lastAccountId);
    return channel || accountId ? { channel, accountId } : null;
}
function resolveApprovalRequestAccountId(params) {
    const expectedChannel = normalizeOptionalChannel(params.channel);
    const turnSourceChannel = normalizeOptionalChannel(params.request.request.turnSourceChannel);
    if (expectedChannel && turnSourceChannel && turnSourceChannel !== expectedChannel) {
        return null;
    }
    const turnSourceAccountId = (0, account_id_js_1.normalizeOptionalAccountId)(params.request.request.turnSourceAccountId);
    if (turnSourceAccountId) {
        return turnSourceAccountId;
    }
    const sessionBinding = resolvePersistedApprovalRequestSessionBinding(params);
    const sessionChannel = sessionBinding?.channel;
    if (expectedChannel && sessionChannel && sessionChannel !== expectedChannel) {
        return null;
    }
    return sessionBinding?.accountId ?? null;
}
function resolveApprovalRequestChannelAccountId(params) {
    const expectedChannel = normalizeOptionalChannel(params.channel);
    if (!expectedChannel) {
        return null;
    }
    const turnSourceChannel = normalizeOptionalChannel(params.request.request.turnSourceChannel);
    if (!turnSourceChannel || turnSourceChannel === expectedChannel) {
        return resolveApprovalRequestAccountId(params);
    }
    const sessionBinding = resolvePersistedApprovalRequestSessionBinding(params);
    return sessionBinding?.channel === expectedChannel ? (sessionBinding.accountId ?? null) : null;
}
function doesApprovalRequestMatchChannelAccount(params) {
    const expectedChannel = normalizeOptionalChannel(params.channel);
    if (!expectedChannel) {
        return false;
    }
    const turnSourceChannel = normalizeOptionalChannel(params.request.request.turnSourceChannel);
    if (turnSourceChannel && turnSourceChannel !== expectedChannel) {
        return false;
    }
    const turnSourceAccountId = (0, account_id_js_1.normalizeOptionalAccountId)(params.request.request.turnSourceAccountId);
    const expectedAccountId = (0, account_id_js_1.normalizeOptionalAccountId)(params.accountId);
    if (turnSourceAccountId) {
        return !expectedAccountId || expectedAccountId === turnSourceAccountId;
    }
    const sessionBinding = resolvePersistedApprovalRequestSessionBinding(params);
    const sessionChannel = sessionBinding?.channel;
    if (sessionChannel && sessionChannel !== expectedChannel) {
        return false;
    }
    const boundAccountId = sessionBinding?.accountId;
    return !expectedAccountId || !boundAccountId || expectedAccountId === boundAccountId;
}
