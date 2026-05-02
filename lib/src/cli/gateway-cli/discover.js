"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseDiscoverTimeoutMs = parseDiscoverTimeoutMs;
exports.pickBeaconHost = pickBeaconHost;
exports.pickGatewayPort = pickGatewayPort;
exports.dedupeBeacons = dedupeBeacons;
exports.renderBeaconLines = renderBeaconLines;
const gateway_discovery_targets_js_1 = require("../../infra/gateway-discovery-targets.js");
const theme_js_1 = require("../../terminal/theme.js");
const parse_timeout_js_1 = require("../parse-timeout.js");
function parseDiscoverTimeoutMs(raw, fallbackMs) {
    return (0, parse_timeout_js_1.parseTimeoutMsWithFallback)(raw, fallbackMs, { invalidType: "error" });
}
function pickBeaconHost(beacon) {
    return (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryTarget)(beacon).endpoint?.host ?? null;
}
function pickGatewayPort(beacon) {
    return (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryTarget)(beacon).endpoint?.port ?? null;
}
function dedupeBeacons(beacons) {
    const out = [];
    const seen = new Set();
    for (const b of beacons) {
        const host = pickBeaconHost(b) ?? "";
        const key = [
            b.domain ?? "",
            b.instanceName ?? "",
            b.displayName ?? "",
            host,
            String(b.port ?? ""),
            String(b.gatewayPort ?? ""),
        ].join("|");
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        out.push(b);
    }
    return out;
}
function renderBeaconLines(beacon, rich) {
    const target = (0, gateway_discovery_targets_js_1.buildGatewayDiscoveryTarget)(beacon);
    const title = (0, theme_js_1.colorize)(rich, theme_js_1.theme.accentBright, target.title);
    const domain = (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, target.domain);
    const lines = [`- ${title} ${domain}`];
    if (beacon.tailnetDns) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, "tailnet")}: ${beacon.tailnetDns}`);
    }
    if (beacon.lanHost) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, "lan")}: ${beacon.lanHost}`);
    }
    if (beacon.host) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.info, "host")}: ${beacon.host}`);
    }
    if (target.wsUrl) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "ws")}: ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.command, target.wsUrl)}`);
    }
    if (beacon.role) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "role")}: ${beacon.role}`);
    }
    if (beacon.transport) {
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "transport")}: ${beacon.transport}`);
    }
    if (beacon.gatewayTls) {
        const fingerprint = beacon.gatewayTlsFingerprintSha256
            ? `sha256 ${beacon.gatewayTlsFingerprintSha256}`
            : "enabled";
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "tls")}: ${fingerprint}`);
    }
    if (target.endpoint && target.sshPort) {
        const ssh = `ssh -N -L 18789:127.0.0.1:18789 <user>@${target.endpoint.host} -p ${target.sshPort}`;
        lines.push(`  ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, "ssh")}: ${(0, theme_js_1.colorize)(rich, theme_js_1.theme.command, ssh)}`);
    }
    return lines;
}
