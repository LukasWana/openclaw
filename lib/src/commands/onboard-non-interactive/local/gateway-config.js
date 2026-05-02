"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyNonInteractiveGatewayConfig = applyNonInteractiveGatewayConfig;
const types_secrets_js_1 = require("../../../config/types.secrets.js");
const ref_contract_js_1 = require("../../../secrets/ref-contract.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const onboard_helpers_js_1 = require("../../onboard-helpers.js");
function applyNonInteractiveGatewayConfig(params) {
    const { opts, runtime } = params;
    const hasGatewayPort = opts.gatewayPort !== undefined;
    if (hasGatewayPort && (!Number.isFinite(opts.gatewayPort) || (opts.gatewayPort ?? 0) <= 0)) {
        runtime.error("Invalid --gateway-port");
        runtime.exit(1);
        return null;
    }
    const port = hasGatewayPort ? opts.gatewayPort : params.defaultPort;
    let bind = opts.gatewayBind ?? "loopback";
    const authModeRaw = opts.gatewayAuth ?? "token";
    if (authModeRaw !== "token" && authModeRaw !== "password") {
        runtime.error("Invalid --gateway-auth (use token|password).");
        runtime.exit(1);
        return null;
    }
    let authMode = authModeRaw;
    const tailscaleMode = opts.tailscale ?? "off";
    const tailscaleResetOnExit = Boolean(opts.tailscaleResetOnExit);
    // Tighten config to safe combos:
    // - If Tailscale is on, force loopback bind (the tunnel handles external access).
    // - If using Tailscale Funnel, require password auth.
    if (tailscaleMode !== "off" && bind !== "loopback") {
        bind = "loopback";
    }
    if (tailscaleMode === "funnel" && authMode !== "password") {
        authMode = "password";
    }
    let nextConfig = params.nextConfig;
    const explicitGatewayToken = (0, onboard_helpers_js_1.normalizeGatewayTokenInput)(opts.gatewayToken);
    const envGatewayToken = (0, onboard_helpers_js_1.normalizeGatewayTokenInput)(process.env.OPENCLAW_GATEWAY_TOKEN);
    const existingTokenInput = nextConfig.gateway?.auth?.token;
    const existingTokenRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: existingTokenInput,
        defaults: nextConfig.secrets?.defaults,
    }).ref;
    const existingPlaintextToken = (0, onboard_helpers_js_1.normalizeGatewayTokenInput)(existingTokenInput);
    // Resolution order on re-onboard: explicit --gateway-token > persisted
    // plaintext > ambient OPENCLAW_GATEWAY_TOKEN > randomToken(). Ambient env
    // must not rotate a token already written to disk — a stale shell or
    // launchd env var otherwise breaks already-paired clients.
    let gatewayToken = explicitGatewayToken || existingPlaintextToken || envGatewayToken || undefined;
    const gatewayTokenRefEnv = (0, string_coerce_js_1.normalizeOptionalString)(opts.gatewayTokenRefEnv ?? "") ?? "";
    if (authMode === "token") {
        if (gatewayTokenRefEnv) {
            if (!(0, types_secrets_js_1.isValidEnvSecretRefId)(gatewayTokenRefEnv)) {
                runtime.error("Invalid --gateway-token-ref-env (use env var name like OPENCLAW_GATEWAY_TOKEN).");
                runtime.exit(1);
                return null;
            }
            if (explicitGatewayToken) {
                runtime.error("Use either --gateway-token or --gateway-token-ref-env, not both.");
                runtime.exit(1);
                return null;
            }
            const resolvedFromEnv = process.env[gatewayTokenRefEnv]?.trim();
            if (!resolvedFromEnv) {
                runtime.error(`Environment variable "${gatewayTokenRefEnv}" is missing or empty.`);
                runtime.exit(1);
                return null;
            }
            gatewayToken = resolvedFromEnv;
            nextConfig = {
                ...nextConfig,
                gateway: {
                    ...nextConfig.gateway,
                    auth: {
                        ...nextConfig.gateway?.auth,
                        mode: "token",
                        token: {
                            source: "env",
                            provider: (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(nextConfig, "env", {
                                preferFirstProviderForSource: true,
                            }),
                            id: gatewayTokenRefEnv,
                        },
                    },
                },
            };
        }
        else if (!explicitGatewayToken && existingTokenRef) {
            // Preserve an already-configured SecretRef on re-onboard. Without this
            // branch, an ambient OPENCLAW_GATEWAY_TOKEN (or randomToken() fallback)
            // would silently overwrite {source, provider, id} with a plaintext
            // literal, de-secretref-ing the gateway.
            nextConfig = {
                ...nextConfig,
                gateway: {
                    ...nextConfig.gateway,
                    auth: {
                        ...nextConfig.gateway?.auth,
                        mode: "token",
                        // token field intentionally preserved as the existing SecretRef.
                    },
                },
            };
        }
        else {
            if (!gatewayToken) {
                gatewayToken = (0, onboard_helpers_js_1.randomToken)();
            }
            nextConfig = {
                ...nextConfig,
                gateway: {
                    ...nextConfig.gateway,
                    auth: {
                        ...nextConfig.gateway?.auth,
                        mode: "token",
                        token: gatewayToken,
                    },
                },
            };
        }
    }
    if (authMode === "password") {
        const password = opts.gatewayPassword?.trim();
        if (!password) {
            runtime.error("Missing --gateway-password for password auth.");
            runtime.exit(1);
            return null;
        }
        nextConfig = {
            ...nextConfig,
            gateway: {
                ...nextConfig.gateway,
                auth: {
                    ...nextConfig.gateway?.auth,
                    mode: "password",
                    password,
                },
            },
        };
    }
    nextConfig = {
        ...nextConfig,
        gateway: {
            ...nextConfig.gateway,
            port,
            bind,
            tailscale: {
                ...nextConfig.gateway?.tailscale,
                mode: tailscaleMode,
                resetOnExit: tailscaleResetOnExit,
            },
        },
    };
    return {
        nextConfig,
        port,
        bind,
        authMode,
        tailscaleMode,
        tailscaleResetOnExit,
    };
}
