"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOutboundSessionRoute = resolveOutboundSessionRoute;
exports.ensureOutboundSessionEntry = ensureOutboundSessionEntry;
const index_js_1 = require("../../channels/plugins/index.js");
const inbound_runtime_js_1 = require("../../config/sessions/inbound.runtime.js");
const resolve_route_js_1 = require("../../routing/resolve-route.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveOutboundChannelPlugin(channel) {
    return (0, index_js_1.getChannelPlugin)(channel);
}
function stripProviderPrefix(raw, channel) {
    const trimmed = raw.trim();
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const prefix = `${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(channel)}:`;
    if (lower.startsWith(prefix)) {
        return trimmed.slice(prefix.length).trim();
    }
    return trimmed;
}
function stripKindPrefix(raw) {
    return raw.replace(/^(user|channel|group|conversation|room|dm):/i, "").trim();
}
function inferPeerKind(params) {
    const resolvedKind = params.resolvedTarget?.kind;
    if (resolvedKind === "user") {
        return "direct";
    }
    if (resolvedKind === "channel") {
        return "channel";
    }
    if (resolvedKind === "group") {
        const plugin = resolveOutboundChannelPlugin(params.channel);
        const chatTypes = plugin?.capabilities?.chatTypes ?? [];
        const supportsChannel = chatTypes.includes("channel");
        const supportsGroup = chatTypes.includes("group");
        if (supportsChannel && !supportsGroup) {
            return "channel";
        }
        return "group";
    }
    return "direct";
}
function buildBaseSessionKey(params) {
    return (0, resolve_route_js_1.buildAgentSessionKey)({
        agentId: params.agentId,
        channel: params.channel,
        accountId: params.accountId,
        peer: params.peer,
        dmScope: params.cfg.session?.dmScope ?? "main",
        identityLinks: params.cfg.session?.identityLinks,
    });
}
function resolveFallbackSession(params) {
    const trimmed = stripProviderPrefix(params.target, params.channel).trim();
    if (!trimmed) {
        return null;
    }
    const peerKind = inferPeerKind({
        channel: params.channel,
        resolvedTarget: params.resolvedTarget,
    });
    const peerId = stripKindPrefix(trimmed);
    if (!peerId) {
        return null;
    }
    const peer = { kind: peerKind, id: peerId };
    const baseSessionKey = buildBaseSessionKey({
        cfg: params.cfg,
        agentId: params.agentId,
        channel: params.channel,
        accountId: params.accountId,
        peer,
    });
    const chatType = peerKind === "direct" ? "direct" : peerKind === "channel" ? "channel" : "group";
    const from = peerKind === "direct"
        ? `${params.channel}:${peerId}`
        : `${params.channel}:${peerKind}:${peerId}`;
    const toPrefix = peerKind === "direct" ? "user" : "channel";
    return {
        sessionKey: baseSessionKey,
        baseSessionKey,
        peer,
        chatType,
        from,
        to: `${toPrefix}:${peerId}`,
    };
}
async function resolveOutboundSessionRoute(params) {
    const target = params.target.trim();
    if (!target) {
        return null;
    }
    const nextParams = { ...params, target };
    const resolver = resolveOutboundChannelPlugin(params.channel)?.messaging
        ?.resolveOutboundSessionRoute;
    if (resolver) {
        return await resolver(nextParams);
    }
    return resolveFallbackSession(nextParams);
}
async function ensureOutboundSessionEntry(params) {
    const storePath = (0, inbound_runtime_js_1.resolveStorePath)(params.cfg.session?.store, {
        agentId: (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.route.sessionKey),
    });
    const ctx = {
        From: params.route.from,
        To: params.route.to,
        SessionKey: params.route.sessionKey,
        AccountId: params.accountId ?? undefined,
        ChatType: params.route.chatType,
        Provider: params.channel,
        Surface: params.channel,
        MessageThreadId: params.route.threadId,
        OriginatingChannel: params.channel,
        OriginatingTo: params.route.to,
    };
    try {
        await (0, inbound_runtime_js_1.recordSessionMetaFromInbound)({
            storePath,
            sessionKey: params.route.sessionKey,
            ctx,
        });
    }
    catch {
        // Do not block outbound sends on session meta writes.
    }
}
