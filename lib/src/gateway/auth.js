"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLocalDirectRequest = isLocalDirectRequest;
exports.resolveGatewayAuth = resolveGatewayAuth;
exports.resolveEffectiveSharedGatewayAuth = resolveEffectiveSharedGatewayAuth;
exports.assertGatewayAuthConfigured = assertGatewayAuthConfigured;
exports.authorizeGatewayConnect = authorizeGatewayConnect;
exports.authorizeHttpGatewayConnect = authorizeHttpGatewayConnect;
exports.authorizeWsControlUiGatewayConnect = authorizeWsControlUiGatewayConnect;
const types_secrets_js_1 = require("../config/types.secrets.js");
const tailscale_js_1 = require("../infra/tailscale.js");
const secret_equal_js_1 = require("../security/secret-equal.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const auth_rate_limit_js_1 = require("./auth-rate-limit.js");
const credentials_js_1 = require("./credentials.js");
const net_js_1 = require("./net.js");
const origin_check_js_1 = require("./origin-check.js");
const rate_limit_attempt_serialization_js_1 = require("./rate-limit-attempt-serialization.js");
function hasExplicitSharedSecretAuth(connectAuth) {
    return Boolean((0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.token) || (0, string_coerce_js_1.normalizeOptionalString)(connectAuth?.password));
}
function normalizeLogin(login) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(login);
}
function headerValue(value) {
    return Array.isArray(value) ? value[0] : value;
}
const TAILSCALE_TRUSTED_PROXIES = ["127.0.0.1", "::1"];
function resolveTailscaleClientIp(req) {
    if (!req) {
        return undefined;
    }
    return (0, net_js_1.resolveClientIp)({
        remoteAddr: req.socket?.remoteAddress ?? "",
        forwardedFor: headerValue(req.headers?.["x-forwarded-for"]),
        trustedProxies: [...TAILSCALE_TRUSTED_PROXIES],
    });
}
function isLocalDirectRequest(req, _trustedProxies, _allowRealIpFallback = false) {
    if (!req) {
        return false;
    }
    const hasForwarded = Boolean(req.headers?.forwarded ||
        req.headers?.["x-forwarded-for"] ||
        req.headers?.["x-forwarded-proto"] ||
        req.headers?.["x-real-ip"] ||
        req.headers?.["x-forwarded-host"]);
    if (!hasForwarded) {
        return (0, net_js_1.isLoopbackAddress)(req.socket?.remoteAddress);
    }
    return false;
}
function getTailscaleUser(req) {
    if (!req) {
        return null;
    }
    const login = (0, string_coerce_js_1.normalizeOptionalString)(req.headers["tailscale-user-login"]);
    if (!login) {
        return null;
    }
    const nameRaw = req.headers["tailscale-user-name"];
    const profilePic = req.headers["tailscale-user-profile-pic"];
    const name = (0, string_coerce_js_1.normalizeOptionalString)(nameRaw) ?? login;
    return {
        login,
        name,
        profilePic: (0, string_coerce_js_1.normalizeOptionalString)(profilePic),
    };
}
function hasTailscaleProxyHeaders(req) {
    if (!req) {
        return false;
    }
    return Boolean(req.headers["x-forwarded-for"] &&
        req.headers["x-forwarded-proto"] &&
        req.headers["x-forwarded-host"]);
}
function isTailscaleProxyRequest(req) {
    if (!req) {
        return false;
    }
    return (0, net_js_1.isLoopbackAddress)(req.socket?.remoteAddress) && hasTailscaleProxyHeaders(req);
}
async function resolveVerifiedTailscaleUser(params) {
    const { req, tailscaleWhois } = params;
    const tailscaleUser = getTailscaleUser(req);
    if (!tailscaleUser) {
        return { ok: false, reason: "tailscale_user_missing" };
    }
    if (!isTailscaleProxyRequest(req)) {
        return { ok: false, reason: "tailscale_proxy_missing" };
    }
    const clientIp = resolveTailscaleClientIp(req);
    if (!clientIp) {
        return { ok: false, reason: "tailscale_whois_failed" };
    }
    const whois = await tailscaleWhois(clientIp);
    if (!whois?.login) {
        return { ok: false, reason: "tailscale_whois_failed" };
    }
    if (normalizeLogin(whois.login) !== normalizeLogin(tailscaleUser.login)) {
        return { ok: false, reason: "tailscale_user_mismatch" };
    }
    return {
        ok: true,
        user: {
            login: whois.login,
            name: whois.name ?? tailscaleUser.name,
            profilePic: tailscaleUser.profilePic,
        },
    };
}
function resolveGatewayAuth(params) {
    const baseAuthConfig = params.authConfig ?? {};
    const authOverride = params.authOverride ?? undefined;
    const authConfig = { ...baseAuthConfig };
    if (authOverride) {
        if (authOverride.mode !== undefined) {
            authConfig.mode = authOverride.mode;
        }
        if (authOverride.token !== undefined) {
            authConfig.token = authOverride.token;
        }
        if (authOverride.password !== undefined) {
            authConfig.password = authOverride.password;
        }
        if (authOverride.allowTailscale !== undefined) {
            authConfig.allowTailscale = authOverride.allowTailscale;
        }
        if (authOverride.rateLimit !== undefined) {
            authConfig.rateLimit = authOverride.rateLimit;
        }
        if (authOverride.trustedProxy !== undefined) {
            authConfig.trustedProxy = authOverride.trustedProxy;
        }
    }
    const env = params.env ?? process.env;
    const tokenRef = (0, types_secrets_js_1.resolveSecretInputRef)({ value: authConfig.token }).ref;
    const passwordRef = (0, types_secrets_js_1.resolveSecretInputRef)({ value: authConfig.password }).ref;
    const resolvedCredentials = (0, credentials_js_1.resolveGatewayCredentialsFromValues)({
        configToken: tokenRef ? undefined : authConfig.token,
        configPassword: passwordRef ? undefined : authConfig.password,
        env,
        tokenPrecedence: "config-first",
        passwordPrecedence: "config-first", // pragma: allowlist secret
    });
    const token = resolvedCredentials.token;
    const password = resolvedCredentials.password;
    const trustedProxy = authConfig.trustedProxy;
    let mode;
    let modeSource;
    if (authOverride?.mode !== undefined) {
        mode = authOverride.mode;
        modeSource = "override";
    }
    else if (authConfig.mode) {
        mode = authConfig.mode;
        modeSource = "config";
    }
    else if (password) {
        mode = "password";
        modeSource = "password";
    }
    else if (token) {
        mode = "token";
        modeSource = "token";
    }
    else {
        mode = "token";
        modeSource = "default";
    }
    const allowTailscale = authConfig.allowTailscale ??
        (params.tailscaleMode === "serve" && mode !== "password" && mode !== "trusted-proxy");
    return {
        mode,
        modeSource,
        token,
        password,
        allowTailscale,
        trustedProxy,
    };
}
function resolveEffectiveSharedGatewayAuth(params) {
    const resolvedAuth = resolveGatewayAuth(params);
    if (resolvedAuth.mode === "token") {
        return {
            mode: "token",
            secret: resolvedAuth.token,
        };
    }
    if (resolvedAuth.mode === "password") {
        return {
            mode: "password",
            secret: resolvedAuth.password,
        };
    }
    return null;
}
function assertGatewayAuthConfigured(auth, rawAuthConfig) {
    if (auth.mode === "token" && !auth.token) {
        if (auth.allowTailscale) {
            return;
        }
        throw new Error("gateway auth mode is token, but no token was configured (set gateway.auth.token or OPENCLAW_GATEWAY_TOKEN)");
    }
    if (auth.mode === "password" && !auth.password) {
        if (rawAuthConfig?.password != null && // pragma: allowlist secret
            typeof rawAuthConfig.password !== "string" // pragma: allowlist secret
        ) {
            throw new Error("gateway auth mode is password, but gateway.auth.password contains a provider reference object instead of a resolved string — bootstrap secrets (gateway.auth.password) must be plaintext strings or set via the OPENCLAW_GATEWAY_PASSWORD environment variable because the secrets provider system has not initialised yet at gateway startup");
        }
        throw new Error("gateway auth mode is password, but no password was configured");
    }
    if (auth.mode === "trusted-proxy") {
        if (!auth.trustedProxy) {
            throw new Error("gateway auth mode is trusted-proxy, but no trustedProxy config was provided (set gateway.auth.trustedProxy)");
        }
        if (!auth.trustedProxy.userHeader || auth.trustedProxy.userHeader.trim() === "") {
            throw new Error("gateway auth mode is trusted-proxy, but trustedProxy.userHeader is empty (set gateway.auth.trustedProxy.userHeader)");
        }
        if (auth.token) {
            throw new Error("gateway auth mode is trusted-proxy, but a shared token is also configured; remove gateway.auth.token / OPENCLAW_GATEWAY_TOKEN because trusted-proxy and token auth are mutually exclusive");
        }
    }
}
/**
 * Check if the request came from a trusted proxy and extract user identity.
 * Returns the user identity if valid, or null with a reason if not.
 */
