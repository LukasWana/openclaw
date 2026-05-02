"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptGatewayConfig = promptGatewayConfig;
const config_js_1 = require("../config/config.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const gateway_config_prompts_shared_js_1 = require("../gateway/gateway-config-prompts.shared.js");
const tailscale_js_1 = require("../infra/tailscale.js");
const ref_contract_js_1 = require("../secrets/ref-contract.js");
const ipv4_js_1 = require("../shared/net/ipv4.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const note_js_1 = require("../terminal/note.js");
const configure_gateway_auth_js_1 = require("./configure.gateway-auth.js");
const configure_shared_js_1 = require("./configure.shared.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
async function promptGatewayConfig(cfg, runtime) {
    const portRaw = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
        message: "Gateway port",
        initialValue: String((0, config_js_1.resolveGatewayPort)(cfg)),
        validate: (value) => (Number.isFinite(Number(value)) ? undefined : "Invalid port"),
    }), runtime);
    const port = Number.parseInt(portRaw, 10);
    let bind = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
        message: "Gateway bind mode",
        options: [
            {
                value: "loopback",
                label: "Loopback (Local only)",
                hint: "Bind to 127.0.0.1 - secure, local-only access",
            },
            {
                value: "tailnet",
                label: "Tailnet (Tailscale IP)",
                hint: "Bind to your Tailscale IP only (100.x.x.x)",
            },
            {
                value: "auto",
                label: "Auto (Loopback → LAN)",
                hint: "Prefer loopback; fall back to all interfaces if unavailable",
            },
            {
                value: "lan",
                label: "LAN (All interfaces)",
                hint: "Bind to 0.0.0.0 - accessible from anywhere on your network",
            },
            {
                value: "custom",
                label: "Custom IP",
                hint: "Specify a specific IP address, with 0.0.0.0 fallback if unavailable",
            },
        ],
    }), runtime);
    let customBindHost;
    if (bind === "custom") {
        const input = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Custom IP address",
            placeholder: "192.168.1.100",
            validate: ipv4_js_1.validateIPv4AddressInput,
        }), runtime);
        customBindHost = (0, string_coerce_js_1.readStringValue)(input);
    }
    let authMode = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
        message: "Gateway auth",
        options: [
            { value: "token", label: "Token", hint: "Recommended default" },
            { value: "password", label: "Password" },
            {
                value: "trusted-proxy",
                label: "Trusted Proxy",
                hint: "Behind reverse proxy (Pomerium, Caddy, Traefik, etc.)",
            },
        ],
        initialValue: "token",
    }), runtime);
    let tailscaleMode = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
        message: "Tailscale exposure",
        options: [...gateway_config_prompts_shared_js_1.TAILSCALE_EXPOSURE_OPTIONS],
    }), runtime);
    // Detect Tailscale binary before proceeding with serve/funnel setup.
    // Persist the path so getTailnetHostname can reuse it for origin injection.
    let tailscaleBin = null;
    if (tailscaleMode !== "off") {
        tailscaleBin = await (0, tailscale_js_1.findTailscaleBinary)();
        if (!tailscaleBin) {
            (0, note_js_1.note)(gateway_config_prompts_shared_js_1.TAILSCALE_MISSING_BIN_NOTE_LINES.join("\n"), "Tailscale Warning");
        }
    }
    let tailscaleResetOnExit = false;
    if (tailscaleMode !== "off") {
        (0, note_js_1.note)(gateway_config_prompts_shared_js_1.TAILSCALE_DOCS_LINES.join("\n"), "Tailscale");
        tailscaleResetOnExit = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
            message: "Reset Tailscale serve/funnel on exit?",
            initialValue: false,
        }), runtime);
    }
    if (tailscaleMode !== "off" && bind !== "loopback") {
        (0, note_js_1.note)("Tailscale requires bind=loopback. Adjusting bind to loopback.", "Note");
        bind = "loopback";
    }
    if (tailscaleMode === "funnel" && authMode !== "password") {
        (0, note_js_1.note)("Tailscale funnel requires password auth.", "Note");
        authMode = "password";
    }
    // trusted-proxy + loopback is valid when the reverse proxy runs on the same
    // host (e.g. cloudflared, nginx, Caddy). trustedProxies must include 127.0.0.1.
    if (authMode === "trusted-proxy" && tailscaleMode !== "off") {
        (0, note_js_1.note)("Trusted proxy auth is incompatible with Tailscale serve/funnel. Disabling Tailscale.", "Note");
        tailscaleMode = "off";
        tailscaleResetOnExit = false;
    }
    let gatewayToken;
    let gatewayTokenForCalls;
    let gatewayPassword;
    let trustedProxyConfig;
    let trustedProxies;
    let next = cfg;
    if (authMode === "token") {
        const tokenInputMode = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
            message: "Gateway token source",
            options: [
                {
                    value: "plaintext",
                    label: "Generate/store plaintext token",
                    hint: "Default",
                },
                {
                    value: "ref",
                    label: "Use SecretRef",
                    hint: "Store an env-backed reference instead of plaintext",
                },
            ],
            initialValue: "plaintext",
        }), runtime);
        if (tokenInputMode === "ref") {
            const envVar = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
                message: "Gateway token env var",
                initialValue: "OPENCLAW_GATEWAY_TOKEN",
                placeholder: "OPENCLAW_GATEWAY_TOKEN",
                validate: (value) => {
                    const candidate = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
                    if (!(0, types_secrets_js_1.isValidEnvSecretRefId)(candidate)) {
                        return "Use an env var name like OPENCLAW_GATEWAY_TOKEN.";
                    }
                    const resolved = process.env[candidate]?.trim();
                    if (!resolved) {
                        return `Environment variable "${candidate}" is missing or empty in this session.`;
                    }
                    return undefined;
                },
            }), runtime);
            const envVarName = (0, string_coerce_js_1.normalizeOptionalString)(envVar) ?? "";
            gatewayToken = {
                source: "env",
                provider: (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(cfg, "env", {
                    preferFirstProviderForSource: true,
                }),
                id: envVarName,
            };
            (0, note_js_1.note)(`Validated ${envVarName}. OpenClaw will store a token SecretRef.`, "Gateway token");
        }
        else {
            const tokenInput = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
                message: "Gateway token (blank to generate)",
                initialValue: (0, onboard_helpers_js_1.randomToken)(),
            }), runtime);
            gatewayTokenForCalls = (0, onboard_helpers_js_1.normalizeGatewayTokenInput)(tokenInput) || (0, onboard_helpers_js_1.randomToken)();
            gatewayToken = gatewayTokenForCalls;
        }
    }
    if (authMode === "password") {
        const password = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Gateway password",
            validate: onboard_helpers_js_1.validateGatewayPasswordInput,
        }), runtime);
        gatewayPassword = (0, string_coerce_js_1.normalizeOptionalString)(password) ?? "";
    }
    if (authMode === "trusted-proxy") {
        (0, note_js_1.note)([
            "Trusted proxy mode: OpenClaw trusts user identity from a reverse proxy.",
            "The proxy must authenticate users and pass identity via headers.",
            "Only requests from specified proxy IPs will be trusted.",
            "",
            "Common use cases: Pomerium, Caddy + OAuth, Traefik + forward auth",
            "Docs: https://docs.openclaw.ai/gateway/trusted-proxy-auth",
        ].join("\n"), "Trusted Proxy Auth");
        const userHeader = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Header containing user identity",
            placeholder: "x-forwarded-user",
            initialValue: "x-forwarded-user",
            validate: (value) => (value?.trim() ? undefined : "User header is required"),
        }), runtime);
        const requiredHeadersRaw = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Required headers (comma-separated, optional)",
            placeholder: "x-forwarded-proto,x-forwarded-host",
        }), runtime);
        const requiredHeaders = requiredHeadersRaw
            ? (0, string_normalization_js_1.normalizeStringEntries)(requiredHeadersRaw.split(","))
            : [];
        const allowUsersRaw = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Allowed users (comma-separated, blank = all authenticated users)",
            placeholder: "nick@example.com,admin@company.com",
        }), runtime);
        const allowUsers = allowUsersRaw ? (0, string_normalization_js_1.normalizeStringEntries)(allowUsersRaw.split(",")) : [];
        const trustedProxiesRaw = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
            message: "Trusted proxy IPs (comma-separated)",
            placeholder: "10.0.1.10,192.168.1.5",
            validate: (value) => {
                if (!(0, string_coerce_js_1.normalizeOptionalString)(value)) {
                    return "At least one trusted proxy IP is required";
                }
                return undefined;
            },
        }), runtime);
        trustedProxies = (0, string_normalization_js_1.normalizeStringEntries)(trustedProxiesRaw.split(","));
        trustedProxyConfig = {
            userHeader: (0, string_coerce_js_1.normalizeOptionalString)(userHeader) ?? "",
            requiredHeaders: requiredHeaders.length > 0 ? requiredHeaders : undefined,
            allowUsers: allowUsers.length > 0 ? allowUsers : undefined,
        };
    }
    const authConfig = (0, configure_gateway_auth_js_1.buildGatewayAuthConfig)({
        existing: next.gateway?.auth,
        mode: authMode,
        token: gatewayToken,
        password: gatewayPassword,
        trustedProxy: trustedProxyConfig,
    });
    next = {
        ...next,
        gateway: {
            ...next.gateway,
            mode: "local",
            port,
            bind,
            auth: authConfig,
            ...(customBindHost && { customBindHost }),
            ...(trustedProxies && { trustedProxies }),
            tailscale: {
                ...next.gateway?.tailscale,
                mode: tailscaleMode,
                resetOnExit: tailscaleResetOnExit,
            },
        },
    };
    next = await (0, gateway_config_prompts_shared_js_1.maybeAddTailnetOriginToControlUiAllowedOrigins)({
        config: next,
        tailscaleMode,
        tailscaleBin,
    });
    return { config: next, port, token: gatewayTokenForCalls };
}
