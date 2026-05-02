"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachGatewayWsMessageHandler = attachGatewayWsMessageHandler;
const node_os_1 = __importDefault(require("node:os"));
const config_js_1 = require("../../../config/config.js");
const device_bootstrap_js_1 = require("../../../infra/device-bootstrap.js");
const device_identity_js_1 = require("../../../infra/device-identity.js");
const device_pairing_js_1 = require("../../../infra/device-pairing.js");
const node_pairing_js_1 = require("../../../infra/node-pairing.js");
const skills_remote_js_1 = require("../../../infra/skills-remote.js");
const system_presence_js_1 = require("../../../infra/system-presence.js");
const voicewake_js_1 = require("../../../infra/voicewake.js");
const ws_js_1 = require("../../../infra/ws.js");
const device_bootstrap_profile_js_1 = require("../../../shared/device-bootstrap-profile.js");
const operator_scope_compat_js_1 = require("../../../shared/operator-scope-compat.js");
const message_channel_js_1 = require("../../../utils/message-channel.js");
const version_js_1 = require("../../../version.js");
const auth_js_1 = require("../../auth.js");
const canvas_capability_js_1 = require("../../canvas-capability.js");
const device_auth_js_1 = require("../../device-auth.js");
const method_scopes_js_1 = require("../../method-scopes.js");
const net_js_1 = require("../../net.js");
const node_connect_reconcile_js_1 = require("../../node-connect-reconcile.js");
const origin_check_js_1 = require("../../origin-check.js");
const connect_error_details_js_1 = require("../../protocol/connect-error-details.js");
const index_js_1 = require("../../protocol/index.js");
const role_policy_js_1 = require("../../role-policy.js");
const server_constants_js_1 = require("../../server-constants.js");
const server_methods_js_1 = require("../../server-methods.js");
const server_utils_js_1 = require("../../server-utils.js");
const ws_log_js_1 = require("../../ws-log.js");
const close_reason_js_1 = require("../close-reason.js");
const health_state_js_1 = require("../health-state.js");
const ws_shared_generation_js_1 = require("../ws-shared-generation.js");
const auth_context_js_1 = require("./auth-context.js");
const auth_messages_js_1 = require("./auth-messages.js");
const connect_policy_js_1 = require("./connect-policy.js");
const handshake_auth_helpers_js_1 = require("./handshake-auth-helpers.js");
const unauthorized_flood_guard_js_1 = require("./unauthorized-flood-guard.js");
const DEVICE_SIGNATURE_SKEW_MS = 2 * 60 * 1000;
function resolvePinnedClientMetadata(params) {
    const claimedPlatform = (0, device_auth_js_1.normalizeDeviceMetadataForAuth)(params.claimedPlatform);
    const claimedDeviceFamily = (0, device_auth_js_1.normalizeDeviceMetadataForAuth)(params.claimedDeviceFamily);
    const pairedPlatform = (0, device_auth_js_1.normalizeDeviceMetadataForAuth)(params.pairedPlatform);
    const pairedDeviceFamily = (0, device_auth_js_1.normalizeDeviceMetadataForAuth)(params.pairedDeviceFamily);
    const hasPinnedPlatform = pairedPlatform !== "";
    const hasPinnedDeviceFamily = pairedDeviceFamily !== "";
    const platformMismatch = hasPinnedPlatform && claimedPlatform !== pairedPlatform;
    const deviceFamilyMismatch = hasPinnedDeviceFamily && claimedDeviceFamily !== pairedDeviceFamily;
    return {
        platformMismatch,
        deviceFamilyMismatch,
        pinnedPlatform: hasPinnedPlatform ? params.pairedPlatform : undefined,
        pinnedDeviceFamily: hasPinnedDeviceFamily ? params.pairedDeviceFamily : undefined,
    };
}
function attachGatewayWsMessageHandler(params) {
    const { socket, upgradeReq, connId, remoteAddr, remotePort, localAddr, localPort, endpoint, forwardedFor, realIp, requestHost, requestOrigin, requestUserAgent, canvasHostUrl, connectNonce, getResolvedAuth, getRequiredSharedGatewaySessionGeneration, rateLimiter, browserRateLimiter, gatewayMethods, events, extraHandlers, buildRequestContext, send, close, isClosed, clearHandshakeTimer, getClient, setClient, setHandshakeState, setCloseCause, setLastFrameMeta, originCheckMetrics, logGateway, logHealth, logWsControl, } = params;
    const sendFrame = async (obj) => await new Promise((resolve, reject) => {
        socket.send(JSON.stringify(obj), (err) => {
            if (err) {
                reject(err);
                return;
            }
            resolve();
        });
    });
    const configSnapshot = (0, config_js_1.loadConfig)();
    const trustedProxies = configSnapshot.gateway?.trustedProxies ?? [];
    const allowRealIpFallback = configSnapshot.gateway?.allowRealIpFallback === true;
    const clientIp = (0, net_js_1.resolveClientIp)({
        remoteAddr,
        forwardedFor,
        realIp,
        trustedProxies,
        allowRealIpFallback,
    });
    const peerLabel = endpoint ?? remoteAddr ?? "n/a";
    // If proxy headers are present but the remote address isn't trusted, don't treat
    // the connection as local. This prevents auth bypass when running behind a reverse
    // proxy without proper configuration - the proxy's loopback connection would otherwise
    // cause all external requests to be treated as trusted local clients.
    const hasProxyHeaders = Boolean(forwardedFor || realIp);
    const remoteIsTrustedProxy = (0, net_js_1.isTrustedProxyAddress)(remoteAddr, trustedProxies);
    const hasUntrustedProxyHeaders = hasProxyHeaders && !remoteIsTrustedProxy;
    const hostIsLocalish = (0, net_js_1.isLocalishHost)(requestHost);
    const isLocalClient = (0, auth_js_1.isLocalDirectRequest)(upgradeReq, trustedProxies, allowRealIpFallback);
    const reportedClientIp = isLocalClient || hasUntrustedProxyHeaders
        ? undefined
        : clientIp && !(0, net_js_1.isLoopbackAddress)(clientIp)
            ? clientIp
            : undefined;
    if (hasUntrustedProxyHeaders) {
        logWsControl.warn("Proxy headers detected from untrusted address. " +
            "Connection will not be treated as local. " +
            "Configure gateway.trustedProxies to restore local client detection behind your proxy.");
    }
    if (!hostIsLocalish && (0, net_js_1.isLoopbackAddress)(remoteAddr) && !hasProxyHeaders) {
        logWsControl.warn("Loopback connection with non-local Host header. " +
            "Treating it as remote. If you're behind a reverse proxy, " +
            "set gateway.trustedProxies and forward X-Forwarded-For/X-Real-IP.");
    }
    const isWebchatConnect = (p) => (0, message_channel_js_1.isWebchatClient)(p?.client);
    const unauthorizedFloodGuard = new unauthorized_flood_guard_js_1.UnauthorizedFloodGuard();
    const browserSecurity = (0, handshake_auth_helpers_js_1.resolveHandshakeBrowserSecurityContext)({
        requestOrigin,
        clientIp,
        rateLimiter,
        browserRateLimiter,
    });
    const { hasBrowserOriginHeader, enforceOriginCheckForAnyClient, rateLimitClientIp: browserRateLimitClientIp, authRateLimiter, } = browserSecurity;
    socket.on("message", async (data) => {
        if (isClosed()) {
            return;
        }
        const preauthPayloadBytes = !getClient() ? getRawDataByteLength(data) : undefined;
        if (preauthPayloadBytes !== undefined && preauthPayloadBytes > server_constants_js_1.MAX_PREAUTH_PAYLOAD_BYTES) {
            setHandshakeState("failed");
            setCloseCause("preauth-payload-too-large", {
                payloadBytes: preauthPayloadBytes,
                limitBytes: server_constants_js_1.MAX_PREAUTH_PAYLOAD_BYTES,
            });
            close(1009, "preauth payload too large");
            return;
        }
        const text = (0, ws_js_1.rawDataToString)(data);
        try {
            const parsed = JSON.parse(text);
            const frameType = parsed && typeof parsed === "object" && "type" in parsed
                ? typeof parsed.type === "string"
                    ? String(parsed.type)
                    : undefined
                : undefined;
            const frameMethod = parsed && typeof parsed === "object" && "method" in parsed
                ? typeof parsed.method === "string"
                    ? String(parsed.method)
                    : undefined
                : undefined;
            const frameId = parsed && typeof parsed === "object" && "id" in parsed
                ? typeof parsed.id === "string"
                    ? String(parsed.id)
                    : undefined
                : undefined;
            if (frameType || frameMethod || frameId) {
                setLastFrameMeta({ type: frameType, method: frameMethod, id: frameId });
            }
            const client = getClient();
            if (!client) {
                // Handshake must be a normal request:
                // { type:"req", method:"connect", params: ConnectParams }.
                const isRequestFrame = (0, index_js_1.validateRequestFrame)(parsed);
                if (!isRequestFrame ||
                    parsed.method !== "connect" ||
                    !(0, index_js_1.validateConnectParams)(parsed.params)) {
                    const handshakeError = isRequestFrame
                        ? parsed.method === "connect"
                            ? `invalid connect params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateConnectParams.errors)}`
                            : "invalid handshake: first request must be connect"
                        : "invalid request frame";
                    setHandshakeState("failed");
                    setCloseCause("invalid-handshake", {
                        frameType,
                        frameMethod,
                        frameId,
                        handshakeError,
                    });
                    if (isRequestFrame) {
                        const req = parsed;
                        send({
                            type: "res",
                            id: req.id,
                            ok: false,
                            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, handshakeError),
                        });
                    }
                    else {
                        logWsControl.warn(`invalid handshake conn=${connId} peer=${(0, ws_log_js_1.formatForLog)(peerLabel)} remote=${remoteAddr ?? "?"} fwd=${(0, ws_log_js_1.formatForLog)(forwardedFor ?? "n/a")} origin=${(0, ws_log_js_1.formatForLog)(requestOrigin ?? "n/a")} host=${(0, ws_log_js_1.formatForLog)(requestHost ?? "n/a")} ua=${(0, ws_log_js_1.formatForLog)(requestUserAgent ?? "n/a")}`);
                    }
                    const closeReason = (0, close_reason_js_1.truncateCloseReason)(handshakeError || "invalid handshake");
                    if (isRequestFrame) {
                        queueMicrotask(() => close(1008, closeReason));
                    }
                    else {
                        close(1008, closeReason);
                    }
                    return;
                }
                const frame = parsed;
                const connectParams = frame.params;
                const resolvedAuth = getResolvedAuth();
                const clientLabel = connectParams.client.displayName ?? connectParams.client.id;
                const clientMeta = {
                    client: connectParams.client.id,
                    clientDisplayName: connectParams.client.displayName,
                    mode: connectParams.client.mode,
                    version: connectParams.client.version,
                    platform: connectParams.client.platform,
                    deviceFamily: connectParams.client.deviceFamily,
                    modelIdentifier: connectParams.client.modelIdentifier,
                    instanceId: connectParams.client.instanceId,
                };
                const markHandshakeFailure = (cause, meta) => {
                    setHandshakeState("failed");
                    setCloseCause(cause, { ...meta, ...clientMeta });
                };
                const sendHandshakeErrorResponse = (code, message, options) => {
                    send({
                        type: "res",
                        id: frame.id,
                        ok: false,
                        error: (0, index_js_1.errorShape)(code, message, options),
                    });
                };
                // protocol negotiation
                const { minProtocol, maxProtocol } = connectParams;
                if (maxProtocol < index_js_1.PROTOCOL_VERSION || minProtocol > index_js_1.PROTOCOL_VERSION) {
                    markHandshakeFailure("protocol-mismatch", {
                        minProtocol,
                        maxProtocol,
                        expectedProtocol: index_js_1.PROTOCOL_VERSION,
                    });
                    logWsControl.warn(`protocol mismatch conn=${connId} remote=${remoteAddr ?? "?"} client=${clientLabel} ${connectParams.client.mode} v${connectParams.client.version}`);
                    sendHandshakeErrorResponse(index_js_1.ErrorCodes.INVALID_REQUEST, "protocol mismatch", {
                        details: { expectedProtocol: index_js_1.PROTOCOL_VERSION },
                    });
                    close(1002, "protocol mismatch");
                    return;
                }
                const roleRaw = connectParams.role ?? "operator";
                const role = (0, role_policy_js_1.parseGatewayRole)(roleRaw);
                if (!role) {
                    markHandshakeFailure("invalid-role", {
                        role: roleRaw,
                    });
                    sendHandshakeErrorResponse(index_js_1.ErrorCodes.INVALID_REQUEST, "invalid role");
                    close(1008, "invalid role");
                    return;
                }
                // Default-deny: scopes must be explicit. Empty/missing scopes means no permissions.
                // Note: If the client does not present a device identity, we can't bind scopes to a paired
                // device/token, so we will clear scopes after auth to avoid self-declared permissions.
                let scopes = Array.isArray(connectParams.scopes) ? connectParams.scopes : [];
                connectParams.role = role;
                connectParams.scopes = scopes;
                const isControlUi = (0, message_channel_js_1.isOperatorUiClient)(connectParams.client);
                const isBrowserOperatorUi = (0, message_channel_js_1.isBrowserOperatorUiClient)(connectParams.client);
                const isWebchat = isWebchatConnect(connectParams);
                if (enforceOriginCheckForAnyClient || isBrowserOperatorUi || isWebchat) {
                    const hostHeaderOriginFallbackEnabled = configSnapshot.gateway?.controlUi?.dangerouslyAllowHostHeaderOriginFallback === true;
                    const originCheck = (0, origin_check_js_1.checkBrowserOrigin)({
                        requestHost,
                        origin: requestOrigin,
                        allowedOrigins: configSnapshot.gateway?.controlUi?.allowedOrigins,
                        allowHostHeaderOriginFallback: hostHeaderOriginFallbackEnabled,
                        isLocalClient,
                    });
                    if (!originCheck.ok) {
                        const errorMessage = "origin not allowed (open the Control UI from the gateway host or allow it in gateway.controlUi.allowedOrigins)";
                        markHandshakeFailure("origin-mismatch", {
                            origin: requestOrigin ?? "n/a",
                            host: requestHost ?? "n/a",
                            reason: originCheck.reason,
                        });
                        sendHandshakeErrorResponse(index_js_1.ErrorCodes.INVALID_REQUEST, errorMessage, {
                            details: {
                                code: connect_error_details_js_1.ConnectErrorDetailCodes.CONTROL_UI_ORIGIN_NOT_ALLOWED,
                                reason: originCheck.reason,
                            },
                        });
                        close(1008, (0, close_reason_js_1.truncateCloseReason)(errorMessage));
                        return;
                    }
                    if (originCheck.matchedBy === "host-header-fallback") {
                        originCheckMetrics.hostHeaderFallbackAccepted += 1;
                        logWsControl.warn(`security warning: websocket origin accepted via Host-header fallback conn=${connId} count=${originCheckMetrics.hostHeaderFallbackAccepted} host=${requestHost ?? "n/a"} origin=${requestOrigin ?? "n/a"}`);
                        if (hostHeaderOriginFallbackEnabled) {
                            logGateway.warn("security metric: gateway.controlUi.dangerouslyAllowHostHeaderOriginFallback accepted a websocket connect request");
                        }
                    }
                }
                const deviceRaw = connectParams.device;
                let devicePublicKey = null;
                let deviceAuthPayloadVersion = null;
                const hasTokenAuth = Boolean(connectParams.auth?.token);
                const hasPasswordAuth = Boolean(connectParams.auth?.password);
                const hasSharedAuth = hasTokenAuth || hasPasswordAuth;
                const controlUiAuthPolicy = (0, connect_policy_js_1.resolveControlUiAuthPolicy)({
                    isControlUi,
                    controlUiConfig: configSnapshot.gateway?.controlUi,
                    deviceRaw,
                });
                const device = controlUiAuthPolicy.device;
                let { authResult, authOk, authMethod, sharedAuthOk, bootstrapTokenCandidate, deviceTokenCandidate, deviceTokenCandidateSource, } = await (0, auth_context_js_1.resolveConnectAuthState)({
                    resolvedAuth,
                    connectAuth: connectParams.auth,
                    hasDeviceIdentity: Boolean(device),
                    req: upgradeReq,
                    trustedProxies,
                    allowRealIpFallback,
                    rateLimiter: authRateLimiter,
                    clientIp: browserRateLimitClientIp,
                });
                const rejectUnauthorized = (failedAuth) => {
                    const { authProvided, canRetryWithDeviceToken, recommendedNextStep } = (0, handshake_auth_helpers_js_1.resolveUnauthorizedHandshakeContext)({
                        connectAuth: connectParams.auth,
                        failedAuth,
                        hasDeviceIdentity: Boolean(device),
                    });
                    markHandshakeFailure("unauthorized", {
                        authMode: resolvedAuth.mode,
                        authProvided,
                        authReason: failedAuth.reason,
                        allowTailscale: resolvedAuth.allowTailscale,
                        peer: peerLabel,
                        remoteAddr,
                        remotePort,
                        localAddr,
                        localPort,
                        role,
                        scopeCount: scopes.length,
                        hasDeviceIdentity: Boolean(device),
                    });
                    logWsControl.warn(`unauthorized conn=${connId} peer=${(0, ws_log_js_1.formatForLog)(peerLabel)} remote=${remoteAddr ?? "?"} client=${(0, ws_log_js_1.formatForLog)(clientLabel)} ${connectParams.client.mode} v${(0, ws_log_js_1.formatForLog)(connectParams.client.version)} role=${role} scopes=${scopes.length} auth=${authProvided} device=${device ? "yes" : "no"} platform=${(0, ws_log_js_1.formatForLog)(connectParams.client.platform)} instance=${(0, ws_log_js_1.formatForLog)(connectParams.client.instanceId ?? "n/a")} host=${(0, ws_log_js_1.formatForLog)(requestHost ?? "n/a")} origin=${(0, ws_log_js_1.formatForLog)(requestOrigin ?? "n/a")} ua=${(0, ws_log_js_1.formatForLog)(requestUserAgent ?? "n/a")} reason=${failedAuth.reason ?? "unknown"}`);
                    const authMessage = (0, auth_messages_js_1.formatGatewayAuthFailureMessage)({
                        authMode: resolvedAuth.mode,
                        authProvided,
                        reason: failedAuth.reason,
                        client: connectParams.client,
                    });
                    sendHandshakeErrorResponse(index_js_1.ErrorCodes.INVALID_REQUEST, authMessage, {
                        details: {
                            code: (0, connect_error_details_js_1.resolveAuthConnectErrorDetailCode)(failedAuth.reason),
                            authReason: failedAuth.reason,
                            canRetryWithDeviceToken,
                            recommendedNextStep,
                        },
                    });
                    close(1008, (0, close_reason_js_1.truncateCloseReason)(authMessage));
                };
                const clearUnboundScopes = () => {
                    if (scopes.length > 0) {
                        scopes = [];
                        connectParams.scopes = scopes;
                    }
                };
                const handleMissingDeviceIdentity = () => {
                    const trustedProxyAuthOk = (0, connect_policy_js_1.isTrustedProxyControlUiOperatorAuth)({
                        isControlUi,
                        role,
                        authMode: resolvedAuth.mode,
                        authOk,
                        authMethod,
                    });
                    const preserveInsecureLocalControlUiScopes = isControlUi &&
                        controlUiAuthPolicy.allowInsecureAuthConfigured &&
                        isLocalClient &&
                        (authMethod === "token" || authMethod === "password");
                    const decision = (0, connect_policy_js_1.evaluateMissingDeviceIdentity)({
                        hasDeviceIdentity: Boolean(device),
                        role,
                        isControlUi,
                        controlUiAuthPolicy,
                        trustedProxyAuthOk,
                        sharedAuthOk,
                        authOk,
                        hasSharedAuth,
                        isLocalClient,
                    });
                    // Shared token/password auth can bypass pairing for trusted operators.
                    // Device-less clients only keep self-declared scopes on the explicit
                    // allow path, including trusted token-authenticated backend operators.
                    if (!device &&
                        (0, connect_policy_js_1.shouldClearUnboundScopesForMissingDeviceIdentity)({
                            decision,
                            controlUiAuthPolicy,
                            preserveInsecureLocalControlUiScopes,
                            authMethod,
                            trustedProxyAuthOk,
                        })) {
                        clearUnboundScopes();
                    }
                    if (decision.kind === "allow") {
                        return true;
                    }
                    if (decision.kind === "reject-control-ui-insecure-auth") {
                        const errorMessage = "control ui requires device identity (use HTTPS or localhost secure context)";
                        markHandshakeFailure("control-ui-insecure-auth", {
                            insecureAuthConfigured: controlUiAuthPolicy.allowInsecureAuthConfigured,
                        });
                        sendHandshakeErrorResponse(index_js_1.ErrorCodes.INVALID_REQUEST, errorMessage, {
                            details: { code: connect_error_details_js_1.ConnectErrorDetailCodes.CONTROL_UI_DEVICE_IDENTITY_REQUIRED },
                        });
                        close(1008, errorMessage);
                        return false;
                    }
                    if (decision.kind === "reject-unauthorized") {
                        rejectUnauthorized(authResult);
                        return false;
                    }
                    markHandshakeFailure("device-required");
                    sendHandshakeErrorResponse(index_js_1.ErrorCodes.NOT_PAIRED, "device identity required", {
                        details: { code: connect_error_details_js_1.ConnectErrorDetailCodes.DEVICE_IDENTITY_REQUIRED },
                    });
                    close(1008, "device identity required");
                    return false;
                };
                if (!handleMissingDeviceIdentity()) {
                    return;
                }
                if (device) {
                    const rejectDeviceAuthInvalid = (reason, message) => {
                        setHandshakeState("failed");
                        setCloseCause("device-auth-invalid", {
                            reason,
                            client: connectParams.client.id,
                            deviceId: device.id,
                        });
                        send({
                            type: "res",
                            id: frame.id,
                            ok: false,
                            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, message, {
                                details: {
                                    code: (0, connect_error_details_js_1.resolveDeviceAuthConnectErrorDetailCode)(reason),
                                    reason,
                                },
                            }),
                        });
                        close(1008, message);
                    };
                    const derivedId = (0, device_identity_js_1.deriveDeviceIdFromPublicKey)(device.publicKey);
                    if (!derivedId || derivedId !== device.id) {
                        rejectDeviceAuthInvalid("device-id-mismatch", "device identity mismatch");
                        return;
                    }
                    const signedAt = device.signedAt;
                    if (typeof signedAt !== "number" ||
                        Math.abs(Date.now() - signedAt) > DEVICE_SIGNATURE_SKEW_MS) {
                        rejectDeviceAuthInvalid("device-signature-stale", "device signature expired");
                        return;
                    }
                    const providedNonce = typeof device.nonce === "string" ? device.nonce.trim() : "";
                    if (!providedNonce) {
                        rejectDeviceAuthInvalid("device-nonce-missing", "device nonce required");
                        return;
                    }
                    if (providedNonce !== connectNonce) {
                        rejectDeviceAuthInvalid("device-nonce-mismatch", "device nonce mismatch");
                        return;
                    }
                    const rejectDeviceSignatureInvalid = () => rejectDeviceAuthInvalid("device-signature", "device signature invalid");
                    const payloadVersion = (0, handshake_auth_helpers_js_1.resolveDeviceSignaturePayloadVersion)({
                        device,
                        connectParams,
                        role,
                        scopes,
                        signedAtMs: signedAt,
                        nonce: providedNonce,
                    });
                    if (!payloadVersion) {
                        rejectDeviceSignatureInvalid();
                        return;
                    }
                    deviceAuthPayloadVersion = payloadVersion;
                    devicePublicKey = (0, device_identity_js_1.normalizeDevicePublicKeyBase64Url)(device.publicKey);
                    if (!devicePublicKey) {
                        rejectDeviceAuthInvalid("device-public-key", "device public key invalid");
                        return;
                    }
                }
                ({ authResult, authOk, authMethod } = await (0, auth_context_js_1.resolveConnectAuthDecision)({
                    state: {
                        authResult,
                        authOk,
                        authMethod,
                        sharedAuthOk,
                        sharedAuthProvided: hasSharedAuth,
                        bootstrapTokenCandidate,
                        deviceTokenCandidate,
                        deviceTokenCandidateSource,
                    },
                    hasDeviceIdentity: Boolean(device),
                    deviceId: device?.id,
                    publicKey: device?.publicKey,
                    role,
                    scopes,
                    rateLimiter: authRateLimiter,
                    clientIp: browserRateLimitClientIp,
                    verifyBootstrapToken: async ({ deviceId, publicKey, token, role, scopes }) => await (0, device_bootstrap_js_1.verifyDeviceBootstrapToken)({
                        deviceId,
                        publicKey,
                        token,
                        role,
                        scopes,
                    }),
                    verifyDeviceToken: device_pairing_js_1.verifyDeviceToken,
                }));
                if (!authOk) {
                    rejectUnauthorized(authResult);
                    return;
                }
                if (authMethod === "token" || authMethod === "password") {
                    const sharedGatewaySessionGeneration = (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)(resolvedAuth);
                    const requiredSharedGatewaySessionGeneration = getRequiredSharedGatewaySessionGeneration?.();
                    if (requiredSharedGatewaySessionGeneration !== undefined &&
                        sharedGatewaySessionGeneration !== requiredSharedGatewaySessionGeneration) {
                        setCloseCause("gateway-auth-rotated", {
                            authGenerationStale: true,
                        });
                        close(4001, "gateway auth changed");
                        return;
                    }
                }
                const issuedBootstrapProfile = authMethod === "bootstrap-token" && bootstrapTokenCandidate
                    ? await (0, device_bootstrap_js_1.getDeviceBootstrapTokenProfile)({ token: bootstrapTokenCandidate })
                    : null;
                let boundBootstrapProfile = null;
                let handoffBootstrapProfile = null;
                const trustedProxyAuthOk = (0, connect_policy_js_1.isTrustedProxyControlUiOperatorAuth)({
                    isControlUi,
                    role,
                    authMode: resolvedAuth.mode,
                    authOk,
                    authMethod,
                });
                const pairingLocality = (0, handshake_auth_helpers_js_1.resolvePairingLocality)({
                    connectParams,
                    isLocalClient,
                    requestHost,
                    requestOrigin,
                    remoteAddress: remoteAddr,
                    hasProxyHeaders,
                    hasBrowserOriginHeader,
                    sharedAuthOk,
                    authMethod,
                });
                const skipLocalBackendSelfPairing = (0, handshake_auth_helpers_js_1.shouldSkipLocalBackendSelfPairing)({
                    connectParams,
                    locality: pairingLocality,
                    hasBrowserOriginHeader,
                    sharedAuthOk,
                    authMethod,
                });
                const skipControlUiPairingForDevice = (0, connect_policy_js_1.shouldSkipControlUiPairing)(controlUiAuthPolicy, role, trustedProxyAuthOk, resolvedAuth.mode);
                if (device && devicePublicKey) {
                    const formatAuditList = (items) => {
                        if (!items || items.length === 0) {
                            return "<none>";
                        }
                        const out = new Set();
                        for (const item of items) {
                            const trimmed = item.trim();
                            if (trimmed) {
                                out.add(trimmed);
                            }
                        }
                        if (out.size === 0) {
                            return "<none>";
                        }
                        return [...out].toSorted().join(",");
                    };
                    const logUpgradeAudit = (reason, currentRoles, currentScopes) => {
                        logGateway.warn(`security audit: device access upgrade requested reason=${reason} device=${device.id} ip=${reportedClientIp ?? "unknown-ip"} auth=${authMethod} roleFrom=${formatAuditList(currentRoles)} roleTo=${role} scopesFrom=${formatAuditList(currentScopes)} scopesTo=${formatAuditList(scopes)} client=${connectParams.client.id} conn=${connId}`);
                    };
                    const clientPairingMetadata = {
                        displayName: connectParams.client.displayName,
                        platform: connectParams.client.platform,
                        deviceFamily: connectParams.client.deviceFamily,
                        clientId: connectParams.client.id,
                        clientMode: connectParams.client.mode,
                        role,
                        scopes,
                        remoteIp: reportedClientIp,
                    };
                    const clientAccessMetadata = {
                        displayName: connectParams.client.displayName,
                        clientId: connectParams.client.id,
                        clientMode: connectParams.client.mode,
                        remoteIp: reportedClientIp,
                    };
                    const requirePairing = async (reason, existingPairedDevice = null) => {
                        const pairingStateAllowsRequestedAccess = (pairedCandidate) => {
                            if (!pairedCandidate || pairedCandidate.publicKey !== devicePublicKey) {
                                return false;
                            }
                            if (!(0, device_pairing_js_1.hasEffectivePairedDeviceRole)(pairedCandidate, role)) {
                                return false;
                            }
                            if (scopes.length === 0) {
                                return true;
                            }
                            const pairedScopes = Array.isArray(pairedCandidate.approvedScopes)
                                ? pairedCandidate.approvedScopes
                                : Array.isArray(pairedCandidate.scopes)
                                    ? pairedCandidate.scopes
                                    : [];
                            if (pairedScopes.length === 0) {
                                return false;
                            }
                            return (0, operator_scope_compat_js_1.roleScopesAllow)({
                                role,
                                requestedScopes: scopes,
                                allowedScopes: pairedScopes,
                            });
                        };
                        if (boundBootstrapProfile === null &&
                            authMethod === "bootstrap-token" &&
                            reason === "not-paired" &&
                            role === "node" &&
                            scopes.length === 0 &&
                            !existingPairedDevice &&
                            bootstrapTokenCandidate) {
                            boundBootstrapProfile = await (0, device_bootstrap_js_1.getBoundDeviceBootstrapProfile)({
                                token: bootstrapTokenCandidate,
                                deviceId: device.id,
                                publicKey: devicePublicKey,
                            });
                        }
                        const allowSilentLocalPairing = (0, handshake_auth_helpers_js_1.shouldAllowSilentLocalPairing)({
                            locality: pairingLocality,
                            hasBrowserOriginHeader,
                            isControlUi,
                            isWebchat,
                            reason,
                        });
                        const allowSilentBootstrapPairing = authMethod === "bootstrap-token" &&
                            reason === "not-paired" &&
                            role === "node" &&
                            scopes.length === 0 &&
                            !existingPairedDevice &&
                            boundBootstrapProfile !== null;
                        const bootstrapProfileForSilentApproval = allowSilentBootstrapPairing
                            ? boundBootstrapProfile
                            : null;
                        const bootstrapPairingRoles = bootstrapProfileForSilentApproval
                            ? Array.from(new Set([role, ...bootstrapProfileForSilentApproval.roles]))
                            : undefined;
                        const pairing = await (0, device_pairing_js_1.requestDevicePairing)({
                            deviceId: device.id,
                            publicKey: devicePublicKey,
                            ...clientPairingMetadata,
                            ...(bootstrapPairingRoles ? { roles: bootstrapPairingRoles } : {}),
                            silent: reason === "scope-upgrade"
                                ? false
                                : allowSilentLocalPairing || allowSilentBootstrapPairing,
                        });
                        const context = buildRequestContext();
                        let approved;
                        let resolvedByConcurrentApproval = false;
                        let recoveryRequestId = pairing.request.requestId;
                        const resolveLivePendingRequestId = async () => {
                            const pendingList = await (0, device_pairing_js_1.listDevicePairing)();
                            const exactPending = pendingList.pending.find((pending) => pending.requestId === pairing.request.requestId);
                            if (exactPending) {
                                return exactPending.requestId;
                            }
                            const replacementPending = pendingList.pending.find((pending) => pending.deviceId === device.id && pending.publicKey === devicePublicKey);
                            return replacementPending?.requestId;
                        };
                        if (pairing.request.silent === true) {
                            approved = bootstrapProfileForSilentApproval
                                ? await (0, device_pairing_js_1.approveBootstrapDevicePairing)(pairing.request.requestId, bootstrapProfileForSilentApproval)
                                : await (0, device_pairing_js_1.approveDevicePairing)(pairing.request.requestId, {
                                    callerScopes: scopes,
                                });
                            if (approved?.status === "approved") {
                                if (bootstrapProfileForSilentApproval) {
                                    handoffBootstrapProfile = bootstrapProfileForSilentApproval;
                                }
                                logGateway.info(`device pairing auto-approved device=${approved.device.deviceId} role=${approved.device.role ?? "unknown"}`);
                                context.broadcast("device.pair.resolved", {
                                    requestId: pairing.request.requestId,
                                    deviceId: approved.device.deviceId,
                                    decision: "approved",
                                    ts: Date.now(),
                                }, { dropIfSlow: true });
                            }
                            else {
                                resolvedByConcurrentApproval = pairingStateAllowsRequestedAccess(await (0, device_pairing_js_1.getPairedDevice)(device.id));
                                let requestStillPending = false;
                                if (!resolvedByConcurrentApproval) {
                                    recoveryRequestId = await resolveLivePendingRequestId();
                                    requestStillPending = recoveryRequestId === pairing.request.requestId;
                                }
                                if (requestStillPending) {
                                    context.broadcast("device.pair.requested", pairing.request, { dropIfSlow: true });
                                }
                            }
                        }
                        else if (pairing.created) {
                            context.broadcast("device.pair.requested", pairing.request, { dropIfSlow: true });
                        }
                        // Re-resolve: another connection may have superseded/approved the request since we created it
                        recoveryRequestId = await resolveLivePendingRequestId();
                        if (!(pairing.request.silent === true &&
                            (approved?.status === "approved" || resolvedByConcurrentApproval))) {
                            setHandshakeState("failed");
                            setCloseCause("pairing-required", {
                                deviceId: device.id,
                                ...(recoveryRequestId ? { requestId: recoveryRequestId } : {}),
                                reason,
                            });
                            send({
                                type: "res",
                                id: frame.id,
                                ok: false,
                                error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.NOT_PAIRED, "pairing required", {
                                    details: {
                                        code: connect_error_details_js_1.ConnectErrorDetailCodes.PAIRING_REQUIRED,
                                        ...(recoveryRequestId ? { requestId: recoveryRequestId } : {}),
                                        reason,
                                    },
                                }),
                            });
                            close(1008, "pairing required");
                            return false;
                        }
                        return true;
                    };
                    const paired = await (0, device_pairing_js_1.getPairedDevice)(device.id);
                    const isPaired = paired?.publicKey === devicePublicKey;
                    if (!isPaired) {
                        if (!(skipLocalBackendSelfPairing || skipControlUiPairingForDevice)) {
                            const ok = await requirePairing("not-paired", paired);
                            if (!ok) {
                                return;
                            }
                        }
                    }
                    else {
                        const claimedPlatform = connectParams.client.platform;
                        const pairedPlatform = paired.platform;
                        const claimedDeviceFamily = connectParams.client.deviceFamily;
                        const pairedDeviceFamily = paired.deviceFamily;
                        const metadataPinning = resolvePinnedClientMetadata({
                            claimedPlatform,
                            claimedDeviceFamily,
                            pairedPlatform,
                            pairedDeviceFamily,
                        });
                        const { platformMismatch, deviceFamilyMismatch } = metadataPinning;
                        if (platformMismatch || deviceFamilyMismatch) {
                            logGateway.warn(`security audit: device metadata upgrade requested reason=metadata-upgrade device=${device.id} ip=${reportedClientIp ?? "unknown-ip"} auth=${authMethod} payload=${deviceAuthPayloadVersion ?? "unknown"} claimedPlatform=${claimedPlatform ?? "<none>"} pinnedPlatform=${pairedPlatform ?? "<none>"} claimedDeviceFamily=${claimedDeviceFamily ?? "<none>"} pinnedDeviceFamily=${pairedDeviceFamily ?? "<none>"} client=${connectParams.client.id} conn=${connId}`);
                            const ok = await requirePairing("metadata-upgrade", paired);
                            if (!ok) {
                                return;
                            }
                        }
                        else {
                            if (metadataPinning.pinnedPlatform) {
                                connectParams.client.platform = metadataPinning.pinnedPlatform;
                            }
                            if (metadataPinning.pinnedDeviceFamily) {
                                connectParams.client.deviceFamily = metadataPinning.pinnedDeviceFamily;
                            }
                        }
                        const pairedRoles = (0, device_pairing_js_1.listEffectivePairedDeviceRoles)(paired);
                        const pairedScopes = Array.isArray(paired.approvedScopes)
                            ? paired.approvedScopes
                            : Array.isArray(paired.scopes)
                                ? paired.scopes
                                : [];
                        const allowedRoles = new Set(pairedRoles);
                        if (allowedRoles.size === 0) {
                            logUpgradeAudit("role-upgrade", pairedRoles, pairedScopes);
                            const ok = await requirePairing("role-upgrade", paired);
                            if (!ok) {
                                return;
                            }
                        }
                        else if (!allowedRoles.has(role)) {
                            logUpgradeAudit("role-upgrade", pairedRoles, pairedScopes);
                            const ok = await requirePairing("role-upgrade", paired);
                            if (!ok) {
                                return;
                            }
                        }
                        if (scopes.length > 0) {
                            if (pairedScopes.length === 0) {
                                logUpgradeAudit("scope-upgrade", pairedRoles, pairedScopes);
                                const ok = await requirePairing("scope-upgrade", paired);
                                if (!ok) {
                                    return;
                                }
                            }
                            else {
                                const scopesAllowed = (0, operator_scope_compat_js_1.roleScopesAllow)({
                                    role,
                                    requestedScopes: scopes,
                                    allowedScopes: pairedScopes,
                                });
                                if (!scopesAllowed) {
                                    logUpgradeAudit("scope-upgrade", pairedRoles, pairedScopes);
                                    const ok = await requirePairing("scope-upgrade", paired);
                                    if (!ok) {
                                        return;
                                    }
                                }
                            }
                        }
                        // Metadata pinning is approval-bound. Reconnects can update access metadata,
                        // but platform/device family must stay on the approved pairing record.
                        await (0, device_pairing_js_1.updatePairedDeviceMetadata)(device.id, clientAccessMetadata);
                    }
                }
                const deviceToken = device
                    ? await (0, device_pairing_js_1.ensureDeviceToken)({ deviceId: device.id, role, scopes })
                    : null;
                const bootstrapDeviceTokens = [];
                if (deviceToken) {
                    bootstrapDeviceTokens.push({
                        deviceToken: deviceToken.token,
                        role: deviceToken.role,
                        scopes: deviceToken.scopes,
                        issuedAtMs: deviceToken.rotatedAtMs ?? deviceToken.createdAtMs,
                    });
                }
                if (device && handoffBootstrapProfile) {
                    const bootstrapProfileForHello = handoffBootstrapProfile;
                    for (const bootstrapRole of bootstrapProfileForHello.roles) {
                        if (bootstrapDeviceTokens.some((entry) => entry.role === bootstrapRole)) {
                            continue;
                        }
                        const bootstrapRoleScopes = bootstrapRole === "operator"
                            ? (0, device_bootstrap_profile_js_1.resolveBootstrapProfileScopesForRole)(bootstrapRole, bootstrapProfileForHello.scopes)
                            : [];
                        const extraToken = await (0, device_pairing_js_1.ensureDeviceToken)({
                            deviceId: device.id,
                            role: bootstrapRole,
                            scopes: bootstrapRoleScopes,
                        });
                        if (!extraToken) {
                            continue;
                        }
                        bootstrapDeviceTokens.push({
                            deviceToken: extraToken.token,
                            role: extraToken.role,
                            scopes: extraToken.scopes,
                            issuedAtMs: extraToken.rotatedAtMs ?? extraToken.createdAtMs,
                        });
                    }
                }
                if (role === "node") {
                    const reconciliation = await (0, node_connect_reconcile_js_1.reconcileNodePairingOnConnect)({
                        cfg: (0, config_js_1.loadConfig)(),
                        connectParams,
                        pairedNode: await (0, node_pairing_js_1.getPairedNode)(connectParams.device?.id ?? connectParams.client.id),
                        reportedClientIp,
                        requestPairing: async (input) => await (0, node_pairing_js_1.requestNodePairing)(input),
                    });
                    if (reconciliation.pendingPairing?.created) {
                        const requestContext = buildRequestContext();
                        requestContext.broadcast("node.pair.requested", reconciliation.pendingPairing.request, {
                            dropIfSlow: true,
                        });
                    }
                    connectParams.commands = reconciliation.effectiveCommands;
                }
                const shouldTrackPresence = !(0, message_channel_js_1.isGatewayCliClient)(connectParams.client);
                const clientId = connectParams.client.id;
                const instanceId = connectParams.client.instanceId;
                const presenceKey = shouldTrackPresence ? (device?.id ?? instanceId ?? connId) : undefined;
                (0, ws_log_js_1.logWs)("in", "connect", {
                    connId,
                    client: connectParams.client.id,
                    clientDisplayName: connectParams.client.displayName,
                    version: connectParams.client.version,
                    mode: connectParams.client.mode,
                    clientId,
                    platform: connectParams.client.platform,
                    auth: authMethod,
                });
                if (isWebchatConnect(connectParams)) {
                    logWsControl.info(`webchat connected conn=${connId} remote=${remoteAddr ?? "?"} client=${clientLabel} ${connectParams.client.mode} v${connectParams.client.version}`);
                }
                if (presenceKey) {
                    (0, system_presence_js_1.upsertPresence)(presenceKey, {
                        host: connectParams.client.displayName ?? connectParams.client.id ?? node_os_1.default.hostname(),
                        ip: isLocalClient ? undefined : reportedClientIp,
                        version: connectParams.client.version,
                        platform: connectParams.client.platform,
                        deviceFamily: connectParams.client.deviceFamily,
                        modelIdentifier: connectParams.client.modelIdentifier,
                        mode: connectParams.client.mode,
                        deviceId: device?.id,
                        roles: [role],
                        scopes,
                        instanceId: device?.id ?? instanceId,
                        reason: "connect",
                    });
                    (0, health_state_js_1.incrementPresenceVersion)();
                }
                const snapshot = (0, health_state_js_1.buildGatewaySnapshot)({
                    includeSensitive: scopes.includes(method_scopes_js_1.ADMIN_SCOPE),
                });
                const cachedHealth = (0, health_state_js_1.getHealthCache)();
                if (cachedHealth) {
                    snapshot.health = cachedHealth;
                    snapshot.stateVersion.health = (0, health_state_js_1.getHealthVersion)();
                }
                const canvasCapability = canvasHostUrl ? (0, canvas_capability_js_1.mintCanvasCapabilityToken)() : undefined;
                const canvasCapabilityExpiresAtMs = canvasCapability
                    ? Date.now() + canvas_capability_js_1.CANVAS_CAPABILITY_TTL_MS
                    : undefined;
                const usesSharedGatewayAuth = authMethod === "token" || authMethod === "password";
                const sharedGatewaySessionGeneration = usesSharedGatewayAuth
                    ? (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)(resolvedAuth)
                    : undefined;
                const scopedCanvasHostUrl = canvasHostUrl && canvasCapability
                    ? ((0, canvas_capability_js_1.buildCanvasScopedHostUrl)(canvasHostUrl, canvasCapability) ?? canvasHostUrl)
                    : canvasHostUrl;
                const helloOkAuthScopes = deviceToken ? deviceToken.scopes : scopes;
                const helloOk = {
                    type: "hello-ok",
                    protocol: index_js_1.PROTOCOL_VERSION,
                    server: {
                        version: (0, version_js_1.resolveRuntimeServiceVersion)(process.env),
                        connId,
                    },
                    features: { methods: gatewayMethods, events },
                    snapshot,
                    canvasHostUrl: scopedCanvasHostUrl,
                    auth: {
                        role,
                        scopes: helloOkAuthScopes,
                        ...(deviceToken
                            ? {
                                deviceToken: deviceToken.token,
                                issuedAtMs: deviceToken.rotatedAtMs ?? deviceToken.createdAtMs,
                                ...(bootstrapDeviceTokens.length > 1
                                    ? { deviceTokens: bootstrapDeviceTokens.slice(1) }
                                    : {}),
                            }
                            : {}),
                    },
                    policy: {
                        maxPayload: server_constants_js_1.MAX_PAYLOAD_BYTES,
                        maxBufferedBytes: server_constants_js_1.MAX_BUFFERED_BYTES,
                        tickIntervalMs: server_constants_js_1.TICK_INTERVAL_MS,
                    },
                };
                clearHandshakeTimer();
                const nextClient = {
                    socket,
                    connect: connectParams,
                    connId,
                    usesSharedGatewayAuth,
                    sharedGatewaySessionGeneration,
                    presenceKey,
                    clientIp: reportedClientIp,
                    canvasHostUrl,
                    canvasCapability,
                    canvasCapabilityExpiresAtMs,
                };
                setSocketMaxPayload(socket, server_constants_js_1.MAX_PAYLOAD_BYTES);
                setClient(nextClient);
                setHandshakeState("connected");
                if (role === "node") {
                    const context = buildRequestContext();
                    const nodeSession = context.nodeRegistry.register(nextClient, {
                        remoteIp: reportedClientIp,
                    });
                    const instanceIdRaw = connectParams.client.instanceId;
                    const instanceId = typeof instanceIdRaw === "string" ? instanceIdRaw.trim() : "";
                    const nodeIdsForPairing = new Set([nodeSession.nodeId]);
                    if (instanceId) {
                        nodeIdsForPairing.add(instanceId);
                    }
                    for (const nodeId of nodeIdsForPairing) {
                        void (0, node_pairing_js_1.updatePairedNodeMetadata)(nodeId, {
                            lastConnectedAtMs: nodeSession.connectedAtMs,
                        }).catch((err) => logGateway.warn(`failed to record last connect for ${nodeId}: ${(0, ws_log_js_1.formatForLog)(err)}`));
                    }
                    (0, skills_remote_js_1.recordRemoteNodeInfo)({
                        nodeId: nodeSession.nodeId,
                        displayName: nodeSession.displayName,
                        platform: nodeSession.platform,
                        deviceFamily: nodeSession.deviceFamily,
                        commands: nodeSession.commands,
                        remoteIp: nodeSession.remoteIp,
                    });
                    void (0, skills_remote_js_1.refreshRemoteNodeBins)({
                        nodeId: nodeSession.nodeId,
                        platform: nodeSession.platform,
                        deviceFamily: nodeSession.deviceFamily,
                        commands: nodeSession.commands,
                        cfg: (0, config_js_1.loadConfig)(),
                    }).catch((err) => logGateway.warn(`remote bin probe failed for ${nodeSession.nodeId}: ${(0, ws_log_js_1.formatForLog)(err)}`));
                    void (0, voicewake_js_1.loadVoiceWakeConfig)()
                        .then((cfg) => {
                        context.nodeRegistry.sendEvent(nodeSession.nodeId, "voicewake.changed", {
                            triggers: cfg.triggers,
                        });
                    })
                        .catch((err) => logGateway.warn(`voicewake snapshot failed for ${nodeSession.nodeId}: ${(0, ws_log_js_1.formatForLog)(err)}`));
                }
                try {
                    await sendFrame({ type: "res", id: frame.id, ok: true, payload: helloOk });
                }
                catch (err) {
                    setCloseCause("hello-send-failed", { error: (0, ws_log_js_1.formatForLog)(err) });
                    close();
                    return;
                }
                if (authMethod === "bootstrap-token" && bootstrapTokenCandidate && device) {
                    try {
                        if (handoffBootstrapProfile) {
                            const revoked = await (0, device_bootstrap_js_1.revokeDeviceBootstrapToken)({
                                token: bootstrapTokenCandidate,
                            });
                            if (!revoked.removed) {
                                logGateway.warn(`bootstrap token revoke skipped after device-token handoff device=${device.id}`);
                            }
                        }
                        else if (issuedBootstrapProfile) {
                            const redemption = await (0, device_bootstrap_js_1.redeemDeviceBootstrapTokenProfile)({
                                token: bootstrapTokenCandidate,
                                role,
                                scopes,
                            });
                            if (redemption.fullyRedeemed) {
                                const revoked = await (0, device_bootstrap_js_1.revokeDeviceBootstrapToken)({
                                    token: bootstrapTokenCandidate,
                                });
                                if (!revoked.removed) {
                                    logGateway.warn(`bootstrap token revoke skipped after profile redemption device=${device.id}`);
                                }
                            }
                        }
                    }
                    catch (err) {
                        logGateway.warn(`bootstrap token post-connect bookkeeping failed device=${device.id}: ${(0, ws_log_js_1.formatForLog)(err)}`);
                    }
                }
                (0, ws_log_js_1.logWs)("out", "hello-ok", {
                    connId,
                    methods: gatewayMethods.length,
                    events: events.length,
                    presence: snapshot.presence.length,
                    stateVersion: snapshot.stateVersion.presence,
                });
                void (0, health_state_js_1.refreshGatewayHealthSnapshot)({ probe: true }).catch((err) => logHealth.error(`post-connect health refresh failed: ${(0, server_utils_js_1.formatError)(err)}`));
                return;
            }
            // After handshake, accept only req frames
            if (!(0, index_js_1.validateRequestFrame)(parsed)) {
                send({
                    type: "res",
                    id: parsed?.id ?? "invalid",
                    ok: false,
                    error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid request frame: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateRequestFrame.errors)}`),
                });
                return;
            }
            const req = parsed;
            (0, ws_log_js_1.logWs)("in", "req", { connId, id: req.id, method: req.method });
            if (client.usesSharedGatewayAuth) {
                const requiredSharedGatewaySessionGeneration = getRequiredSharedGatewaySessionGeneration?.();
                if (requiredSharedGatewaySessionGeneration !== undefined &&
                    client.sharedGatewaySessionGeneration !== requiredSharedGatewaySessionGeneration) {
                    setCloseCause("gateway-auth-rotated", {
                        authGenerationStale: true,
                        method: req.method,
                    });
                    close(4001, "gateway auth changed");
                    return;
                }
            }
            const respond = (ok, payload, error, meta) => {
                send({ type: "res", id: req.id, ok, payload, error });
                const unauthorizedRoleError = (0, unauthorized_flood_guard_js_1.isUnauthorizedRoleError)(error);
                let logMeta = meta;
                if (unauthorizedRoleError) {
                    const unauthorizedDecision = unauthorizedFloodGuard.registerUnauthorized();
                    if (unauthorizedDecision.suppressedSinceLastLog > 0) {
                        logMeta = {
                            ...logMeta,
                            suppressedUnauthorizedResponses: unauthorizedDecision.suppressedSinceLastLog,
                        };
                    }
                    if (!unauthorizedDecision.shouldLog) {
                        return;
                    }
                    if (unauthorizedDecision.shouldClose) {
                        setCloseCause("repeated-unauthorized-requests", {
                            unauthorizedCount: unauthorizedDecision.count,
                            method: req.method,
                        });
                        queueMicrotask(() => close(1008, "repeated unauthorized calls"));
                    }
                    logMeta = {
                        ...logMeta,
                        unauthorizedCount: unauthorizedDecision.count,
                    };
                }
                else {
                    unauthorizedFloodGuard.reset();
                }
                (0, ws_log_js_1.logWs)("out", "res", {
                    connId,
                    id: req.id,
                    ok,
                    method: req.method,
                    errorCode: error?.code,
                    errorMessage: error?.message,
                    ...logMeta,
                });
            };
            void (async () => {
                await (0, server_methods_js_1.handleGatewayRequest)({
                    req,
                    respond,
                    client,
                    isWebchatConnect,
                    extraHandlers,
                    context: buildRequestContext(),
                });
            })().catch((err) => {
                logGateway.error(`request handler failed: ${(0, ws_log_js_1.formatForLog)(err)}`);
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
            });
        }
        catch (err) {
            logGateway.error(`parse/handle error: ${String(err)}`);
            (0, ws_log_js_1.logWs)("out", "parse-error", { connId, error: (0, ws_log_js_1.formatForLog)(err) });
            if (!getClient()) {
                close();
            }
        }
    });
}
function getRawDataByteLength(data) {
    if (Buffer.isBuffer(data)) {
        return data.byteLength;
    }
    if (Array.isArray(data)) {
        return data.reduce((total, chunk) => total + chunk.byteLength, 0);
    }
    if (data instanceof ArrayBuffer) {
        return data.byteLength;
    }
    return Buffer.byteLength(String(data));
}
function setSocketMaxPayload(socket, maxPayload) {
    const receiver = socket._receiver;
    if (receiver) {
        receiver._maxPayload = maxPayload;
    }
}
