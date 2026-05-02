"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergeGatewayAuthConfig = mergeGatewayAuthConfig;
exports.mergeGatewayTailscaleConfig = mergeGatewayTailscaleConfig;
exports.ensureGatewayStartupAuth = ensureGatewayStartupAuth;
exports.assertGatewayAuthNotKnownWeak = assertGatewayAuthNotKnownWeak;
exports.assertHooksTokenSeparateFromGatewayAuth = assertHooksTokenSeparateFromGatewayAuth;
const node_crypto_1 = __importDefault(require("node:crypto"));
const config_js_1 = require("../config/config.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const auth_config_utils_js_1 = require("./auth-config-utils.js");
const auth_mode_policy_js_1 = require("./auth-mode-policy.js");
const auth_js_1 = require("./auth.js");
const credentials_js_1 = require("./credentials.js");
/**
 * Placeholder credentials that have ever shipped in `.env.example` or been
 * used as copy-paste examples in onboarding docs. If any of these ever
 * becomes the resolved gateway credential at startup, reject the launch —
 * the operator almost certainly copied an example file verbatim without
 * replacing the sentinel, which would otherwise leave the gateway protected
 * by a publicly-known credential.
 *
 * This is a belt-and-suspenders complement to keeping `.env.example` blank:
 * the example file alone does not protect users who follow an older doc
 * snippet or copy a tutorial command line.
 */
const KNOWN_WEAK_GATEWAY_TOKENS = new Set([
    "change-me-to-a-long-random-token",
]);
const KNOWN_WEAK_GATEWAY_PASSWORDS = new Set([
    "change-me-to-a-strong-password", // pragma: allowlist secret
]);
function mergeGatewayAuthConfig(base, override) {
    const merged = { ...base };
    if (!override) {
        return merged;
    }
    if (override.mode !== undefined) {
        merged.mode = override.mode;
    }
    if (override.token !== undefined) {
        merged.token = override.token;
    }
    if (override.password !== undefined) {
        merged.password = override.password;
    }
    if (override.allowTailscale !== undefined) {
        merged.allowTailscale = override.allowTailscale;
    }
    if (override.rateLimit !== undefined) {
        merged.rateLimit = override.rateLimit;
    }
    if (override.trustedProxy !== undefined) {
        merged.trustedProxy = override.trustedProxy;
    }
    return merged;
}
function mergeGatewayTailscaleConfig(base, override) {
    const merged = { ...base };
    if (!override) {
        return merged;
    }
    if (override.mode !== undefined) {
        merged.mode = override.mode;
    }
    if (override.resetOnExit !== undefined) {
        merged.resetOnExit = override.resetOnExit;
    }
    return merged;
}
function resolveGatewayAuthFromConfig(params) {
    const tailscaleConfig = mergeGatewayTailscaleConfig(params.cfg.gateway?.tailscale, params.tailscaleOverride);
    return (0, auth_js_1.resolveGatewayAuth)({
        authConfig: params.cfg.gateway?.auth,
        authOverride: params.authOverride,
        env: params.env,
        tailscaleMode: tailscaleConfig.mode ?? "off",
    });
}
function shouldPersistGeneratedToken(params) {
    if (!params.persistRequested) {
        return false;
    }
    // Keep CLI/runtime mode overrides ephemeral: startup should not silently
    // mutate durable auth policy when mode was chosen by an override flag.
    if (params.resolvedAuth.modeSource === "override") {
        return false;
    }
    return true;
}
function hasGatewayTokenCandidate(params) {
    const envToken = (0, credentials_js_1.trimToUndefined)(params.env.OPENCLAW_GATEWAY_TOKEN);
    if (envToken) {
        return true;
    }
    if (typeof params.authOverride?.token === "string" &&
        params.authOverride.token.trim().length > 0) {
        return true;
    }
    return (0, auth_config_utils_js_1.hasConfiguredGatewayAuthSecretInput)(params.cfg, "gateway.auth.token");
}
function hasGatewayTokenOverrideCandidate(params) {
    return (typeof params.authOverride?.token === "string" && params.authOverride.token.trim().length > 0);
}
function hasGatewayPasswordOverrideCandidate(params) {
    if ((0, credentials_js_1.hasGatewayPasswordEnvCandidate)(params.env)) {
        return true;
    }
    return (typeof params.authOverride?.password === "string" &&
        params.authOverride.password.trim().length > 0);
}
async function ensureGatewayStartupAuth(params) {
    (0, auth_mode_policy_js_1.assertExplicitGatewayAuthModeWhenBothConfigured)(params.cfg);
    const env = params.env ?? process.env;
    const persistRequested = params.persist === true;
    const explicitMode = params.authOverride?.mode ?? params.cfg.gateway?.auth?.mode;
    const [resolvedTokenRefValue, resolvedPasswordRefValue] = await Promise.all([
        (0, auth_config_utils_js_1.resolveGatewayTokenSecretRefValue)({
            cfg: params.cfg,
            env,
            mode: explicitMode,
            hasTokenCandidate: hasGatewayTokenOverrideCandidate({ authOverride: params.authOverride }) ||
                (0, credentials_js_1.hasGatewayTokenEnvCandidate)(env),
            hasPasswordCandidate: hasGatewayPasswordOverrideCandidate({ env, authOverride: params.authOverride }) ||
                (0, auth_config_utils_js_1.hasConfiguredGatewayAuthSecretInput)(params.cfg, "gateway.auth.password"),
        }),
        (0, auth_config_utils_js_1.resolveGatewayPasswordSecretRefValue)({
            cfg: params.cfg,
            env,
            mode: explicitMode,
            hasPasswordCandidate: hasGatewayPasswordOverrideCandidate({
                env,
                authOverride: params.authOverride,
            }),
            hasTokenCandidate: hasGatewayTokenCandidate({
                cfg: params.cfg,
                env,
                authOverride: params.authOverride,
            }),
        }),
    ]);
    const authOverride = params.authOverride || resolvedTokenRefValue || resolvedPasswordRefValue
        ? {
            ...params.authOverride,
            ...(resolvedTokenRefValue ? { token: resolvedTokenRefValue } : {}),
            ...(resolvedPasswordRefValue ? { password: resolvedPasswordRefValue } : {}),
        }
        : undefined;
    const resolved = resolveGatewayAuthFromConfig({
        cfg: params.cfg,
        env,
        authOverride,
        tailscaleOverride: params.tailscaleOverride,
    });
    if (resolved.mode !== "token" || (resolved.token?.trim().length ?? 0) > 0) {
        assertGatewayAuthNotKnownWeak(resolved);
        assertHooksTokenSeparateFromGatewayAuth({ cfg: params.cfg, auth: resolved });
        return { cfg: params.cfg, auth: resolved, persistedGeneratedToken: false };
    }
    const generatedToken = node_crypto_1.default.randomBytes(24).toString("hex");
    const nextCfg = {
        ...params.cfg,
        gateway: {
            ...params.cfg.gateway,
            auth: {
                ...params.cfg.gateway?.auth,
                mode: "token",
                token: generatedToken,
            },
        },
    };
    const persist = shouldPersistGeneratedToken({
        persistRequested,
        resolvedAuth: resolved,
    });
    if (persist) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: nextCfg,
            baseHash: params.baseHash,
        });
    }
    const nextAuth = resolveGatewayAuthFromConfig({
        cfg: nextCfg,
        env,
        authOverride: params.authOverride,
        tailscaleOverride: params.tailscaleOverride,
    });
    // The generated token is crypto-random, so this cannot match the weak set
    // in practice — but running the assertion on both branches documents that
    // the rule applies uniformly and guards against any future path that might
    // feed a non-generated value through nextAuth.
    assertGatewayAuthNotKnownWeak(nextAuth);
    assertHooksTokenSeparateFromGatewayAuth({ cfg: nextCfg, auth: nextAuth });
    return {
        cfg: nextCfg,
        auth: nextAuth,
        generatedToken,
        persistedGeneratedToken: persist,
    };
}
function assertGatewayAuthNotKnownWeak(auth) {
    if (auth.mode === "token") {
        const token = auth.token?.trim() ?? "";
        if (token && KNOWN_WEAK_GATEWAY_TOKENS.has(token)) {
            throw new Error("Invalid config: gateway auth token is set to the example placeholder " +
                "from .env.example. Generate a real secret (e.g. `openssl rand -hex 32`) " +
                "and set OPENCLAW_GATEWAY_TOKEN or gateway.auth.token before starting " +
                "the gateway.");
        }
        return;
    }
    if (auth.mode === "password") {
        const password = auth.password?.trim() ?? "";
        if (password && KNOWN_WEAK_GATEWAY_PASSWORDS.has(password)) {
            throw new Error("Invalid config: gateway auth password is set to the example placeholder " +
                "from .env.example. Choose a real password and set OPENCLAW_GATEWAY_PASSWORD " +
                "or gateway.auth.password before starting the gateway.");
        }
    }
}
function assertHooksTokenSeparateFromGatewayAuth(params) {
    if (params.cfg.hooks?.enabled !== true) {
        return;
    }
    const hooksToken = (0, string_coerce_js_1.normalizeOptionalString)(params.cfg.hooks.token) ?? "";
    if (!hooksToken) {
        return;
    }
    const gatewayToken = params.auth.mode === "token" ? ((0, string_coerce_js_1.normalizeOptionalString)(params.auth.token) ?? "") : "";
    if (!gatewayToken) {
        return;
    }
    if (hooksToken !== gatewayToken) {
        return;
    }
    throw new Error("Invalid config: hooks.token must not match gateway auth token. Set a distinct hooks.token for hook ingress.");
}
