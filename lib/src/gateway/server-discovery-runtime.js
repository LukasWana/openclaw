"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayDiscovery = startGatewayDiscovery;
const bonjour_js_1 = require("../infra/bonjour.js");
const tailnet_js_1 = require("../infra/tailnet.js");
const widearea_dns_js_1 = require("../infra/widearea-dns.js");
const server_discovery_js_1 = require("./server-discovery.js");
async function startGatewayDiscovery(params) {
    let bonjourStop = null;
    const mdnsMode = params.mdnsMode ?? "minimal";
    // mDNS can be disabled via config (mdnsMode: off) or env var.
    const bonjourEnabled = mdnsMode !== "off" &&
        process.env.OPENCLAW_DISABLE_BONJOUR !== "1" &&
        process.env.NODE_ENV !== "test" &&
        !process.env.VITEST;
    const mdnsMinimal = mdnsMode !== "full";
    const tailscaleEnabled = params.tailscaleMode !== "off";
    const needsTailnetDns = bonjourEnabled || params.wideAreaDiscoveryEnabled;
    const tailnetDns = needsTailnetDns
        ? await (0, server_discovery_js_1.resolveTailnetDnsHint)({ enabled: tailscaleEnabled })
        : undefined;
    const sshPortEnv = mdnsMinimal ? undefined : process.env.OPENCLAW_SSH_PORT?.trim();
    const sshPortParsed = sshPortEnv ? Number.parseInt(sshPortEnv, 10) : NaN;
    const sshPort = Number.isFinite(sshPortParsed) && sshPortParsed > 0 ? sshPortParsed : undefined;
    const cliPath = mdnsMinimal ? undefined : (0, server_discovery_js_1.resolveBonjourCliPath)();
    if (bonjourEnabled) {
        try {
            const bonjour = await (0, bonjour_js_1.startGatewayBonjourAdvertiser)({
                instanceName: (0, server_discovery_js_1.formatBonjourInstanceName)(params.machineDisplayName),
                gatewayPort: params.port,
                gatewayTlsEnabled: params.gatewayTls?.enabled ?? false,
                gatewayTlsFingerprintSha256: params.gatewayTls?.fingerprintSha256,
                canvasPort: params.canvasPort,
                sshPort,
                tailnetDns,
                cliPath,
                minimal: mdnsMinimal,
            });
            bonjourStop = bonjour.stop;
        }
        catch (err) {
            params.logDiscovery.warn(`bonjour advertising failed: ${String(err)}`);
        }
    }
    if (params.wideAreaDiscoveryEnabled) {
        const wideAreaDomain = (0, widearea_dns_js_1.resolveWideAreaDiscoveryDomain)({
            configDomain: params.wideAreaDiscoveryDomain ?? undefined,
        });
        if (!wideAreaDomain) {
            params.logDiscovery.warn("discovery.wideArea.enabled is true, but no domain was configured; set discovery.wideArea.domain to enable unicast DNS-SD");
            return { bonjourStop };
        }
        const tailnetIPv4 = (0, tailnet_js_1.pickPrimaryTailnetIPv4)();
        if (!tailnetIPv4) {
            params.logDiscovery.warn("discovery.wideArea.enabled is true, but no Tailscale IPv4 address was found; skipping unicast DNS-SD zone update");
        }
        else {
            try {
                const tailnetIPv6 = (0, tailnet_js_1.pickPrimaryTailnetIPv6)();
                const result = await (0, widearea_dns_js_1.writeWideAreaGatewayZone)({
                    domain: wideAreaDomain,
                    gatewayPort: params.port,
                    displayName: (0, server_discovery_js_1.formatBonjourInstanceName)(params.machineDisplayName),
                    tailnetIPv4,
                    tailnetIPv6: tailnetIPv6 ?? undefined,
                    gatewayTlsEnabled: params.gatewayTls?.enabled ?? false,
                    gatewayTlsFingerprintSha256: params.gatewayTls?.fingerprintSha256,
                    tailnetDns,
                    sshPort,
                    cliPath: (0, server_discovery_js_1.resolveBonjourCliPath)(),
                });
                params.logDiscovery.info(`wide-area DNS-SD ${result.changed ? "updated" : "unchanged"} (${wideAreaDomain} → ${result.zonePath})`);
            }
            catch (err) {
                params.logDiscovery.warn(`wide-area discovery update failed: ${String(err)}`);
            }
        }
    }
    return { bonjourStop };
}
