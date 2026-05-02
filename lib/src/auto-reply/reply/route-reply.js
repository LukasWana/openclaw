"use strict";
/**
 * Provider-agnostic reply router.
 *
 * Routes replies to the originating channel based on OriginatingChannel/OriginatingTo
 * instead of using the session's lastChannel. This ensures replies go back to the
 * provider where the message originated, even when the main session is shared
 * across multiple providers.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.routeReply = routeReply;
exports.isRoutableChannel = isRoutableChannel;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const identity_js_1 = require("../../agents/identity.js");
const bundled_js_1 = require("../../channels/plugins/bundled.js");
const index_js_1 = require("../../channels/plugins/index.js");
const registry_js_1 = require("../../channels/registry.js");
const errors_js_1 = require("../../infra/errors.js");
const session_context_js_1 = require("../../infra/outbound/session-context.js");
const payload_js_1 = require("../../interactive/payload.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const normalize_reply_js_1 = require("./normalize-reply.js");
const reply_payloads_js_1 = require("./reply-payloads.js");
let deliverRuntimePromise = null;
function loadDeliverRuntime() {
    deliverRuntimePromise ?? (deliverRuntimePromise = Promise.resolve().then(() => __importStar(require("../../infra/outbound/deliver-runtime.js"))));
    return deliverRuntimePromise;
}
/**
 * Routes a reply payload to the specified channel.
 *
 * This function provides a unified interface for sending messages to any
 * supported provider. It's used by the followup queue to route replies
 * back to the originating channel when OriginatingChannel/OriginatingTo
 * are set.
 */
async function routeReply(params) {
    const { payload, channel, to, accountId, threadId, cfg, abortSignal } = params;
    if ((0, reply_payloads_js_1.shouldSuppressReasoningPayload)(payload)) {
        return { ok: true };
    }
    const normalizedChannel = (0, message_channel_js_1.normalizeMessageChannel)(channel);
    const channelId = (0, index_js_1.normalizeChannelId)(channel) ?? (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) ?? null;
    const plugin = channelId
        ? ((0, index_js_1.getLoadedChannelPlugin)(channelId) ?? (0, bundled_js_1.getBundledChannelPlugin)(channelId))
        : undefined;
    const messaging = plugin?.messaging;
    const threading = plugin?.threading;
    const resolvedAgentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: cfg,
        })
        : undefined;
    // Debug: `pnpm test src/auto-reply/reply/route-reply.test.ts`
    const responsePrefix = params.sessionKey
        ? (0, identity_js_1.resolveEffectiveMessagesConfig)(cfg, resolvedAgentId ?? (0, agent_scope_js_1.resolveSessionAgentId)({ config: cfg }), { channel: normalizedChannel, accountId }).responsePrefix
        : cfg.messages?.responsePrefix === "auto"
            ? undefined
            : cfg.messages?.responsePrefix;
    const normalized = (0, normalize_reply_js_1.normalizeReplyPayload)(payload, {
        responsePrefix,
        transformReplyPayload: messaging?.transformReplyPayload
            ? (nextPayload) => messaging.transformReplyPayload?.({
                payload: nextPayload,
                cfg,
                accountId,
            }) ?? nextPayload
            : undefined,
    });
    if (!normalized) {
        return { ok: true };
    }
    const externalPayload = {
        ...normalized,
        text: (0, reply_payloads_js_1.formatBtwTextForExternalDelivery)(normalized),
    };
    let text = externalPayload.text ?? "";
    let mediaUrls = (externalPayload.mediaUrls?.filter(Boolean) ?? []).length
        ? externalPayload.mediaUrls?.filter(Boolean)
        : externalPayload.mediaUrl
            ? [externalPayload.mediaUrl]
            : [];
    const replyToId = externalPayload.replyToId;
    const hasChannelData = messaging?.hasStructuredReplyPayload?.({
        payload: externalPayload,
    });
    // Skip empty replies.
    if (!(0, payload_js_1.hasReplyPayloadContent)({
        ...externalPayload,
        text,
        mediaUrls,
    }, {
        hasChannelData,
    })) {
        return { ok: true };
    }
    if (channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return {
            ok: false,
            error: "Webchat routing not supported for queued replies",
        };
    }
    if (!channelId) {
        return { ok: false, error: `Unknown channel: ${String(channel)}` };
    }
    if (abortSignal?.aborted) {
        return { ok: false, error: "Reply routing aborted" };
    }
    const replyTransport = threading?.resolveReplyTransport?.({
        cfg,
        accountId,
        threadId,
        replyToId,
    }) ?? null;
    const resolvedReplyToId = replyTransport?.replyToId ?? replyToId ?? undefined;
    const resolvedThreadId = replyTransport && Object.hasOwn(replyTransport, "threadId")
        ? (replyTransport.threadId ?? null)
        : (threadId ?? null);
    try {
        // Provider docking: this is an execution boundary (we're about to send).
        // Keep the module cheap to import by loading outbound plumbing lazily.
        const { deliverOutboundPayloads } = await loadDeliverRuntime();
        const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
            cfg,
            agentId: resolvedAgentId,
            sessionKey: params.sessionKey,
            requesterSenderId: params.requesterSenderId,
            requesterSenderName: params.requesterSenderName,
            requesterSenderUsername: params.requesterSenderUsername,
            requesterSenderE164: params.requesterSenderE164,
        });
        const results = await deliverOutboundPayloads({
            cfg,
            channel: channelId,
            to,
            accountId: accountId ?? undefined,
            payloads: [externalPayload],
            replyToId: resolvedReplyToId ?? null,
            threadId: resolvedThreadId,
            session: outboundSession,
            abortSignal,
            mirror: params.mirror !== false && params.sessionKey
                ? {
                    sessionKey: params.sessionKey,
                    agentId: resolvedAgentId,
                    text,
                    mediaUrls,
                    ...(params.isGroup != null ? { isGroup: params.isGroup } : {}),
                    ...(params.groupId ? { groupId: params.groupId } : {}),
                }
                : undefined,
        });
        const last = results.at(-1);
        return { ok: true, messageId: last?.messageId };
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return {
            ok: false,
            error: `Failed to route reply to ${channel}: ${message}`,
        };
    }
}
/**
 * Checks if a channel type is routable via routeReply.
 *
 * Some channels (webchat) require special handling and cannot be routed through
 * this generic interface.
 */
function isRoutableChannel(channel) {
    if (!channel || channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return false;
    }
    return (0, registry_js_1.normalizeChatChannelId)(channel) !== null || (0, index_js_1.normalizeChannelId)(channel) !== null;
}
