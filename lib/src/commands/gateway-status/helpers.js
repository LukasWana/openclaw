"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickGatewaySelfPresence = void 0;
exports.parseTimeoutMs = parseTimeoutMs;
exports.resolveTargets = resolveTargets;
exports.resolveProbeBudgetMs = resolveProbeBudgetMs;
exports.sanitizeSshTarget = sanitizeSshTarget;
exports.resolveAuthForTarget = resolveAuthForTarget;
exports.extractConfigSummary = extractConfigSummary;
exports.buildNetworkHints = buildNetworkHints;
exports.renderTargetHeader = renderTargetHeader;
exports.isScopeLimitedProbeFailure = isScopeLimitedProbeFailure;
exports.isProbeReachable = isProbeReachable;
exports.renderProbeSummaryLine = renderProbeSummaryLine;
const parse_timeout_js_1 = require("../../cli/parse-timeout.js");
const config_js_1 = require("../../config/config.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const auth_surface_resolution_js_1 = require("../../gateway/auth-surface-resolution.js");
const net_js_1 = require("../../gateway/net.js");
const network_discovery_display_js_1 = require("../../infra/network-discovery-display.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const gateway_presence_js_1 = require("../gateway-presence.js");
Object.defineProperty(exports, "pickGatewaySelfPresence", { enumerable: true, get: function () { return gateway_presence_js_1.pickGatewaySelfPresence; } });
const MISSING_SCOPE_PATTERN = /\bmissing scope:\s*[a-z0-9._-]+/i;
function parseIntOrNull(value) {
    const s = typeof value === "string"
        ? value.trim()
        : typeof value === "number" || typeof value === "bigint"
            ? String(value)
            : "";
    if (!s) {
        return null;
    }
    const n = Number.parseInt(s, 10);
    return Number.isFinite(n) ? n : null;
}
function parseTimeoutMs(raw, fallbackMs) {
    return (0, parse_timeout_js_1.parseTimeoutMsWithFallback)(raw, fallbackMs);
}
function normalizeWsUrl(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    if (!trimmed.startsWith("ws://") && !trimmed.startsWith("wss://")) {
        return null;
    }
    return trimmed;
}
function resolveTargets(cfg, explicitUrl) {
    const targets = [];
    const add = (t) => {
        if (!targets.some((x) => x.url === t.url)) {
            targets.push(t);
        }
    };
    const explicit = typeof explicitUrl === "string" ? normalizeWsUrl(explicitUrl) : null;
    if (explicit) {
        add({ id: "explicit", kind: "explicit", url: explicit, active: true });
    }
    const remoteUrl = typeof cfg.gateway?.remote?.url === "string" ? normalizeWsUrl(cfg.gateway.remote.url) : null;
    if (remoteUrl) {
        add({
            id: "configRemote",
            kind: "configRemote",
            url: remoteUrl,
            active: cfg.gateway?.mode === "remote",
        });
    }
    const port = (0, config_js_1.resolveGatewayPort)(cfg);
    const localScheme = cfg.gateway?.tls?.enabled === true ? "wss" : "ws";
    add({
        id: "localLoopback",
        kind: "localLoopback",
        url: `${localScheme}://127.0.0.1:${port}`,
        active: cfg.gateway?.mode !== "remote",
    });
    return targets;
}
function isLoopbackProbeTarget(target) {
    if (target.kind === "localLoopback") {
        return true;
    }
    try {
        return (0, net_js_1.isLoopbackHost)(new URL(target.url).hostname);
    }
    catch {
        return false;
    }
}
function resolveProbeBudgetMs(overallMs, target) {
    if (target.kind === "sshTunnel") {
        return Math.min(2000, overallMs);
    }
    if (!isLoopbackProbeTarget(target)) {
        return Math.min(1500, overallMs);
    }
    if (target.kind === "localLoopback" && !target.active) {
        return Math.min(800, overallMs);
    }
    // Active/discovered loopback probes and explicit loopback URLs should honor
    // the caller budget because healthy local detail RPCs can legitimately take
    // longer than the legacy short caps.
    return overallMs;
}
function sanitizeSshTarget(value) {
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    return trimmed.replace(/^ssh\\s+/, "");
}
async function resolveAuthForTarget(cfg, target, overrides) {
    const tokenOverride = (0, string_coerce_js_1.normalizeOptionalString)(overrides.token);
    const passwordOverride = (0, string_coerce_js_1.normalizeOptionalString)(overrides.password);
    if (tokenOverride || passwordOverride) {
        return { token: tokenOverride, password: passwordOverride };
    }
    return (0, auth_surface_resolution_js_1.resolveGatewayProbeSurfaceAuth)({
        config: cfg,
        surface: target.kind === "configRemote" || target.kind === "sshTunnel" ? "remote" : "local",
    });
}
function extractConfigSummary(snapshotUnknown) {
    const snap = snapshotUnknown;
    const path = typeof snap?.path === "string" ? snap.path : null;
    const exists = Boolean(snap?.exists);
    const valid = Boolean(snap?.valid);
    const issuesRaw = Array.isArray(snap?.issues) ? snap.issues : [];
    const legacyRaw = Array.isArray(snap?.legacyIssues) ? snap.legacyIssues : [];
    const cfg = (snap?.config ?? {});
    const gateway = (cfg.gateway ?? {});
    const secrets = (cfg.secrets ?? {});
    const secretDefaults = (secrets.defaults ?? undefined);
    const discovery = (cfg.discovery ?? {});
    const wideArea = (discovery.wideArea ?? {});
    const remote = (gateway.remote ?? {});
    const auth = (gateway.auth ?? {});
    const controlUi = (gateway.controlUi ?? {});
    const tailscale = (gateway.tailscale ?? {});
    const authMode = typeof auth.mode === "string" ? auth.mode : null;
    const authTokenConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(auth.token, secretDefaults);
    const authPasswordConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(auth.password, secretDefaults);
    const remoteUrl = typeof remote.url === "string" ? normalizeWsUrl(remote.url) : null;
    const remoteTokenConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(remote.token, secretDefaults);
    const remotePasswordConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(remote.password, secretDefaults);
    const wideAreaEnabled = typeof wideArea.enabled === "boolean" ? wideArea.enabled : null;
    return {
        path,
        exists,
        valid,
        issues: issuesRaw
            .filter((i) => i && typeof i.path === "string" && typeof i.message === "string")
            .map((i) => ({ path: i.path, message: i.message })),
        legacyIssues: legacyRaw
            .filter((i) => i && typeof i.path === "string" && typeof i.message === "string")
            .map((i) => ({ path: i.path, message: i.message })),
        gateway: {
            mode: typeof gateway.mode === "string" ? gateway.mode : null,
            bind: typeof gateway.bind === "string" ? gateway.bind : null,
            port: parseIntOrNull(gateway.port),
            controlUiEnabled: typeof controlUi.enabled === "boolean" ? controlUi.enabled : null,
            controlUiBasePath: typeof controlUi.basePath === "string" ? controlUi.basePath : null,
            authMode,
            authTokenConfigured,
            authPasswordConfigured,
            remoteUrl,
            remoteTokenConfigured,
            remotePasswordConfigured,
            tailscaleMode: typeof tailscale.mode === "string" ? tailscale.mode : null,
        },
        discovery: { wideAreaEnabled },
    };
}
function buildNetworkHints(cfg) {
    const { tailnetIPv4 } = (0, network_discovery_display_js_1.inspectBestEffortPrimaryTailnetIPv4)();
    const port = (0, config_js_1.resolveGatewayPort)(cfg);
    const localScheme = cfg.gateway?.tls?.enabled === true ? "wss" : "ws";
    return {
        localLoopbackUrl: `${localScheme}://127.0.0.1:${port}`,
        localTailnetUrl: tailnetIPv4 ? `${localScheme}://${tailnetIPv4}:${port}` : null,
        tailnetIPv4: tailnetIPv4 ?? null,
    };
}
function renderTargetHeader(target, rich) {
    const kindLabel = target.kind === "localLoopback"
        ? "Local loopback"
        : target.kind === "sshTunnel"
            ? "Remote over SSH"
            : target.kind === "configRemote"
                ? target.active
                    ? "Remote (configured)"
                    : "Remote (configured, inactive)"
                : "URL (explicit)";
    return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.heading, kindLabel)} ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, target.url)}`;
}
function isScopeLimitedProbeFailure(probe) {
    if (probe.ok || probe.connectLatencyMs == null) {
        return false;
    }
    return MISSING_SCOPE_PATTERN.test(probe.error ?? "");
}
function isProbeReachable(probe) {
    return probe.ok || isScopeLimitedProbeFailure(probe);
}
function renderProbeSummaryLine(probe, rich) {
    if (probe.ok) {
        const latency = typeof probe.connectLatencyMs === "number" ? `${probe.connectLatencyMs}ms` : "unknown";
        return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.success, "Connect: ok")} (${latency}) · ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.success, "RPC: ok")}`;
    }
    const detail = probe.error ? ` - ${probe.error}` : "";
    if (probe.connectLatencyMs != null) {
        const latency = typeof probe.connectLatencyMs === "number" ? `${probe.connectLatencyMs}ms` : "unknown";
        const rpcStatus = isScopeLimitedProbeFailure(probe)
            ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, "RPC: limited")
            : (0, theme_js_1.colorize)(rich, theme_js_1.theme.error, "RPC: failed");
        return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.success, "Connect: ok")} (${latency}) · ${rpcStatus}${detail}`;
    }
    return `${(0, theme_js_1.colorize)(rich, theme_js_1.theme.error, "Connect: failed")}${detail}`;
}
