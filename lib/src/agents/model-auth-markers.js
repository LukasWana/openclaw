"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SECRETREF_ENV_HEADER_MARKER_PREFIX = exports.NON_ENV_SECRETREF_MARKER = exports.GCP_VERTEX_CREDENTIALS_MARKER = exports.CUSTOM_LOCAL_AUTH_MARKER = exports.OLLAMA_LOCAL_AUTH_MARKER = exports.OAUTH_API_KEY_MARKER_PREFIX = exports.MINIMAX_OAUTH_MARKER = void 0;
exports.isAwsSdkAuthMarker = isAwsSdkAuthMarker;
exports.isKnownEnvApiKeyMarker = isKnownEnvApiKeyMarker;
exports.resolveOAuthApiKeyMarker = resolveOAuthApiKeyMarker;
exports.isOAuthApiKeyMarker = isOAuthApiKeyMarker;
exports.resolveNonEnvSecretRefApiKeyMarker = resolveNonEnvSecretRefApiKeyMarker;
exports.resolveNonEnvSecretRefHeaderValueMarker = resolveNonEnvSecretRefHeaderValueMarker;
exports.resolveEnvSecretRefHeaderValueMarker = resolveEnvSecretRefHeaderValueMarker;
exports.isSecretRefHeaderValueMarker = isSecretRefHeaderValueMarker;
exports.isNonSecretApiKeyMarker = isNonSecretApiKeyMarker;
const model_auth_env_vars_js_1 = require("./model-auth-env-vars.js");
exports.MINIMAX_OAUTH_MARKER = "minimax-oauth";
exports.OAUTH_API_KEY_MARKER_PREFIX = "oauth:";
exports.OLLAMA_LOCAL_AUTH_MARKER = "ollama-local";
exports.CUSTOM_LOCAL_AUTH_MARKER = "custom-local";
exports.GCP_VERTEX_CREDENTIALS_MARKER = "gcp-vertex-credentials";
exports.NON_ENV_SECRETREF_MARKER = "secretref-managed"; // pragma: allowlist secret
exports.SECRETREF_ENV_HEADER_MARKER_PREFIX = "secretref-env:"; // pragma: allowlist secret
const AWS_SDK_ENV_MARKERS = new Set([
    "AWS_BEARER_TOKEN_BEDROCK",
    "AWS_ACCESS_KEY_ID",
    "AWS_PROFILE",
]);
// Legacy marker names kept for backward compatibility with existing models.json files.
const LEGACY_ENV_API_KEY_MARKERS = [
    "GOOGLE_API_KEY",
    "DEEPSEEK_API_KEY",
    "PERPLEXITY_API_KEY",
    "FIREWORKS_API_KEY",
    "NOVITA_API_KEY",
    "AZURE_OPENAI_API_KEY",
    "AZURE_API_KEY",
    "MINIMAX_CODE_PLAN_KEY",
];
function listKnownEnvApiKeyMarkers() {
    return new Set([
        ...(0, model_auth_env_vars_js_1.listKnownProviderEnvApiKeyNames)(),
        ...LEGACY_ENV_API_KEY_MARKERS,
        ...AWS_SDK_ENV_MARKERS,
    ]);
}
function isAwsSdkAuthMarker(value) {
    return AWS_SDK_ENV_MARKERS.has(value.trim());
}
function isKnownEnvApiKeyMarker(value) {
    const trimmed = value.trim();
    return listKnownEnvApiKeyMarkers().has(trimmed) && !isAwsSdkAuthMarker(trimmed);
}
function resolveOAuthApiKeyMarker(providerId) {
    return `${exports.OAUTH_API_KEY_MARKER_PREFIX}${providerId.trim()}`;
}
function isOAuthApiKeyMarker(value) {
    return value.trim().startsWith(exports.OAUTH_API_KEY_MARKER_PREFIX);
}
function resolveNonEnvSecretRefApiKeyMarker(_source) {
    return exports.NON_ENV_SECRETREF_MARKER;
}
function resolveNonEnvSecretRefHeaderValueMarker(_source) {
    return exports.NON_ENV_SECRETREF_MARKER;
}
function resolveEnvSecretRefHeaderValueMarker(envVarName) {
    return `${exports.SECRETREF_ENV_HEADER_MARKER_PREFIX}${envVarName.trim()}`;
}
function isSecretRefHeaderValueMarker(value) {
    const trimmed = value.trim();
    return (trimmed === exports.NON_ENV_SECRETREF_MARKER || trimmed.startsWith(exports.SECRETREF_ENV_HEADER_MARKER_PREFIX));
}
function isNonSecretApiKeyMarker(value, opts) {
    const trimmed = value.trim();
    if (!trimmed) {
        return false;
    }
    const isKnownMarker = trimmed === exports.MINIMAX_OAUTH_MARKER ||
        isOAuthApiKeyMarker(trimmed) ||
        trimmed === exports.OLLAMA_LOCAL_AUTH_MARKER ||
        trimmed === exports.CUSTOM_LOCAL_AUTH_MARKER ||
        trimmed === exports.GCP_VERTEX_CREDENTIALS_MARKER ||
        trimmed === exports.NON_ENV_SECRETREF_MARKER ||
        isAwsSdkAuthMarker(trimmed);
    if (isKnownMarker) {
        return true;
    }
    if (opts?.includeEnvVarName === false) {
        return false;
    }
    // Do not treat arbitrary ALL_CAPS values as markers; only recognize the
    // known env-var markers we intentionally persist for compatibility.
    return listKnownEnvApiKeyMarkers().has(trimmed);
}
