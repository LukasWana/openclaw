"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BROWSER_ORIGIN_RATE_LIMIT_KEY_PREFIX = exports.BROWSER_ORIGIN_LOOPBACK_RATE_LIMIT_IP = void 0;
exports.resolveHandshakeBrowserSecurityContext = resolveHandshakeBrowserSecurityContext;
exports.shouldAllowSilentLocalPairing = shouldAllowSilentLocalPairing;
exports.resolvePairingLocality = resolvePairingLocality;
exports.shouldSkipLocalBackendSelfPairing = shouldSkipLocalBackendSelfPairing;
exports.resolveDeviceSignaturePayloadVersion = resolveDeviceSignaturePayloadVersion;
exports.resolveAuthProvidedKind = resolveAuthProvidedKind;
exports.resolveUnauthorizedHandshakeContext = resolveUnauthorizedHandshakeContext;
const device_identity_js_1 = require("../../../infra/device-identity.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const device_auth_js_1 = require("../../device-auth.js");
const net_js_1 = require("../../net.js");
const client_info_js_1 = require("../../protocol/client-info.js");
exports.BROWSER_ORIGIN_LOOPBACK_RATE_LIMIT_IP = "198.18.0.1";
exports.BROWSER_ORIGIN_RATE_LIMIT_KEY_PREFIX = "browser-origin:";
function resolveBrowserOriginRateLimitKey(requestOrigin) {
    const trimmedOrigin = requestOrigin?.trim();
    if (!trimmedOrigin) {
        return exports.BROWSER_ORIGIN_LOOPBACK_RATE_LIMIT_IP;
    }
    try {
        return `${exports.BROWSER_ORIGIN_RATE_LIMIT_KEY_PREFIX}${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(new URL(trimmedOrigin).origin)}`;
    }
    catch {
        return exports.BROWSER_ORIGIN_LOOPBACK_RATE_LIMIT_IP;
    }
}
function resolveHandshakeBrowserSecurityContext(params) {
    const hasBrowserOriginHeader = Boolean(params.requestOrigin && params.requestOrigin.trim() !== "");
    return {
        hasBrowserOriginHeader,
        enforceOriginCheckForAnyClient: hasBrowserOriginHeader,
        rateLimitClientIp: hasBrowserOriginHeader && (0, net_js_1.isLoopbackAddress)(params.clientIp)
            ? resolveBrowserOriginRateLimitKey(params.requestOrigin)
            : params.clientIp,
        authRateLimiter: hasBrowserOriginHeader && params.browserRateLimiter
            ? params.browserRateLimiter
            : params.rateLimiter,
    };
}
function shouldAllowSilentLocalPairing(params) {
    return (params.locality !== "remote" &&
        (!params.hasBrowserOriginHeader || params.isControlUi || params.isWebchat) &&
        (params.reason === "not-paired" ||
            params.reason === "scope-upgrade" ||
            params.reason === "role-upgrade"));
}
function isCliContainerLocalEquivalent(params) {
    const isCliClient = params.connectParams.client.id === client_info_js_1.GATEWAY_CLIENT_IDS.CLI &&
        params.connectParams.client.mode === client_info_js_1.GATEWAY_CLIENT_MODES.CLI;
    const usesSharedSecretAuth = params.authMethod === "token" || params.authMethod === "password";
    return (isCliClient &&
        params.sharedAuthOk &&
        usesSharedSecretAuth &&
        !params.hasProxyHeaders &&
        !params.hasBrowserOriginHeader &&
        (0, net_js_1.isLoopbackAddress)(params.remoteAddress) &&
        (0, net_js_1.isPrivateOrLoopbackHost)((0, net_js_1.resolveHostName)(params.requestHost)));
}
function resolveOriginHost(origin) {
    const trimmed = origin?.trim();
    if (!trimmed) {
        return "";
    }
    try {
        return new URL(trimmed).hostname;
    }
    catch {
        return "";
    }
}
function isControlUiBrowserContainerLocalEquivalent(params) {
    const isControlUiBrowser = params.connectParams.client.id === client_info_js_1.GATEWAY_CLIENT_IDS.CONTROL_UI &&
        params.connectParams.client.mode === client_info_js_1.GATEWAY_CLIENT_MODES.WEBCHAT;
    const usesSharedSecretAuth = params.authMethod === "token" || params.authMethod === "password";
    return (isControlUiBrowser &&
        params.sharedAuthOk &&
        usesSharedSecretAuth &&
        !params.hasProxyHeaders &&
        params.hasBrowserOriginHeader &&
        (0, net_js_1.isPrivateOrLoopbackAddress)(params.remoteAddress) &&
        (0, net_js_1.isLoopbackHost)((0, net_js_1.resolveHostName)(params.requestHost)) &&
        (0, net_js_1.isLoopbackHost)(resolveOriginHost(params.requestOrigin)));
}
function resolvePairingLocality(params) {
    if (params.isLocalClient) {
        return "direct_local";
    }
    if (isControlUiBrowserContainerLocalEquivalent({
        connectParams: params.connectParams,
        requestHost: params.requestHost,
        requestOrigin: params.requestOrigin,
        remoteAddress: params.remoteAddress,
        hasProxyHeaders: params.hasProxyHeaders,
        hasBrowserOriginHeader: params.hasBrowserOriginHeader,
        sharedAuthOk: params.sharedAuthOk,
        authMethod: params.authMethod,
    })) {
        return "browser_container_local";
    }
    if (isCliContainerLocalEquivalent({
        connectParams: params.connectParams,
        requestHost: params.requestHost,
        remoteAddress: params.remoteAddress,
        hasProxyHeaders: params.hasProxyHeaders,
        hasBrowserOriginHeader: params.hasBrowserOriginHeader,
        sharedAuthOk: params.sharedAuthOk,
        authMethod: params.authMethod,
    })) {
        return "cli_container_local";
    }
    return "remote";
}
function shouldSkipLocalBackendSelfPairing(params) {
    const isBackendClient = params.connectParams.client.id === client_info_js_1.GATEWAY_CLIENT_IDS.GATEWAY_CLIENT &&
        params.connectParams.client.mode === client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND;
    if (!isBackendClient) {
        return false;
    }
    const usesSharedSecretAuth = params.authMethod === "token" || params.authMethod === "password";
    const usesDeviceTokenAuth = params.authMethod === "device-token";
    return (params.locality === "direct_local" &&
        !params.hasBrowserOriginHeader &&
        ((params.sharedAuthOk && usesSharedSecretAuth) || usesDeviceTokenAuth));
}
function resolveSignatureToken(connectParams) {
    return (connectParams.auth?.token ??
        connectParams.auth?.deviceToken ??
        connectParams.auth?.bootstrapToken ??
        null);
}
function buildUnauthorizedHandshakeContext(params) {
    return {
        authProvided: params.authProvided,
        canRetryWithDeviceToken: params.canRetryWithDeviceToken,
        recommendedNextStep: params.recommendedNextStep,
    };
}
function resolveDeviceSignaturePayloadVersion(params) {
    const signatureToken = resolveSignatureToken(params.connectParams);
    const basePayload = {
        deviceId: params.device.id,
        clientId: params.connectParams.client.id,
        clientMode: params.connectParams.client.mode,
        role: params.role,
        scopes: params.scopes,
        signedAtMs: params.signedAtMs,
        token: signatureToken,
        nonce: params.nonce,
    };
    const payloadV3 = (0, device_auth_js_1.buildDeviceAuthPayloadV3)({
        ...basePayload,
        platform: params.connectParams.client.platform,
        deviceFamily: params.connectParams.client.deviceFamily,
    });
    if ((0, device_identity_js_1.verifyDeviceSignature)(params.device.publicKey, payloadV3, params.device.signature)) {
        return "v3";
    }
    const payloadV2 = (0, device_auth_js_1.buildDeviceAuthPayload)(basePayload);
    if ((0, device_identity_js_1.verifyDeviceSignature)(params.device.publicKey, payloadV2, params.device.signature)) {
        return "v2";
    }
    return null;
}
function resolveAuthProvidedKind(connectAuth) {
    return connectAuth?.password
        ? "password"
        : connectAuth?.token
            ? "token"
            : connectAuth?.bootstrapToken
                ? "bootstrap-token"
                : connectAuth?.deviceToken
                    ? "device-token"
                    : "none";
}
function resolveUnauthorizedHandshakeContext(params) {
    const authProvided = resolveAuthProvidedKind(params.connectAuth);
    const canRetryWithDeviceToken = params.failedAuth.reason === "token_mismatch" &&
        params.hasDeviceIdentity &&
        authProvided === "token" &&
        !params.connectAuth?.deviceToken;
    if (canRetryWithDeviceToken) {
        return buildUnauthorizedHandshakeContext({
            authProvided,
            canRetryWithDeviceToken,
            recommendedNextStep: "retry_with_device_token",
        });
    }
    switch (params.failedAuth.reason) {
        case "token_missing":
        case "token_missing_config":
        case "password_missing":
        case "password_missing_config":
            return buildUnauthorizedHandshakeContext({
                authProvided,
                canRetryWithDeviceToken,
                recommendedNextStep: "update_auth_configuration",
            });
        case "token_mismatch":
        case "password_mismatch":
        case "device_token_mismatch":
            return buildUnauthorizedHandshakeContext({
                authProvided,
                canRetryWithDeviceToken,
                recommendedNextStep: "update_auth_credentials",
            });
        case "rate_limited":
            return buildUnauthorizedHandshakeContext({
                authProvided,
                canRetryWithDeviceToken,
                recommendedNextStep: "wait_then_retry",
            });
        default:
            return buildUnauthorizedHandshakeContext({
                authProvided,
                canRetryWithDeviceToken,
                recommendedNextStep: "review_auth_configuration",
            });
    }
}