function authorizeTrustedProxy(params) {
    const { req, trustedProxies, trustedProxyConfig } = params;
    if (!req) {
        return { reason: "trusted_proxy_no_request" };
    }
    const remoteAddr = req.socket?.remoteAddress;
    if (!remoteAddr || !(0, net_js_1.isTrustedProxyAddress)(remoteAddr, trustedProxies)) {
        return { reason: "trusted_proxy_untrusted_source" };
    }
    if ((0, net_js_1.isLoopbackAddress)(remoteAddr)) {
        return { reason: "trusted_proxy_loopback_source" };
    }
    const requiredHeaders = trustedProxyConfig.requiredHeaders ?? [];
    for (const header of requiredHeaders) {
        const value = headerValue(req.headers[(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(header)]);
        if (!value || value.trim() === "") {
            return { reason: `trusted_proxy_missing_header_${header}` };
        }
    }
    const userHeaderValue = headerValue(req.headers[(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trustedProxyConfig.userHeader)]);
    if (!userHeaderValue || userHeaderValue.trim() === "") {
        return { reason: "trusted_proxy_user_missing" };
    }
    const user = userHeaderValue.trim();
    const allowUsers = trustedProxyConfig.allowUsers ?? [];
    if (allowUsers.length > 0 && !allowUsers.includes(user)) {
        return { reason: "trusted_proxy_user_not_allowed" };
    }
    return { user };
}
function shouldAllowTailscaleHeaderAuth(authSurface) {
    return authSurface === "ws-control-ui";
}
function authorizeTrustedProxyBrowserOrigin(params) {
    if (params.authSurface !== "http") {
        return null;
    }
    const origin = params.browserOriginPolicy?.origin?.trim();
    if (!origin) {
        return null;
    }
    const originCheck = (0, origin_check_js_1.checkBrowserOrigin)({
        requestHost: params.browserOriginPolicy?.requestHost,
        origin,
        allowedOrigins: params.browserOriginPolicy?.allowedOrigins,
        allowHostHeaderOriginFallback: params.browserOriginPolicy?.allowHostHeaderOriginFallback,
        isLocalClient: false,
    });
    if (originCheck.ok) {
        return null;
    }
    return { ok: false, reason: "trusted_proxy_origin_not_allowed" };
}
function authorizeTokenAuth(params) {
    if (!params.authToken) {
        return { ok: false, reason: "token_missing_config" };
    }
    if (!params.connectToken) {
        // Don't burn rate-limit slots for missing credentials — the client
        // simply hasn't provided a token yet (e.g. bare browser open).
        // Only actual *wrong* credentials should count as failures.
        return { ok: false, reason: "token_missing" };
    }
    if (!(0, secret_equal_js_1.safeEqualSecret)(params.connectToken, params.authToken)) {
        params.limiter?.recordFailure(params.ip, params.rateLimitScope);
        return { ok: false, reason: "token_mismatch" };
    }
    params.limiter?.reset(params.ip, params.rateLimitScope);
    return { ok: true, method: "token" };
}
async function authorizeGatewayConnect(params) {
    const { auth, req, trustedProxies } = params;
    const authSurface = params.authSurface ?? "http";
    const limiter = params.rateLimiter;
    const ip = params.clientIp ??
        (0, net_js_1.resolveRequestClientIp)(req, trustedProxies, params.allowRealIpFallback === true) ??
        req?.socket?.remoteAddress;
    const rateLimitScope = params.rateLimitScope ?? auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_SHARED_SECRET;
    const localDirect = isLocalDirectRequest(req, trustedProxies, params.allowRealIpFallback === true);
    // Keep the limiter strict on the async Tailscale branch by serializing
    // attempts for the same {scope, ip} key across the pre-check and failure write.
    if (limiter &&
        shouldAllowTailscaleHeaderAuth(authSurface) &&
        auth.allowTailscale &&
        !localDirect) {
        return await (0, rate_limit_attempt_serialization_js_1.withSerializedRateLimitAttempt)({
            ip,
            scope: rateLimitScope,
            run: async () => await authorizeGatewayConnectCore(params),
        });
    }
    return await authorizeGatewayConnectCore(params);
}
async function authorizeGatewayConnectCore(params) {
    const { auth, connectAuth, req, trustedProxies } = params;
    const tailscaleWhois = params.tailscaleWhois ?? tailscale_js_1.readTailscaleWhoisIdentity;
    const authSurface = params.authSurface ?? "http";
    const allowTailscaleHeaderAuth = shouldAllowTailscaleHeaderAuth(authSurface);
    const limiter = params.rateLimiter;
    const ip = params.clientIp ??
        (0, net_js_1.resolveRequestClientIp)(req, trustedProxies, params.allowRealIpFallback === true) ??
        req?.socket?.remoteAddress;
    const rateLimitScope = params.rateLimitScope ?? auth_rate_limit_js_1.AUTH_RATE_LIMIT_SCOPE_SHARED_SECRET;
    const localDirect = isLocalDirectRequest(req, trustedProxies, params.allowRealIpFallback === true);
    if (auth.mode === "trusted-proxy") {
        // Same-host reverse proxies may forward identity headers without a full
        // forwarded chain; keep those on the trusted-proxy path so allowUsers and
        // requiredHeaders still apply.
        if (!auth.trustedProxy) {
            return { ok: false, reason: "trusted_proxy_config_missing" };
        }
        if (!trustedProxies || trustedProxies.length === 0) {
            return { ok: false, reason: "trusted_proxy_no_proxies_configured" };
        }
        const result = authorizeTrustedProxy({
            req,
            trustedProxies,
            trustedProxyConfig: auth.trustedProxy,
        });
        if ("user" in result) {
            const originResult = authorizeTrustedProxyBrowserOrigin({
                authSurface,
                browserOriginPolicy: params.browserOriginPolicy,
            });
            if (originResult) {
                return originResult;
            }
            return { ok: true, method: "trusted-proxy", user: result.user };
        }
        return { ok: false, reason: result.reason };
    }
    if (auth.mode === "none") {
        return { ok: true, method: "none" };
    }
    if (limiter) {
        const rlCheck = limiter.check(ip, rateLimitScope);
        if (!rlCheck.allowed) {
            return {
                ok: false,
                reason: "rate_limited",
                rateLimited: true,
                retryAfterMs: rlCheck.retryAfterMs,
            };
        }
    }
    if (allowTailscaleHeaderAuth &&
        auth.allowTailscale &&
        !localDirect &&
        !hasExplicitSharedSecretAuth(connectAuth)) {
        const tailscaleCheck = await resolveVerifiedTailscaleUser({
            req,
            tailscaleWhois,
        });
        if (tailscaleCheck.ok) {
            limiter?.reset(ip, rateLimitScope);
            return {
                ok: true,
                method: "tailscale",
                user: tailscaleCheck.user.login,
            };
        }
    }
    if (auth.mode === "token") {
        return authorizeTokenAuth({
            authToken: auth.token,
            connectToken: connectAuth?.token,
            limiter,
            ip,
            rateLimitScope,
        });
    }
    if (auth.mode === "password") {
        const password = connectAuth?.password;
        if (!auth.password) {
            return { ok: false, reason: "password_missing_config" };
        }
        if (!password) {
            // Same as token_missing — don't penalize absent credentials.
            return { ok: false, reason: "password_missing" };
        }
        if (!(0, secret_equal_js_1.safeEqualSecret)(password, auth.password)) {
            limiter?.recordFailure(ip, rateLimitScope);
            return { ok: false, reason: "password_mismatch" };
        }
        limiter?.reset(ip, rateLimitScope);
        return { ok: true, method: "password" };
    }
    limiter?.recordFailure(ip, rateLimitScope);
    return { ok: false, reason: "unauthorized" };
}
async function authorizeHttpGatewayConnect(params) {
    return authorizeGatewayConnect({
        ...params,
        authSurface: "http",
    });
}
async function authorizeWsControlUiGatewayConnect(params) {
    return authorizeGatewayConnect({
        ...params,
        authSurface: "ws-control-ui",
    });
}
