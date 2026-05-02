"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConnectAuthState = resolveConnectAuthState;
exports.resolveConnectAuthDecision = resolveConnectAuthDecision;
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const auth_rate_limit_js_1 = require("../../auth-rate-limit.js");
const auth_js_1 = require("../../auth.js");
function resolveSharedConnectAuth(connectAuth) {
    const token = (0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.token);
    const password = (0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.password);
    if (!token && !password) {
        return undefined;
    }
    return { token, password };
}
function resolveDeviceTokenCandidate(connectAuth) {
    const explicitDeviceToken = (0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.deviceToken);
    if (explicitDeviceToken) {
        return { token: explicitDeviceToken, source: "explicit-device-token" };
    }
    const fallbackToken = (0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.token);
    if (!fallbackToken) {
        return {};
    }
    return { token: fallbackToken, source: "shared-token-fallback" };
}
async function resolveConnectAuthState(params) {
    const sharedConnectAuth = resolveSharedConnectAuth(params.connectAuth);
    const sharedAuthProvided = Boolean(sharedConnectAuth);
    const bootstrapTokenCandidate = params.hasDeviceIdentity
        ? (0, string_coerce_js_1.normalizeOptionalString)(params.connectAuth?.bootstrapToken)
        : undefined;
    const { token: deviceTokenCandidate, source: deviceTokenCandidateSource } = params.hasDeviceIdentity ? resolveDeviceTokenCandidate(params.connectAuth) : {};
    let authResult = await (0, auth_js_1.authorizeWsControlUiGatewayConnect)({
        auth: params.resolvedAuth,
        connectAuth: sharedConnectAuth,
        req: params.req,
        trustedProxies: params.trustedProxies,
        allowRealIpFallback: params.allowRealIpFallback,
        rateLimiter: sharedAuthProvided ? params.rateLimiter : undefined,
        clientIp: params.clientIp,
        rateLimitScope: auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_SHARED_SECRET,
    });
    const sharedAuthResult = sharedConnectAuth &&
        (await (0, auth_js_1.authorizeHttpGatewayConnect)({
            auth: { ...params.resolvedAuth, allowTailscale: false },
            connectAuth: sharedConnectAuth,
            req: params.req,
            trustedProxies: params.trustedProxies,
            allowRealIpFallback: params.allowRealIpFallback,
            // Shared-auth probe only; rate-limit side effects are handled in the
            // primary auth flow (or deferred for device-token candidates).
            rateLimitScope: auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_SHARED_SECRET,
        }));
    // Trusted-proxy auth is semantically shared: the proxy vouches for identity,
    // no per-device credential needed. Include it so operator connections
    // can skip device identity via roleCanSkipDeviceIdentity().
    const sharedAuthOk = (sharedAuthResult?.ok === true &&
        (sharedAuthResult.method === "token" || sharedAuthResult.method === "password")) ||
        (authResult.ok && authResult.method === "trusted-proxy");
    return {
        authResult,
        authOk: authResult.ok,
        authMethod: authResult.method ?? (params.resolvedAuth.mode === "password" ? "password" : "token"),
        sharedAuthOk,
        sharedAuthProvided,
        bootstrapTokenCandidate,
        deviceTokenCandidate,
        deviceTokenCandidateSource,
    };
}
async function resolveConnectAuthDecision(params) {
    let authResult = params.state.authResult;
    let authOk = params.state.authOk;
    let authMethod = params.state.authMethod;
    const bootstrapTokenCandidate = params.state.bootstrapTokenCandidate;
    if (params.hasDeviceIdentity && params.deviceId && params.publicKey && bootstrapTokenCandidate) {
        const tokenCheck = await params.verifyBootstrapToken({
            deviceId: params.deviceId,
            publicKey: params.publicKey,
            token: bootstrapTokenCandidate,
            role: params.role,
            scopes: params.scopes,
        });
        if (tokenCheck.ok) {
            // Prefer an explicit valid bootstrap token even when another auth path
            // (for example tailscale serve header auth) already succeeded. QR pairing
            // relies on the server classifying the handshake as bootstrap-token so the
            // initial node pairing can be silently auto-approved and the bootstrap
            // token can be revoked after approval.
            authOk = true;
            authMethod = "bootstrap-token";
        }
        else if (!authOk) {
            authResult = { ok: false, reason: tokenCheck.reason ?? "bootstrap_token_invalid" };
        }
    }
    const deviceTokenCandidate = params.state.deviceTokenCandidate;
    if (!params.hasDeviceIdentity || !params.deviceId || authOk || !deviceTokenCandidate) {
        return { authResult, authOk, authMethod };
    }
    let deviceTokenRateLimited = false;
    if (params.rateLimiter) {
        const deviceRateCheck = params.rateLimiter.check(params.clientIp, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_DEVICE_TOKEN);
        if (!deviceRateCheck.allowed) {
            deviceTokenRateLimited = true;
            authResult = {
                ok: false,
                reason: "rate_limited",
                rateLimited: true,
                retryAfterMs: deviceRateCheck.retryAfterMs,
            };
        }
    }
    if (!deviceTokenRateLimited) {
        const tokenCheck = await params.verifyDeviceToken({
            deviceId: params.deviceId,
            token: deviceTokenCandidate,
            role: params.role,
            scopes: params.scopes,
        });
        if (tokenCheck.ok) {
            authOk = true;
            authMethod = "device-token";
            params.rateLimiter?.reset(params.clientIp, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_DEVICE_TOKEN);
            if (params.state.sharedAuthProvided) {
                params.rateLimiter?.reset(params.clientIp, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_SHARED_SECRET);
            }
        }
        else {
            authResult = {
                ok: false,
                reason: params.state.deviceTokenCandidateSource === "explicit-device-token"
                    ? "device_token_mismatch"
                    : (authResult.reason ?? "device_token_mismatch"),
            };
            params.rateLimiter?.recordFailure(params.clientIp, auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_DEVICE_TOKEN);
        }
    }
    return { authResult, authOk, authMethod };
}
