"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractOAuthRefreshFailureProvider = extractOAuthRefreshFailureProvider;
exports.sanitizeOAuthRefreshFailureProvider = sanitizeOAuthRefreshFailureProvider;
exports.classifyOAuthRefreshFailureReason = classifyOAuthRefreshFailureReason;
exports.classifyOAuthRefreshFailure = classifyOAuthRefreshFailure;
exports.buildOAuthRefreshFailureLoginCommand = buildOAuthRefreshFailureLoginCommand;
const command_format_js_1 = require("../../cli/command-format.js");
const ansi_js_1 = require("../../terminal/ansi.js");
const provider_id_js_1 = require("../provider-id.js");
const OAUTH_REFRESH_FAILURE_PROVIDER_RE = /OAuth token refresh failed for ([^:]+):/i;
const SAFE_PROVIDER_ID_RE = /^[a-z0-9][a-z0-9._-]*$/;
function extractOAuthRefreshFailureProvider(message) {
    const provider = message.match(OAUTH_REFRESH_FAILURE_PROVIDER_RE)?.[1]?.trim();
    return provider && provider.length > 0 ? provider : null;
}
function sanitizeOAuthRefreshFailureProvider(provider) {
    const sanitized = provider ? (0, ansi_js_1.sanitizeForLog)(provider).replaceAll("`", "").trim() : "";
    const normalized = (0, provider_id_js_1.normalizeProviderId)(sanitized);
    return normalized && SAFE_PROVIDER_ID_RE.test(normalized) ? normalized : null;
}
function classifyOAuthRefreshFailureReason(message) {
    const lower = message.toLowerCase();
    if (lower.includes("refresh_token_reused")) {
        return "refresh_token_reused";
    }
    if (lower.includes("invalid_grant")) {
        return "invalid_grant";
    }
    if (lower.includes("signing in again") || lower.includes("sign in again")) {
        return "sign_in_again";
    }
    if (lower.includes("invalid refresh token")) {
        return "invalid_refresh_token";
    }
    if (lower.includes("expired or revoked") || lower.includes("revoked")) {
        return "revoked";
    }
    return null;
}
function classifyOAuthRefreshFailure(message) {
    if (!/oauth token refresh failed/i.test(message)) {
        return null;
    }
    return {
        provider: sanitizeOAuthRefreshFailureProvider(extractOAuthRefreshFailureProvider(message)),
        reason: classifyOAuthRefreshFailureReason(message),
    };
}
function buildOAuthRefreshFailureLoginCommand(provider) {
    const safeProvider = sanitizeOAuthRefreshFailureProvider(provider);
    return safeProvider
        ? (0, command_format_js_1.formatCliCommand)(`openclaw models auth login --provider ${safeProvider}`)
        : (0, command_format_js_1.formatCliCommand)("openclaw models auth login");
}
