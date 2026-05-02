"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodePairingSetupCode = encodePairingSetupCode;
exports.resolvePairingSetupFromConfig = resolvePairingSetupFromConfig;
const node_os_1 = __importDefault(require("node:os"));
const paths_js_1 = require("../config/paths.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const auth_config_utils_js_1 = require("../gateway/auth-config-utils.js");
const auth_mode_policy_js_1 = require("../gateway/auth-mode-policy.js");
const net_js_1 = require("../gateway/net.js");
const device_bootstrap_js_1 = require("../infra/device-bootstrap.js");
const hostname_js_1 = require("../infra/net/hostname.js");
const network_interfaces_js_1 = require("../infra/network-interfaces.js");
const device_bootstrap_profile_js_1 = require("../shared/device-bootstrap-profile.js");
const gateway_bind_url_js_1 = require("../shared/gateway-bind-url.js");
const ip_js_1 = require("../shared/net/ip.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tailscale_status_js_1 = require("../shared/tailscale-status.js");
function describeSecureMobilePairingFix(source) {
    const sourceNote = source ? ` Resolved source: ${source}.` : "";
    return ("Tailscale and public mobile pairing require a secure gateway URL (wss://) or Tailscale Serve/Funnel." +
        sourceNote +
        " Fix: use a private LAN host/address, prefer gateway.tailscale.mode=serve, or set " +
        "gateway.remote.url / plugins.entries.device-pair.config.publicUrl to a wss:// URL. " +
        "ws:// is only valid for localhost, private LAN, or the Android emulator.");
}
function isPrivateLanHostname(host) {
    const normalized = (0, hostname_js_1.normalizeHostname)(host);
    if (!normalized) {
        return false;
    }
    return normalized.endsWith(".local") || (!normalized.includes(".") && !normalized.includes(":"));
}
function isPrivateLanIpHost(host) {
    if ((0, ip_js_1.isRfc1918Ipv4Address)(host)) {
        return true;
    }
    const parsed = (0, ip_js_1.parseCanonicalIpAddress)(host);
    if (!parsed) {
        return false;
    }
    if ((0, ip_js_1.isIpv4Address)(parsed)) {
        const normalized = parsed.toString();
        return normalized.startsWith("169.254.") && !(0, ip_js_1.isCarrierGradeNatIpv4Address)(normalized);
    }
    if (!(0, ip_js_1.isIpv6Address)(parsed)) {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed.toString());
    return (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd"));
}
function isMobilePairingCleartextAllowedHost(host) {
    return ((0, net_js_1.isLoopbackHost)(host) ||
        host === "10.0.2.2" ||
        isPrivateLanIpHost(host) ||
        isPrivateLanHostname(host));
}
function validateMobilePairingUrl(url, source) {
    if ((0, net_js_1.isSecureWebSocketUrl)(url)) {
        return null;
    }
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return "Resolved mobile pairing URL is invalid.";
    }
    const protocol = parsed.protocol === "https:" ? "wss:" : parsed.protocol === "http:" ? "ws:" : parsed.protocol;
    if (protocol !== "ws:" || isMobilePairingCleartextAllowedHost(parsed.hostname)) {
        return null;
    }
    return describeSecureMobilePairingFix(source);
}
function normalizeUrl(raw, schemeFallback) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    try {
        const parsed = new URL(trimmed);
        const scheme = parsed.protocol.replace(":", "");
        if (!scheme) {
            return null;
        }
        const resolvedScheme = scheme === "http" ? "ws" : scheme === "https" ? "wss" : scheme;
        if (resolvedScheme !== "ws" && resolvedScheme !== "wss") {
            return null;
        }
        const host = parsed.hostname;
        if (!host) {
            return null;
        }
        const port = parsed.port ? `:${parsed.port}` : "";
        return `${resolvedScheme}://${host}${port}`;
    }
    catch {
        // Fall through to host:port parsing.
    }
    const withoutPath = trimmed.split("/")[0] ?? "";
    if (!withoutPath) {
        return null;
    }
    return `${schemeFallback}://${withoutPath}`;
}
function resolveScheme(cfg, opts) {
    if (opts?.forceSecure) {
        return "wss";
    }
    return cfg.gateway?.tls?.enabled === true ? "wss" : "ws";
}
function isPrivateIPv4(address) {
    return (0, ip_js_1.isRfc1918Ipv4Address)(address);
}
function isTailnetIPv4(address) {
    return (0, ip_js_1.isCarrierGradeNatIpv4Address)(address);
}
function pickIPv4Matching(networkInterfaces, matches) {
    return ((0, network_interfaces_js_1.pickMatchingExternalInterfaceAddress)((0, network_interfaces_js_1.safeNetworkInterfaces)(networkInterfaces), {
        family: "IPv4",
        matches,
    }) ?? null);
}
function pickLanIPv4(networkInterfaces) {
    return pickIPv4Matching(networkInterfaces, isPrivateIPv4);
}
function pickTailnetIPv4(networkInterfaces) {
    return pickIPv4Matching(networkInterfaces, isTailnetIPv4);
}
function resolvePairingSetupAuthLabel(cfg, env) {
    const mode = cfg.gateway?.auth?.mode;
    const defaults = cfg.secrets?.defaults;
    const tokenRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: cfg.gateway?.auth?.token,
        defaults,
    }).ref;
    const passwordRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: cfg.gateway?.auth?.password,
        defaults,
    }).ref;
    const envToken = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_GATEWAY_TOKEN);
    const envPassword = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_GATEWAY_PASSWORD);
    const token = envToken || (tokenRef ? undefined : (0, types_secrets_js_1.normalizeSecretInputString)(cfg.gateway?.auth?.token));
    const password = envPassword ||
        (passwordRef ? undefined : (0, types_secrets_js_1.normalizeSecretInputString)(cfg.gateway?.auth?.password));
    if (mode === "password") {
        if (!password) {
            return { error: "Gateway auth is set to password, but no password is configured." };
        }
        return { label: "password" };
    }
    if (mode === "token") {
        if (!token) {
            return { error: "Gateway auth is set to token, but no token is configured." };
        }
        return { label: "token" };
    }
    if (token) {
        return { label: "token" };
    }
    if (password) {
        return { label: "password" };
    }
    return { error: "Gateway auth is not configured (no token or password)." };
}
async function resolveGatewayUrl(cfg, opts) {
    const scheme = resolveScheme(cfg, { forceSecure: opts.forceSecure });
    const port = (0, paths_js_1.resolveGatewayPort)(cfg, opts.env);
    if (typeof opts.publicUrl === "string" && opts.publicUrl.trim()) {
        const url = normalizeUrl(opts.publicUrl, scheme);
        if (url) {
            return { url, source: "plugins.entries.device-pair.config.publicUrl" };
        }
        return { error: "Configured publicUrl is invalid." };
    }
    const remoteUrlRaw = cfg.gateway?.remote?.url;
    const remoteUrl = typeof remoteUrlRaw === "string" && remoteUrlRaw.trim()
        ? normalizeUrl(remoteUrlRaw, scheme)
        : null;
    if (opts.preferRemoteUrl && remoteUrl) {
        return { url: remoteUrl, source: "gateway.remote.url" };
    }
    const tailscaleMode = cfg.gateway?.tailscale?.mode ?? "off";
    if (tailscaleMode === "serve" || tailscaleMode === "funnel") {
        const host = await (0, tailscale_status_js_1.resolveTailnetHostWithRunner)(opts.runCommandWithTimeout);
        if (!host) {
            return { error: "Tailscale Serve is enabled, but MagicDNS could not be resolved." };
        }
        return { url: `wss://${host}`, source: `gateway.tailscale.mode=${tailscaleMode}` };
    }
    if (remoteUrl) {
        return { url: remoteUrl, source: "gateway.remote.url" };
    }
    const bindResult = (0, gateway_bind_url_js_1.resolveGatewayBindUrl)({
        bind: cfg.gateway?.bind,
        customBindHost: cfg.gateway?.customBindHost,
        scheme,
        port,
        pickTailnetHost: () => pickTailnetIPv4(opts.networkInterfaces),
        pickLanHost: () => pickLanIPv4(opts.networkInterfaces),
    });
    if (bindResult) {
        return bindResult;
    }
    return {
        error: "Gateway is only bound to loopback. Set gateway.bind=lan, enable tailscale serve, or configure plugins.entries.device-pair.config.publicUrl.",
    };
}
function encodePairingSetupCode(payload) {
    const json = JSON.stringify(payload);
    const base64 = Buffer.from(json, "utf8").toString("base64");
    return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function resolvePairingSetupFromConfig(cfg, options = {}) {
    (0, auth_mode_policy_js_1.assertExplicitGatewayAuthModeWhenBothConfigured)(cfg);
    const env = options.env ?? process.env;
    const cfgForAuth = await (0, auth_config_utils_js_1.materializeGatewayAuthSecretRefs)({
        cfg,
        env,
        mode: cfg.gateway?.auth?.mode,
        hasTokenCandidate: Boolean((0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_GATEWAY_TOKEN)),
        hasPasswordCandidate: Boolean((0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_GATEWAY_PASSWORD)),
    });
    const authLabel = resolvePairingSetupAuthLabel(cfgForAuth, env);
    if (authLabel.error) {
        return { ok: false, error: authLabel.error };
    }
    const urlResult = await resolveGatewayUrl(cfgForAuth, {
        env,
        publicUrl: options.publicUrl,
        preferRemoteUrl: options.preferRemoteUrl,
        forceSecure: options.forceSecure,
        runCommandWithTimeout: options.runCommandWithTimeout,
        networkInterfaces: options.networkInterfaces ?? node_os_1.default.networkInterfaces,
    });
    if (!urlResult.url) {
        return { ok: false, error: urlResult.error ?? "Gateway URL unavailable." };
    }
    const mobilePairingUrlError = validateMobilePairingUrl(urlResult.url, urlResult.source);
    if (mobilePairingUrlError) {
        return { ok: false, error: mobilePairingUrlError };
    }
    if (!authLabel.label) {
        return { ok: false, error: "Gateway auth is not configured (no token or password)." };
    }
    return {
        ok: true,
        payload: {
            url: urlResult.url,
            bootstrapToken: (await (0, device_bootstrap_js_1.issueDeviceBootstrapToken)({
                baseDir: options.pairingBaseDir,
                profile: device_bootstrap_profile_js_1.PAIRING_SETUP_BOOTSTRAP_PROFILE,
            })).token,
        },
        authLabel: authLabel.label,
        urlSource: urlResult.source ?? "unknown",
    };
}
