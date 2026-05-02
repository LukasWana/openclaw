"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConnectErrorDetailCodes = void 0;
exports.resolveAuthConnectErrorDetailCode = resolveAuthConnectErrorDetailCode;
exports.resolveDeviceAuthConnectErrorDetailCode = resolveDeviceAuthConnectErrorDetailCode;
exports.readConnectErrorDetailCode = readConnectErrorDetailCode;
exports.readConnectErrorRecoveryAdvice = readConnectErrorRecoveryAdvice;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
exports.ConnectErrorDetailCodes = {
    AUTH_REQUIRED: "AUTH_REQUIRED",
    AUTH_UNAUTHORIZED: "AUTH_UNAUTHORIZED",
    AUTH_TOKEN_MISSING: "AUTH_TOKEN_MISSING",
    AUTH_TOKEN_MISMATCH: "AUTH_TOKEN_MISMATCH",
    AUTH_TOKEN_NOT_CONFIGURED: "AUTH_TOKEN_NOT_CONFIGURED",
    AUTH_PASSWORD_MISSING: "AUTH_PASSWORD_MISSING", // pragma: allowlist secret
    AUTH_PASSWORD_MISMATCH: "AUTH_PASSWORD_MISMATCH", // pragma: allowlist secret
    AUTH_PASSWORD_NOT_CONFIGURED: "AUTH_PASSWORD_NOT_CONFIGURED", // pragma: allowlist secret
    AUTH_BOOTSTRAP_TOKEN_INVALID: "AUTH_BOOTSTRAP_TOKEN_INVALID",
    AUTH_DEVICE_TOKEN_MISMATCH: "AUTH_DEVICE_TOKEN_MISMATCH",
    AUTH_RATE_LIMITED: "AUTH_RATE_LIMITED",
    AUTH_TAILSCALE_IDENTITY_MISSING: "AUTH_TAILSCALE_IDENTITY_MISSING",
    AUTH_TAILSCALE_PROXY_MISSING: "AUTH_TAILSCALE_PROXY_MISSING",
    AUTH_TAILSCALE_WHOIS_FAILED: "AUTH_TAILSCALE_WHOIS_FAILED",
    AUTH_TAILSCALE_IDENTITY_MISMATCH: "AUTH_TAILSCALE_IDENTITY_MISMATCH",
    CONTROL_UI_ORIGIN_NOT_ALLOWED: "CONTROL_UI_ORIGIN_NOT_ALLOWED",
    CONTROL_UI_DEVICE_IDENTITY_REQUIRED: "CONTROL_UI_DEVICE_IDENTITY_REQUIRED",
    DEVICE_IDENTITY_REQUIRED: "DEVICE_IDENTITY_REQUIRED",
    DEVICE_AUTH_INVALID: "DEVICE_AUTH_INVALID",
    DEVICE_AUTH_DEVICE_ID_MISMATCH: "DEVICE_AUTH_DEVICE_ID_MISMATCH",
    DEVICE_AUTH_SIGNATURE_EXPIRED: "DEVICE_AUTH_SIGNATURE_EXPIRED",
    DEVICE_AUTH_NONCE_REQUIRED: "DEVICE_AUTH_NONCE_REQUIRED",
    DEVICE_AUTH_NONCE_MISMATCH: "DEVICE_AUTH_NONCE_MISMATCH",
    DEVICE_AUTH_SIGNATURE_INVALID: "DEVICE_AUTH_SIGNATURE_INVALID",
    DEVICE_AUTH_PUBLIC_KEY_INVALID: "DEVICE_AUTH_PUBLIC_KEY_INVALID",
    PAIRING_REQUIRED: "PAIRING_REQUIRED",
};
const CONNECT_RECOVERY_NEXT_STEP_VALUES = new Set([
    "retry_with_device_token",
    "update_auth_configuration",
    "update_auth_credentials",
    "wait_then_retry",
    "review_auth_configuration",
]);
function resolveAuthConnectErrorDetailCode(reason) {
    switch (reason) {
        case "token_missing":
            return exports.ConnectErrorDetailCodes.AUTH_TOKEN_MISSING;
        case "token_mismatch":
            return exports.ConnectErrorDetailCodes.AUTH_TOKEN_MISMATCH;
        case "token_missing_config":
            return exports.ConnectErrorDetailCodes.AUTH_TOKEN_NOT_CONFIGURED;
        case "password_missing":
            return exports.ConnectErrorDetailCodes.AUTH_PASSWORD_MISSING;
        case "password_mismatch":
            return exports.ConnectErrorDetailCodes.AUTH_PASSWORD_MISMATCH;
        case "password_missing_config":
            return exports.ConnectErrorDetailCodes.AUTH_PASSWORD_NOT_CONFIGURED;
        case "bootstrap_token_invalid":
            return exports.ConnectErrorDetailCodes.AUTH_BOOTSTRAP_TOKEN_INVALID;
        case "tailscale_user_missing":
            return exports.ConnectErrorDetailCodes.AUTH_TAILSCALE_IDENTITY_MISSING;
        case "tailscale_proxy_missing":
            return exports.ConnectErrorDetailCodes.AUTH_TAILSCALE_PROXY_MISSING;
        case "tailscale_whois_failed":
            return exports.ConnectErrorDetailCodes.AUTH_TAILSCALE_WHOIS_FAILED;
        case "tailscale_user_mismatch":
            return exports.ConnectErrorDetailCodes.AUTH_TAILSCALE_IDENTITY_MISMATCH;
        case "rate_limited":
            return exports.ConnectErrorDetailCodes.AUTH_RATE_LIMITED;
        case "device_token_mismatch":
            return exports.ConnectErrorDetailCodes.AUTH_DEVICE_TOKEN_MISMATCH;
        case undefined:
            return exports.ConnectErrorDetailCodes.AUTH_REQUIRED;
        default:
            return exports.ConnectErrorDetailCodes.AUTH_UNAUTHORIZED;
    }
}
function resolveDeviceAuthConnectErrorDetailCode(reason) {
    switch (reason) {
        case "device-id-mismatch":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_DEVICE_ID_MISMATCH;
        case "device-signature-stale":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_SIGNATURE_EXPIRED;
        case "device-nonce-missing":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_NONCE_REQUIRED;
        case "device-nonce-mismatch":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_NONCE_MISMATCH;
        case "device-signature":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_SIGNATURE_INVALID;
        case "device-public-key":
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_PUBLIC_KEY_INVALID;
        default:
            return exports.ConnectErrorDetailCodes.DEVICE_AUTH_INVALID;
    }
}
function readConnectErrorDetailCode(details) {
    if (!details || typeof details !== "object" || Array.isArray(details)) {
        return null;
    }
    const code = details.code;
    return typeof code === "string" && code.trim().length > 0 ? code : null;
}
function readConnectErrorRecoveryAdvice(details) {
    if (!details || typeof details !== "object" || Array.isArray(details)) {
        return {};
    }
    const raw = details;
    const canRetryWithDeviceToken = typeof raw.canRetryWithDeviceToken === "boolean" ? raw.canRetryWithDeviceToken : undefined;
    const normalizedNextStep = (0, string_coerce_js_1.normalizeOptionalString)(raw.recommendedNextStep) ?? "";
    const recommendedNextStep = CONNECT_RECOVERY_NEXT_STEP_VALUES.has(normalizedNextStep)
        ? normalizedNextStep
        : undefined;
    return {
        canRetryWithDeviceToken,
        recommendedNextStep,
    };
}
