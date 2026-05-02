"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveApprovalRequestChannelAccountId = exports.resolveApprovalRequestAccountId = exports.doesApprovalRequestMatchChannelAccount = void 0;
exports.resolveApprovalRequestSessionConversation = resolveApprovalRequestSessionConversation;
exports.resolveExecApprovalSessionTarget = resolveExecApprovalSessionTarget;
exports.resolveApprovalRequestSessionTarget = resolveApprovalRequestSessionTarget;
exports.resolveApprovalRequestOriginTarget = resolveApprovalRequestOriginTarget;
const session_conversation_js_1 = require("../channels/plugins/session-conversation.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_load_js_1 = require("../config/sessions/store-load.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const approval_request_account_binding_js_1 = require("./approval-request-account-binding.js");
const targets_js_1 = require("./outbound/targets.js");
var approval_request_account_binding_js_2 = require("./approval-request-account-binding.js");
Object.defineProperty(exports, "doesApprovalRequestMatchChannelAccount", { enumerable: true, get: function () { return approval_request_account_binding_js_2.doesApprovalRequestMatchChannelAccount; } });
Object.defineProperty(exports, "resolveApprovalRequestAccountId", { enumerable: true, get: function () { return approval_request_account_binding_js_2.resolveApprovalRequestAccountId; } });
Object.defineProperty(exports, "resolveApprovalRequestChannelAccountId", { enumerable: true, get: function () { return approval_request_account_binding_js_2.resolveApprovalRequestChannelAccountId; } });
function normalizeOptionalThreadValue(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value !== "string") {
        return undefined;
    }
    const normalized = value.trim();
    return normalized ? normalized : undefined;
}
function isExecApprovalRequest(request) {
    return "command" in request.request;
}
function toExecLikeApprovalRequest(request) {
    if (isExecApprovalRequest(request)) {
        return request;
    }
    return {
        id: request.id,
        request: {
            command: request.request.title,
            sessionKey: request.request.sessionKey ?? undefined,
            turnSourceChannel: request.request.turnSourceChannel ?? undefined,
            turnSourceTo: request.request.turnSourceTo ?? undefined,
            turnSourceAccountId: request.request.turnSourceAccountId ?? undefined,
            turnSourceThreadId: request.request.turnSourceThreadId ?? undefined,
        },
        createdAtMs: request.createdAtMs,
        expiresAtMs: request.expiresAtMs,
    };
}
function normalizeOptionalChannel(value) {
    return (0, message_channel_js_1.normalizeMessageChannel)(value);
}
function resolveApprovalRequestSessionConversation(params) {
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.request.request.sessionKey);
    if (!sessionKey) {
        return null;
    }
    const resolved = (0, session_conversation_js_1.resolveSessionConversationRef)(sessionKey, {
        bundledFallback: params.bundledFallback,
    });
    if (!resolved) {
        return null;
    }
    const expectedChannel = normalizeOptionalChannel(params.channel);
    if (expectedChannel && normalizeOptionalChannel(resolved.channel) !== expectedChannel) {
        return null;
    }
    return {
        channel: resolved.channel,
        kind: resolved.kind,
        id: resolved.id,
        rawId: resolved.rawId,
        threadId: resolved.threadId,
        baseSessionKey: resolved.baseSessionKey,
        baseConversationId: resolved.baseConversationId,
        parentConversationCandidates: resolved.parentConversationCandidates,
    };
}
function resolveExecApprovalSessionTarget(params) {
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
    const target = (0, targets_js_1.resolveSessionDeliveryTarget)({
        entry,
        requestedChannel: "last",
        turnSourceChannel: (0, string_coerce_js_1.normalizeOptionalString)(params.turnSourceChannel),
        turnSourceTo: (0, string_coerce_js_1.normalizeOptionalString)(params.turnSourceTo),
        turnSourceAccountId: (0, string_coerce_js_1.normalizeOptionalString)(params.turnSourceAccountId),
        turnSourceThreadId: normalizeOptionalThreadValue(params.turnSourceThreadId),
    });
    if (!target.to) {
        return null;
    }
    return {
        channel: (0, string_coerce_js_1.normalizeOptionalString)(target.channel),
        to: target.to,
        accountId: (0, string_coerce_js_1.normalizeOptionalString)(target.accountId),
        threadId: normalizeOptionalThreadValue(target.threadId),
    };
}
function resolveApprovalRequestSessionTarget(params) {
    const execLikeRequest = toExecLikeApprovalRequest(params.request);
    return resolveExecApprovalSessionTarget({
        cfg: params.cfg,
        request: execLikeRequest,
        turnSourceChannel: execLikeRequest.request.turnSourceChannel ?? undefined,
        turnSourceTo: execLikeRequest.request.turnSourceTo ?? undefined,
        turnSourceAccountId: execLikeRequest.request.turnSourceAccountId ?? undefined,
        turnSourceThreadId: execLikeRequest.request.turnSourceThreadId ?? undefined,
    });
}
function resolveApprovalRequestStoredSessionTarget(params) {
    const execLikeRequest = toExecLikeApprovalRequest(params.request);
    return resolveExecApprovalSessionTarget({
        cfg: params.cfg,
        request: execLikeRequest,
    });
}
function resolveApprovalRequestOriginTarget(params) {
    if (!(0, approval_request_account_binding_js_1.doesApprovalRequestMatchChannelAccount)({
        cfg: params.cfg,
        request: params.request,
        channel: params.channel,
        accountId: params.accountId,
    })) {
        return null;
    }
    const turnSourceTarget = params.resolveTurnSourceTarget(params.request);
    const expectedChannel = normalizeOptionalChannel(params.channel);
    const sessionTargetBinding = resolveApprovalRequestStoredSessionTarget({
        cfg: params.cfg,
        request: params.request,
    });
    const sessionTarget = sessionTargetBinding &&
        normalizeOptionalChannel(sessionTargetBinding.channel) === expectedChannel
        ? params.resolveSessionTarget(sessionTargetBinding)
        : null;
    if (turnSourceTarget && sessionTarget && !params.targetsMatch(turnSourceTarget, sessionTarget)) {
        return null;
    }
    return (turnSourceTarget ?? sessionTarget ?? params.resolveFallbackTarget?.(params.request) ?? null);
}
