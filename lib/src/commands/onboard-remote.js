"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptRemoteGatewayConfig = promptRemoteGatewayConfig;
const net_js_1 = require("../gateway/net.js");
const bonjour_discovery_js_1 = require("../infra/bonjour-discovery.js");
const gateway_discovery_targets_js_1 = require("../infra/gateway-discovery-targets.js");
const widearea_dns_js_1 = require("../infra/widearea-dns.js");
const provider_auth_mode_js_1 = require("../plugins/provider-auth-mode.js");
const provider_auth_ref_js_1 = require("../plugins/provider-auth-ref.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
const DEFAULT_GATEWAY_URL = "ws://127.0.0.1:18789";
function buildLabel(beacon) {
    return (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryLabel)(beacon);
}
function ensureWsUrl(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return DEFAULT_GATEWAY_URL;
    }
    return trimmed;
}
function validateGatewayWebSocketUrl(value) {
    const trimmed = value.trim();
    if (!trimmed.startsWith("ws://") && !trimmed.startsWith("wss://")) {
        return "URL must start with ws:// or wss://";
    }
    if (!(0, net_js_1.isSecureWebSocketUrl)(trimmed, {
        allowPrivateWs: process.env.OPENCLAW_ALLOW_INSECURE_PRIVATE_WS === "1",
    })) {
        return ("Use wss:// for remote hosts, or ws://127.0.0.1/localhost via SSH tunnel. " +
            "Break-glass: OPENCLAW_ALLOW_INSECURE_PRIVATE_WS=1 for trusted private networks.");
    }
    return undefined;
}
async function promptRemoteGatewayConfig(cfg, prompter, options) {
    let selectedBeacon = null;
    let suggestedUrl = cfg.gateway?.remote?.url ?? DEFAULT_GATEWAY_URL;
    let discoveryTlsFingerprint;
    let trustedDiscoveryUrl;
    const hasBonjourTool = (await (0, onboard_helpers_js_1.detectBinary)("dns-sd")) || (await (0, onboard_helpers_js_1.detectBinary)("avahi-browse"));
    const wantsDiscover = hasBonjourTool
        ? await prompter.confirm({
            message: "Discover gateway on LAN (Bonjour)?",
            initialValue: true,
        })
        : false;
    if (!hasBonjourTool) {
        await prompter.note([
            "Bonjour discovery requires dns-sd (macOS) or avahi-browse (Linux).",
            "Docs: https://docs.openclaw.ai/gateway/discovery",
        ].join("\n"), "Discovery");
    }
    if (wantsDiscover) {
        const wideAreaDomain = (0, widearea_dns_js_1.resolveWideAreaDiscoveryDomain)({
            configDomain: cfg.discovery?.wideArea?.domain,
        });
        const spin = prompter.progress("Searching for gateways…");
        const beacons = await (0, bonjour_discovery_js_1.discoverGatewayBeacons)({ timeoutMs: 2000, wideAreaDomain });
        spin.stop(beacons.length > 0 ? `Found ${beacons.length} gateway(s)` : "No gateways found");
        if (beacons.length > 0) {
            const selection = await prompter.select({
                message: "Select gateway",
                options: [
                    ...beacons.map((beacon, index) => ({
                        value: String(index),
                        label: buildLabel(beacon),
                    })),
                    { value: "manual", label: "Enter URL manually" },
                ],
            });
            if (selection !== "manual") {
                const idx = Number.parseInt(selection, 10);
                selectedBeacon = Number.isFinite(idx) ? (beacons[idx] ?? null) : null;
            }
        }
    }
    if (selectedBeacon) {
        const target = (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryTarget)(selectedBeacon);
        if (target.endpoint) {
            const { host, port } = target.endpoint;
            const mode = await prompter.select({
                message: "Connection method",
                options: [
                    {
                        value: "direct",
                        label: `Direct gateway WS (${host}:${port})`,
                    },
                    { value: "ssh", label: "SSH tunnel (loopback)" },
                ],
            });
            if (mode === "direct") {
                suggestedUrl = `wss://${host}:${port}`;
                const fingerprint = target.endpoint.gatewayTlsFingerprintSha256;
                const trusted = await prompter.confirm({
                    message: `Trust this gateway? Host: ${host}:${port} TLS fingerprint: ${fingerprint ?? "not advertised (connection will not be pinned)"}`,
                    initialValue: false,
                });
                if (trusted) {
                    discoveryTlsFingerprint = fingerprint;
                    trustedDiscoveryUrl = suggestedUrl;
                    await prompter.note([
                        "Direct remote access defaults to TLS.",
                        `Using: ${suggestedUrl}`,
                        ...(fingerprint ? [`TLS pin: ${fingerprint}`] : []),
                        "If your gateway is loopback-only, choose SSH tunnel and keep ws://127.0.0.1:18789.",
                    ].join("\n"), "Direct remote");
                }
                else {
                    // Clear the discovered endpoint so the manual prompt falls back to a safe default.
                    suggestedUrl = DEFAULT_GATEWAY_URL;
                }
            }
            else {
                suggestedUrl = DEFAULT_GATEWAY_URL;
                await prompter.note([
                    "Start a tunnel before using the CLI:",
                    `ssh -N -L 18789:127.0.0.1:18789 <user>@${host}${target.sshPort ? ` -p ${target.sshPort}` : ""}`,
                    "Docs: https://docs.openclaw.ai/gateway/remote",
                ].join("\n"), "SSH tunnel");
            }
        }
    }
    const urlInput = await prompter.text({
        message: "Gateway WebSocket URL",
        initialValue: suggestedUrl,
        validate: (value) => validateGatewayWebSocketUrl(value),
    });
    const url = ensureWsUrl(urlInput);
    const pinnedDiscoveryFingerprint = discoveryTlsFingerprint && url === trustedDiscoveryUrl ? discoveryTlsFingerprint : undefined;
    const authChoice = await prompter.select({
        message: "Gateway auth",
        options: [
            { value: "token", label: "Token (recommended)" },
            { value: "password", label: "Password" },
            { value: "off", label: "No auth" },
        ],
    });
    let token = cfg.gateway?.remote?.token;
    let password = cfg.gateway?.remote?.password;
    if (authChoice === "token") {
        const selectedMode = await (0, provider_auth_mode_js_1.resolveSecretInputModeForEnvSelection)({
            prompter,
            explicitMode: options?.secretInputMode,
            copy: {
                modeMessage: "How do you want to provide this gateway token?",
                plaintextLabel: "Enter token now",
                plaintextHint: "Stores the token directly in OpenClaw config",
            },
        });
        if (selectedMode === "ref") {
            const resolved = await (0, provider_auth_ref_js_1.promptSecretRefForSetup)({
                provider: "gateway-remote-token",
                config: cfg,
                prompter,
                preferredEnvVar: "OPENCLAW_GATEWAY_TOKEN",
                copy: {
                    sourceMessage: "Where is this gateway token stored?",
                    envVarPlaceholder: "OPENCLAW_GATEWAY_TOKEN",
                },
            });
            token = resolved.ref;
        }
        else {
            token = (await prompter.text({
                message: "Gateway token",
                initialValue: typeof token === "string" ? token : undefined,
                validate: (value) => (value?.trim() ? undefined : "Required"),
            })).trim();
        }
        password = undefined;
    }
    else if (authChoice === "password") {
        const selectedMode = await (0, provider_auth_mode_js_1.resolveSecretInputModeForEnvSelection)({
            prompter,
            explicitMode: options?.secretInputMode,
            copy: {
                modeMessage: "How do you want to provide this gateway password?",
                plaintextLabel: "Enter password now",
                plaintextHint: "Stores the password directly in OpenClaw config",
            },
        });
        if (selectedMode === "ref") {
            const resolved = await (0, provider_auth_ref_js_1.promptSecretRefForSetup)({
                provider: "gateway-remote-password",
                config: cfg,
                prompter,
                preferredEnvVar: "OPENCLAW_GATEWAY_PASSWORD",
                copy: {
                    sourceMessage: "Where is this gateway password stored?",
                    envVarPlaceholder: "OPENCLAW_GATEWAY_PASSWORD",
                },
            });
            password = resolved.ref;
        }
        else {
            password = (await prompter.text({
                message: "Gateway password",
                initialValue: typeof password === "string" ? password : undefined,
                validate: (value) => (value?.trim() ? undefined : "Required"),
            })).trim();
        }
        token = undefined;
    }
    else {
        token = undefined;
        password = undefined;
    }
    return {
        ...cfg,
        gateway: {
            ...cfg.gateway,
            mode: "remote",
            remote: {
                url,
                ...(token !== undefined ? { token } : {}),
                ...(password !== undefined ? { password } : {}),
                ...(pinnedDiscoveryFingerprint ? { tlsFingerprint: pinnedDiscoveryFingerprint } : {}),
            },
        },
    };
}
