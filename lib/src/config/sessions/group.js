"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGroupDisplayName = buildGroupDisplayName;
exports.resolveGroupSessionKey = resolveGroupSessionKey;
const registry_js_1 = require("../../channels/plugins/registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const getGroupSurfaces = () => new Set([...(0, message_channel_js_1.listDeliverableMessageChannels)(), "webchat"]);
function resolveImplicitGroupSurface(params) {
    if (params.from.endsWith("@g.us")) {
        return { provider: "whatsapp", chatType: "group" };
    }
    if (params.normalizedChatType) {
        return null;
    }
    return null;
}
function resolveLegacyGroupSessionKey(ctx) {
    for (const plugin of (0, registry_js_1.listChannelPlugins)()) {
        const resolved = plugin.messaging?.resolveLegacyGroupSessionKey?.(ctx);
        if (resolved) {
            return resolved;
        }
    }
    return null;
}
function normalizeGroupLabel(raw) {
    return (0, string_normalization_js_1.normalizeHyphenSlug)(raw);
}
function shortenGroupId(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!trimmed) {
        return "";
    }
    if (trimmed.length <= 14) {
        return trimmed;
    }
    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}
function buildGroupDisplayName(params) {
    const providerKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.provider) ?? "group";
    const groupChannel = (0, string_coerce_js_1.normalizeOptionalString)(params.groupChannel);
    const space = (0, string_coerce_js_1.normalizeOptionalString)(params.space);
    const subject = (0, string_coerce_js_1.normalizeOptionalString)(params.subject);
    const detail = (groupChannel && space
        ? `${space}${groupChannel.startsWith("#") ? "" : "#"}${groupChannel}`
        : groupChannel || subject || space || "") || "";
    const fallbackId = (0, string_coerce_js_1.normalizeOptionalString)(params.id) ?? params.key;
    const rawLabel = detail || fallbackId;
    let token = normalizeGroupLabel(rawLabel);
    if (!token) {
        token = normalizeGroupLabel(shortenGroupId(rawLabel));
    }
    if (!params.groupChannel && token.startsWith("#")) {
        token = token.replace(/^#+/, "");
    }
    if (token && !/^[@#]/.test(token) && !token.startsWith("g-") && !token.includes("#")) {
        token = `g-${token}`;
    }
    return token ? `${providerKey}:${token}` : providerKey;
}
function resolveGroupSessionKey(ctx) {
    const from = (0, string_coerce_js_1.normalizeOptionalString)(ctx.From) ?? "";
    const chatType = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.ChatType);
    const normalizedChatType = chatType === "channel" ? "channel" : chatType === "group" ? "group" : undefined;
    const implicitGroupSurface = resolveImplicitGroupSurface({ from, normalizedChatType });
    const legacyResolution = resolveLegacyGroupSessionKey(ctx);
    const looksLikeGroup = normalizedChatType === "group" ||
        normalizedChatType === "channel" ||
        from.includes(":group:") ||
        from.includes(":channel:") ||
        implicitGroupSurface !== null ||
        legacyResolution !== null;
    if (!looksLikeGroup) {
        return null;
    }
    const providerHint = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Provider);
    const parts = from.split(":").filter(Boolean);
    const head = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parts[0]);
    const headIsSurface = head ? getGroupSurfaces().has(head) : false;
    if (!headIsSurface && !providerHint && legacyResolution) {
        return legacyResolution;
    }
    const provider = headIsSurface
        ? head
        : (providerHint ?? implicitGroupSurface?.provider ?? legacyResolution?.channel);
    if (!provider) {
        return null;
    }
    const second = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(parts[1]);
    const secondIsKind = second === "group" || second === "channel";
    const kind = secondIsKind
        ? second
        : from.includes(":channel:") || normalizedChatType === "channel"
            ? "channel"
            : (implicitGroupSurface?.chatType ?? "group");
    const id = headIsSurface
        ? secondIsKind
            ? parts.slice(2).join(":")
            : parts.slice(1).join(":")
        : from;
    const finalId = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(id);
    if (!finalId) {
        return null;
    }
    return {
        key: `${provider}:${kind}:${finalId}`,
        channel: provider,
        id: finalId,
        chatType: kind === "channel" ? "channel" : "group",
    };
}
