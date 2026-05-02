"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeOutboundIdentity = normalizeOutboundIdentity;
exports.resolveAgentOutboundIdentity = resolveAgentOutboundIdentity;
const identity_avatar_js_1 = require("../../agents/identity-avatar.js");
const identity_js_1 = require("../../agents/identity.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function normalizeOutboundIdentity(identity) {
    if (!identity) {
        return undefined;
    }
    const name = (0, string_coerce_js_1.normalizeOptionalString)(identity.name);
    const avatarUrl = (0, string_coerce_js_1.normalizeOptionalString)(identity.avatarUrl);
    const emoji = (0, string_coerce_js_1.normalizeOptionalString)(identity.emoji);
    const theme = (0, string_coerce_js_1.normalizeOptionalString)(identity.theme);
    if (!name && !avatarUrl && !emoji && !theme) {
        return undefined;
    }
    return { name, avatarUrl, emoji, theme };
}
function resolveAgentOutboundIdentity(cfg, agentId) {
    const agentIdentity = (0, identity_js_1.resolveAgentIdentity)(cfg, agentId);
    const avatar = (0, identity_avatar_js_1.resolveAgentAvatar)(cfg, agentId);
    return normalizeOutboundIdentity({
        name: agentIdentity?.name,
        emoji: agentIdentity?.emoji,
        avatarUrl: avatar.kind === "remote" ? avatar.url : undefined,
        theme: agentIdentity?.theme,
    });
}
