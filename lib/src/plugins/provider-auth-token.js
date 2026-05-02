"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TOKEN_PROFILE_NAME = exports.ANTHROPIC_SETUP_TOKEN_MIN_LENGTH = exports.ANTHROPIC_SETUP_TOKEN_PREFIX = void 0;
exports.normalizeTokenProfileName = normalizeTokenProfileName;
exports.buildTokenProfileId = buildTokenProfileId;
exports.validateAnthropicSetupToken = validateAnthropicSetupToken;
const provider_id_js_1 = require("../agents/provider-id.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.ANTHROPIC_SETUP_TOKEN_PREFIX = "sk-ant-oat01-";
exports.ANTHROPIC_SETUP_TOKEN_MIN_LENGTH = 80;
exports.DEFAULT_TOKEN_PROFILE_NAME = "default";
function normalizeTokenProfileName(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return exports.DEFAULT_TOKEN_PROFILE_NAME;
    }
    const slug = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed)
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
    return slug || exports.DEFAULT_TOKEN_PROFILE_NAME;
}
function buildTokenProfileId(params) {
    const provider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const name = normalizeTokenProfileName(params.name);
    return `${provider}:${name}`;
}
function validateAnthropicSetupToken(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "Required";
    }
    if (!trimmed.startsWith(exports.ANTHROPIC_SETUP_TOKEN_PREFIX)) {
        return `Expected token starting with ${exports.ANTHROPIC_SETUP_TOKEN_PREFIX}`;
    }
    if (trimmed.length < exports.ANTHROPIC_SETUP_TOKEN_MIN_LENGTH) {
        return "Token looks too short; paste the full setup-token";
    }
    return undefined;
}
