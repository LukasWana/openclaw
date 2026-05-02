"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewayDiscoveryTarget = buildGatewayDiscoveryTarget;
exports.buildGatewayDiscoveryLabel = buildGatewayDiscoveryLabel;
exports.serializeGatewayDiscoveryBeacon = serializeGatewayDiscoveryBeacon;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bonjour_discovery_js_1 = require("./bonjour-discovery.js");
function pickSshPort(beacon) {
    return typeof beacon.sshPort === "number" && Number.isFinite(beacon.sshPort) && beacon.sshPort > 0
        ? beacon.sshPort
        : null;
}
function buildGatewayDiscoveryTarget(beacon, opts) {
    const endpoint = (0, bonjour_discovery_js_1.resolveGatewayDiscoveryEndpoint)(beacon);
    const sshPort = pickSshPort(beacon);
    const sshUser = (0, string_coerce_js_1.normalizeOptionalString)(opts?.sshUser) ?? "";
    const baseSshTarget = endpoint ? (sshUser ? `${sshUser}@${endpoint.host}` : endpoint.host) : null;
    const sshTarget = baseSshTarget && sshPort && sshPort !== 22 ? `${baseSshTarget}:${sshPort}` : baseSshTarget;
    return {
        title: (0, string_coerce_js_1.normalizeOptionalString)(beacon.displayName || beacon.instanceName || "Gateway") ?? "Gateway",
        domain: (0, string_coerce_js_1.normalizeOptionalString)(beacon.domain || "local.") ?? "local.",
        endpoint,
        wsUrl: endpoint?.wsUrl ?? null,
        sshPort,
        sshTarget,
    };
}
function buildGatewayDiscoveryLabel(beacon) {
    const target = buildGatewayDiscoveryTarget(beacon);
    const hint = target.endpoint ? `${target.endpoint.host}:${target.endpoint.port}` : "host unknown";
    return `${target.title} (${hint})`;
}
function serializeGatewayDiscoveryBeacon(beacon) {
    const target = buildGatewayDiscoveryTarget(beacon);
    return {
        instanceName: beacon.instanceName,
        displayName: beacon.displayName ?? null,
        domain: beacon.domain ?? null,
        host: beacon.host ?? null,
        lanHost: beacon.lanHost ?? null,
        tailnetDns: beacon.tailnetDns ?? null,
        gatewayPort: beacon.gatewayPort ?? null,
        sshPort: beacon.sshPort ?? null,
        wsUrl: target.wsUrl,
    };
}
