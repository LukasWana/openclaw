"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickPrimaryProbedTarget = pickPrimaryProbedTarget;
exports.buildGatewayStatusWarnings = buildGatewayStatusWarnings;
exports.writeGatewayStatusJson = writeGatewayStatusJson;
exports.writeGatewayStatusText = writeGatewayStatusText;
const runtime_js_1 = require("../../runtime.js");
const theme_js_1 = require("../../terminal/theme.js");
const discovery_js_1 = require("./discovery.js");
const helpers_js_1 = require("./helpers.js");
function pickPrimaryProbedTarget(probed) {
    const reachable = probed.filter((entry) => (0, helpers_js_1.isProbeReachable)(entry.probe));
    return (reachable.find((entry) => entry.target.kind === "explicit") ??
        reachable.find((entry) => entry.target.kind === "sshTunnel") ??
        reachable.find((entry) => entry.target.kind === "configRemote") ??
        reachable.find((entry) => entry.target.kind === "localLoopback") ??
        null);
}
function buildGatewayStatusWarnings(params) {
    const reachable = params.probed.filter((entry) => (0, helpers_js_1.isProbeReachable)(entry.probe));
    const degradedScopeLimited = params.probed.filter((entry) => (0, helpers_js_1.isScopeLimitedProbeFailure)(entry.probe));
    const warnings = [];
    if (params.sshTarget && !params.sshTunnelStarted) {
        warnings.push({
            code: "ssh_tunnel_failed",
            message: params.sshTunnelError
                ? `SSH tunnel failed: ${params.sshTunnelError}`
                : "SSH tunnel failed to start; falling back to direct probes.",
        });
    }
    if (params.localTlsLoadError) {
        warnings.push({
            code: "local_tls_runtime_unavailable",
            message: `Local gateway TLS is enabled but OpenClaw could not load the local certificate fingerprint: ${params.localTlsLoadError}`,
            targetIds: ["localLoopback"],
        });
    }
    if (reachable.length > 1) {
        warnings.push({
            code: "multiple_gateways",
            message: "Unconventional setup: multiple reachable gateways detected. Usually one gateway per network is recommended unless you intentionally run isolated profiles, like a rescue bot (see docs: /gateway#multiple-gateways-same-host).",
            targetIds: reachable.map((entry) => entry.target.id),
        });
    }
    for (const result of params.probed) {
        if (result.authDiagnostics.length === 0 || (0, helpers_js_1.isProbeReachable)(result.probe)) {
            continue;
        }
        for (const diagnostic of result.authDiagnostics) {
            warnings.push({
                code: "auth_secretref_unresolved",
                message: diagnostic,
                targetIds: [result.target.id],
            });
        }
    }
    for (const result of degradedScopeLimited) {
        warnings.push({
            code: "probe_scope_limited",
            message: "Probe diagnostics are limited by gateway scopes (missing operator.read). Connection succeeded, but status details may be incomplete. Hint: pair device identity or use credentials with operator.read.",
            targetIds: [result.target.id],
        });
    }
    return warnings;
}
function writeGatewayStatusJson(params) {
    const reachable = params.probed.filter((entry) => (0, helpers_js_1.isProbeReachable)(entry.probe));
    const degraded = params.probed.some((entry) => (0, helpers_js_1.isScopeLimitedProbeFailure)(entry.probe));
    (0, runtime_js_1.writeRuntimeJson)(params.runtime, {
        ok: reachable.length > 0,
        degraded,
        ts: Date.now(),
        durationMs: Date.now() - params.startedAt,
        timeoutMs: params.overallTimeoutMs,
        primaryTargetId: params.primaryTargetId,
        warnings: params.warnings,
        network: params.network,
        discovery: {
            timeoutMs: params.discoveryTimeoutMs,
            count: params.discovery.length,
            beacons: params.discovery.map((beacon) => (0, discovery_js_1.serializeGatewayDiscoveryBeacon)(beacon)),
        },
        targets: params.probed.map((entry) => ({
            id: entry.target.id,
            kind: entry.target.kind,
            url: entry.target.url,
            active: entry.target.active,
            tunnel: entry.target.tunnel ?? null,
            connect: {
                ok: (0, helpers_js_1.isProbeReachable)(entry.probe),
                rpcOk: entry.probe.ok,
                scopeLimited: (0, helpers_js_1.isScopeLimitedProbeFailure)(entry.probe),
                latencyMs: entry.probe.connectLatencyMs,
                error: entry.probe.error,
                close: entry.probe.close,
            },
            self: entry.self,
            config: entry.configSummary,
            health: entry.probe.health,
            summary: entry.probe.status,
            presence: entry.probe.presence,
        })),
    });
    if (reachable.length === 0) {
        params.runtime.exit(1);
    }
}
function writeGatewayStatusText(params) {
    const reachable = params.probed.filter((entry) => (0, helpers_js_1.isProbeReachable)(entry.probe));
    const ok = reachable.length > 0;
    params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.heading, "Gateway Status"));
    params.runtime.log(ok
        ? `${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.success, "Reachable")}: yes`
        : `${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.error, "Reachable")}: no`);
    params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.muted, `Probe budget: ${params.overallTimeoutMs}ms`));
    if (params.warnings.length > 0) {
        params.runtime.log("");
        params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.warn, "Warning:"));
        for (const warning of params.warnings) {
            params.runtime.log(`- ${warning.message}`);
        }
    }
    params.runtime.log("");
    params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.heading, "Discovery (this machine)"));
    const discoveryDomains = params.wideAreaDomain ? `local. + ${params.wideAreaDomain}` : "local.";
    params.runtime.log(params.discovery.length > 0
        ? `Found ${params.discovery.length} gateway(s) via Bonjour (${discoveryDomains})`
        : `Found 0 gateways via Bonjour (${discoveryDomains})`);
    if (params.discovery.length === 0) {
        params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.muted, "Tip: if the gateway is remote, mDNS won’t cross networks; use Wide-Area Bonjour (split DNS) or SSH tunnels."));
    }
    params.runtime.log("");
    params.runtime.log((0, theme_js_1.colorize)(params.rich, theme_js_1.theme.heading, "Targets"));
    for (const result of params.probed) {
        params.runtime.log((0, helpers_js_1.renderTargetHeader)(result.target, params.rich));
        params.runtime.log(`  ${(0, helpers_js_1.renderProbeSummaryLine)(result.probe, params.rich)}`);
        if (result.target.tunnel?.kind === "ssh") {
            params.runtime.log(`  ${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.muted, "ssh")}: ${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.command, result.target.tunnel.target)}`);
        }
        if (result.probe.ok && result.self) {
            const host = result.self.host ?? "unknown";
            const ip = result.self.ip ? ` (${result.self.ip})` : "";
            const platform = result.self.platform ? ` · ${result.self.platform}` : "";
            const version = result.self.version ? ` · app ${result.self.version}` : "";
            params.runtime.log(`  ${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.info, "Gateway")}: ${host}${ip}${platform}${version}`);
        }
        if (result.configSummary) {
            const wideArea = result.configSummary.discovery.wideAreaEnabled === true
                ? "enabled"
                : result.configSummary.discovery.wideAreaEnabled === false
                    ? "disabled"
                    : "unknown";
            params.runtime.log(`  ${(0, theme_js_1.colorize)(params.rich, theme_js_1.theme.info, "Wide-area discovery")}: ${wideArea}`);
        }
        params.runtime.log("");
    }
    if (!ok) {
        params.runtime.exit(1);
    }
}
