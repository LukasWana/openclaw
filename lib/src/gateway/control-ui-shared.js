"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONTROL_UI_AVATAR_PREFIX = void 0;
exports.normalizeControlUiBasePath = normalizeControlUiBasePath;
exports.buildControlUiAvatarUrl = buildControlUiAvatarUrl;
exports.resolveAssistantAvatarUrl = resolveAssistantAvatarUrl;
const avatar_policy_js_1 = require("../shared/avatar-policy.js");
const CONTROL_UI_AVATAR_PREFIX = "/avatar";
exports.CONTROL_UI_AVATAR_PREFIX = CONTROL_UI_AVATAR_PREFIX;
function normalizeControlUiBasePath(basePath) {
    if (!basePath) {
        return "";
    }
    let normalized = basePath.trim();
    if (!normalized) {
        return "";
    }
    if (!normalized.startsWith("/")) {
        normalized = `/${normalized}`;
    }
    if (normalized === "/") {
        return "";
    }
    if (normalized.endsWith("/")) {
        normalized = normalized.slice(0, -1);
    }
    return normalized;
}
function buildControlUiAvatarUrl(basePath, agentId) {
    return basePath
        ? `${basePath}${CONTROL_UI_AVATAR_PREFIX}/${agentId}`
        : `${CONTROL_UI_AVATAR_PREFIX}/${agentId}`;
}
function resolveAssistantAvatarUrl(params) {
    const avatar = params.avatar?.trim();
    if (!avatar) {
        return undefined;
    }
    if ((0, avatar_policy_js_1.isAvatarHttpUrl)(avatar) || (0, avatar_policy_js_1.isAvatarImageDataUrl)(avatar)) {
        return avatar;
    }
    const basePath = normalizeControlUiBasePath(params.basePath);
    const baseAvatarPrefix = basePath
        ? `${basePath}${CONTROL_UI_AVATAR_PREFIX}/`
        : `${CONTROL_UI_AVATAR_PREFIX}/`;
    if (basePath && avatar.startsWith(`${CONTROL_UI_AVATAR_PREFIX}/`)) {
        return `${basePath}${avatar}`;
    }
    if (avatar.startsWith(baseAvatarPrefix)) {
        return avatar;
    }
    if (!params.agentId) {
        return avatar;
    }
    if ((0, avatar_policy_js_1.looksLikeAvatarPath)(avatar)) {
        return buildControlUiAvatarUrl(basePath, params.agentId);
    }
    return avatar;
}
