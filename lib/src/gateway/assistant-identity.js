"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ASSISTANT_IDENTITY = void 0;
exports.resolveAssistantIdentity = resolveAssistantIdentity;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const identity_js_1 = require("../agents/identity.js");
const agents_config_js_1 = require("../commands/agents.config.js");
const session_key_js_1 = require("../routing/session-key.js");
const assistant_identity_values_js_1 = require("../shared/assistant-identity-values.js");
const avatar_policy_js_1 = require("../shared/avatar-policy.js");
const MAX_ASSISTANT_NAME = 50;
const MAX_ASSISTANT_AVATAR = 200;
const MAX_ASSISTANT_EMOJI = 16;
exports.DEFAULT_ASSISTANT_IDENTITY = {
    agentId: "main",
    name: "Assistant",
    avatar: "A",
};
function isAvatarUrl(value) {
    return (0, avatar_policy_js_1.isAvatarHttpUrl)(value) || (0, avatar_policy_js_1.isAvatarImageDataUrl)(value);
}
function normalizeAvatarValue(value) {
    if (!value) {
        return undefined;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return undefined;
    }
    if (isAvatarUrl(trimmed)) {
        return trimmed;
    }
    if ((0, avatar_policy_js_1.looksLikeAvatarPath)(trimmed)) {
        return trimmed;
    }
    if (!/\s/.test(trimmed) && trimmed.length <= 4) {
        return trimmed;
    }
    return undefined;
}
function normalizeEmojiValue(value) {
    if (!value) {
        return undefined;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.length > MAX_ASSISTANT_EMOJI) {
        return undefined;
    }
    let hasNonAscii = false;
    for (let i = 0; i < trimmed.length; i += 1) {
        if (trimmed.charCodeAt(i) > 127) {
            hasNonAscii = true;
            break;
        }
    }
    if (!hasNonAscii) {
        return undefined;
    }
    if (isAvatarUrl(trimmed) || (0, avatar_policy_js_1.looksLikeAvatarPath)(trimmed)) {
        return undefined;
    }
    return trimmed;
}
function resolveAssistantIdentity(params) {
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg));
    const workspaceDir = params.workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, agentId);
    const configAssistant = params.cfg.ui?.assistant;
    const agentIdentity = (0, identity_js_1.resolveAgentIdentity)(params.cfg, agentId);
    const fileIdentity = workspaceDir ? (0, agents_config_js_1.loadAgentIdentity)(workspaceDir) : null;
    const name = (0, assistant_identity_values_js_1.coerceIdentityValue)(configAssistant?.name, MAX_ASSISTANT_NAME) ??
        (0, assistant_identity_values_js_1.coerceIdentityValue)(agentIdentity?.name, MAX_ASSISTANT_NAME) ??
        (0, assistant_identity_values_js_1.coerceIdentityValue)(fileIdentity?.name, MAX_ASSISTANT_NAME) ??
        exports.DEFAULT_ASSISTANT_IDENTITY.name;
    const avatarCandidates = [
        (0, assistant_identity_values_js_1.coerceIdentityValue)(configAssistant?.avatar, MAX_ASSISTANT_AVATAR),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(agentIdentity?.avatar, MAX_ASSISTANT_AVATAR),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(agentIdentity?.emoji, MAX_ASSISTANT_AVATAR),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(fileIdentity?.avatar, MAX_ASSISTANT_AVATAR),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(fileIdentity?.emoji, MAX_ASSISTANT_AVATAR),
    ];
    const avatar = avatarCandidates.map((candidate) => normalizeAvatarValue(candidate)).find(Boolean) ??
        exports.DEFAULT_ASSISTANT_IDENTITY.avatar;
    const emojiCandidates = [
        (0, assistant_identity_values_js_1.coerceIdentityValue)(agentIdentity?.emoji, MAX_ASSISTANT_EMOJI),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(fileIdentity?.emoji, MAX_ASSISTANT_EMOJI),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(agentIdentity?.avatar, MAX_ASSISTANT_EMOJI),
        (0, assistant_identity_values_js_1.coerceIdentityValue)(fileIdentity?.avatar, MAX_ASSISTANT_EMOJI),
    ];
    const emoji = emojiCandidates.map((candidate) => normalizeEmojiValue(candidate)).find(Boolean);
    return { agentId, name, avatar, emoji };
}
