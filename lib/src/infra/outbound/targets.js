"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionDeliveryTarget = void 0;
exports.resolveOutboundTarget = resolveOutboundTarget;
exports.resolveHeartbeatDeliveryTarget = resolveHeartbeatDeliveryTarget;
exports.resolveHeartbeatSenderContext = resolveHeartbeatSenderContext;
const channel_config_helpers_1 = require("openclaw/plugin-sdk/channel-config-helpers");
const chat_type_js_1 = require("../../channels/chat-type.js");
const session_key_js_1 = require("../../routing/session-key.js");
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const channel_resolution_js_1 = require("./channel-resolution.js");
const targets_resolve_shared_js_1 = require("./targets-resolve-shared.js");
var targets_session_js_1 = require("./targets-session.js");
Object.defineProperty(exports, "resolveSessionDeliveryTarget", { enumerable: true, get: function () { return targets_session_js_1.resolveSessionDeliveryTarget; } });
const targets_session_js_2 = require("./targets-session.js");
// Channel docking: prefer plugin.outbound.resolveTarget + allowFrom to normalize destinations.
function resolveOutboundTarget(params) {
    return ((0, targets_resolve_shared_js_1.resolveOutboundTargetWithPlugin)({
        plugin: (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
            channel: params.channel,
            cfg: params.cfg,
        }),
        target: params,
        onMissingPlugin: () => params.channel === message_channel_js_1.INTERNAL_MESSAGE_CHANNEL
            ? undefined
            : {
                ok: false,
                error: new Error(`Unsupported channel: ${params.channel}`),
            },
    }) ?? {
        ok: false,
        error: new Error(`Unsupported channel: ${params.channel}`),
    });
}
function resolveHeartbeatDeliveryTarget(params) {
    const { cfg, entry } = params;
    const heartbeat = params.heartbeat ?? cfg.agents?.defaults?.heartbeat;
    const rawTarget = heartbeat?.target;
    let target = "none";
    if (rawTarget === "none" || rawTarget === "last") {
        target = rawTarget;
    }
    else if (typeof rawTarget === "string") {
        const normalized = (0, channel_resolution_js_1.normalizeDeliverableOutboundChannel)(rawTarget);
        if (normalized) {
            target = normalized;
        }
    }
    if (target === "none") {
        const base = (0, targets_session_js_2.resolveSessionDeliveryTarget)({ entry });
        return buildNoHeartbeatDeliveryTarget({
            reason: "target-none",
            lastChannel: base.lastChannel,
            lastAccountId: base.lastAccountId,
        });
    }
    const resolvedTurnSource = target === "last"
        ? (0, delivery_context_shared_js_1.mergeDeliveryContext)(params.turnSource, (0, delivery_context_shared_js_1.deliveryContextFromSession)(entry))
        : undefined;
    const resolvedTarget = (0, targets_session_js_2.resolveSessionDeliveryTarget)({
        entry,
        requestedChannel: target === "last" ? "last" : target,
        explicitTo: heartbeat?.to,
        mode: "heartbeat",
        turnSourceChannel: resolvedTurnSource?.channel && (0, message_channel_js_1.isDeliverableMessageChannel)(resolvedTurnSource.channel)
            ? resolvedTurnSource.channel
            : undefined,
        turnSourceTo: resolvedTurnSource?.to,
        turnSourceAccountId: resolvedTurnSource?.accountId,
        // Only pass threadId from an explicit turn source (e.g., restart sentinel's
        // delivery context). Do NOT fall back to session-stored threadId here —
        // heartbeat mode intentionally drops inherited thread IDs to avoid replying
        // in stale threads (e.g., Slack thread_ts). The sentinel's delivery context
        // carries the correct topic/thread ID when present.
        turnSourceThreadId: params.turnSource?.threadId,
    });
    const heartbeatAccountId = heartbeat?.accountId?.trim();
    // Use explicit accountId from heartbeat config if provided, otherwise fall back to session
    let effectiveAccountId = heartbeatAccountId || resolvedTarget.accountId;
    if (heartbeatAccountId && resolvedTarget.channel) {
        const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
            channel: resolvedTarget.channel,
            cfg,
        });
        const listAccountIds = plugin?.config.listAccountIds;
        const accountIds = listAccountIds ? listAccountIds(cfg) : [];
        if (accountIds.length > 0) {
            const normalizedAccountId = (0, session_key_js_1.normalizeAccountId)(heartbeatAccountId);
            const normalizedAccountIds = new Set(accountIds.map((accountId) => (0, session_key_js_1.normalizeAccountId)(accountId)));
            if (!normalizedAccountIds.has(normalizedAccountId)) {
                return buildNoHeartbeatDeliveryTarget({
                    reason: "unknown-account",
                    accountId: normalizedAccountId,
                    lastChannel: resolvedTarget.lastChannel,
                    lastAccountId: resolvedTarget.lastAccountId,
                });
            }
            effectiveAccountId = normalizedAccountId;
        }
    }
    if (!resolvedTarget.channel || !resolvedTarget.to) {
        return buildNoHeartbeatDeliveryTarget({
            reason: "no-target",
            accountId: effectiveAccountId,
            lastChannel: resolvedTarget.lastChannel,
            lastAccountId: resolvedTarget.lastAccountId,
        });
    }
    const resolved = resolveOutboundTarget({
        channel: resolvedTarget.channel,
        to: resolvedTarget.to,
        cfg,
        accountId: effectiveAccountId,
        mode: "heartbeat",
    });
    if (!resolved.ok) {
        return buildNoHeartbeatDeliveryTarget({
            reason: "no-target",
            accountId: effectiveAccountId,
            lastChannel: resolvedTarget.lastChannel,
            lastAccountId: resolvedTarget.lastAccountId,
        });
    }
    const sessionChatTypeHint = target === "last" && !heartbeat?.to ? (0, chat_type_js_1.normalizeChatType)(entry?.chatType) : undefined;
    const deliveryChatType = resolveHeartbeatDeliveryChatType({
        channel: resolvedTarget.channel,
        to: resolved.to,
        sessionChatType: sessionChatTypeHint,
    });
    if (deliveryChatType === "direct" && heartbeat?.directPolicy === "block") {
        return buildNoHeartbeatDeliveryTarget({
            reason: "dm-blocked",
            accountId: effectiveAccountId,
            lastChannel: resolvedTarget.lastChannel,
            lastAccountId: resolvedTarget.lastAccountId,
        });
    }
    let reason;
    const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
        channel: resolvedTarget.channel,
        cfg,
    });
    if (plugin?.config.resolveAllowFrom) {
        const explicit = resolveOutboundTarget({
            channel: resolvedTarget.channel,
            to: resolvedTarget.to,
            cfg,
            accountId: effectiveAccountId,
            mode: "explicit",
        });
        if (explicit.ok && explicit.to !== resolved.to) {
            reason = "allowFrom-fallback";
        }
    }
    const inheritedHeartbeatThreadId = shouldReuseHeartbeatTelegramTopicThread({
        target,
        heartbeat,
        turnSource: params.turnSource,
        entry,
        resolvedTarget,
    })
        ? resolvedTarget.lastThreadId
        : undefined;
    return {
        channel: resolvedTarget.channel,
        to: resolved.to,
        reason,
        accountId: effectiveAccountId,
        // Heartbeats normally avoid inheriting session reply-thread IDs, but
        // Telegram forum-topic sessions encode the topic as part of the
        // destination identity. Preserve that topic routing when the heartbeat is
        // still targeting the same group session.
        threadId: resolvedTarget.threadId ?? inheritedHeartbeatThreadId,
        lastChannel: resolvedTarget.lastChannel,
        lastAccountId: resolvedTarget.lastAccountId,
    };
}
function buildNoHeartbeatDeliveryTarget(params) {
    return {
        channel: "none",
        reason: params.reason,
        accountId: params.accountId,
        lastChannel: params.lastChannel,
        lastAccountId: params.lastAccountId,
    };
}
function inferChatTypeFromTarget(params) {
    const to = params.to.trim();
    if (!to) {
        return undefined;
    }
    if (/^user:/i.test(to)) {
        return "direct";
    }
    if (/^(channel:|thread:)/i.test(to)) {
        return "channel";
    }
    if (/^group:/i.test(to)) {
        return "group";
    }
    return ((0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
        channel: params.channel,
    })?.messaging?.inferTargetChatType?.({ to }) ?? undefined);
}
function resolveHeartbeatDeliveryChatType(params) {
    if (params.sessionChatType) {
        return params.sessionChatType;
    }
    return inferChatTypeFromTarget({
        channel: params.channel,
        to: params.to,
    });
}
function shouldReuseHeartbeatTelegramTopicThread(params) {
    return (params.resolvedTarget.threadId == null &&
        params.target === "last" &&
        !params.heartbeat?.to &&
        params.turnSource?.threadId == null &&
        params.resolvedTarget.channel === "telegram" &&
        params.resolvedTarget.lastChannel === "telegram" &&
        Boolean(params.resolvedTarget.to) &&
        Boolean(params.resolvedTarget.lastTo) &&
        params.resolvedTarget.to === params.resolvedTarget.lastTo &&
        (0, chat_type_js_1.normalizeChatType)(params.entry?.chatType) === "group");
}
function resolveHeartbeatSenderId(params) {
    const { allowFrom, deliveryTo, lastTo, provider } = params;
    const candidates = [
        deliveryTo?.trim(),
        provider && deliveryTo ? `${provider}:${deliveryTo}` : undefined,
        lastTo?.trim(),
        provider && lastTo ? `${provider}:${lastTo}` : undefined,
    ].filter((val) => Boolean(val?.trim()));
    const allowList = (0, channel_config_helpers_1.mapAllowFromEntries)(allowFrom).filter((entry) => entry && entry !== "*");
    if (allowFrom.includes("*")) {
        return candidates[0] ?? "heartbeat";
    }
    if (candidates.length > 0 && allowList.length > 0) {
        const matched = candidates.find((candidate) => allowList.includes(candidate));
        if (matched) {
            return matched;
        }
    }
    if (candidates.length > 0 && allowList.length === 0) {
        return candidates[0];
    }
    if (allowList.length > 0) {
        return allowList[0];
    }
    return candidates[0] ?? "heartbeat";
}
function resolveHeartbeatSenderContext(params) {
    const provider = params.delivery.channel !== "none" ? params.delivery.channel : params.delivery.lastChannel;
    const accountId = params.delivery.accountId ??
        (provider === params.delivery.lastChannel ? params.delivery.lastAccountId : undefined);
    const allowFromRaw = provider
        ? ((0, channel_resolution_js_1.resolveOutboundChannelPlugin)({
            channel: provider,
            cfg: params.cfg,
        })?.config.resolveAllowFrom?.({
            cfg: params.cfg,
            accountId,
        }) ?? [])
        : [];
    const allowFrom = (0, channel_config_helpers_1.mapAllowFromEntries)(allowFromRaw);
    const sender = resolveHeartbeatSenderId({
        allowFrom,
        deliveryTo: params.delivery.to,
        lastTo: params.entry?.lastTo,
        provider,
    });
    return { sender, provider, allowFrom };
}
