"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGatewayStatusProbePass = runGatewayStatusProbePass;
const probe_js_1 = require("../../gateway/probe.js");
const bonjour_discovery_js_1 = require("../../infra/bonjour-discovery.js");
const errors_js_1 = require("../../infra/errors.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const discovery_js_1 = require("./discovery.js");
const helpers_js_1 = require("./helpers.js");
async function runGatewayStatusProbePass(params) {
    const discoveryPromise = (0, bonjour_discovery_js_1.discoverGatewayBeacons)({
        timeoutMs: params.discoveryTimeoutMs,
        wideAreaDomain: params.wideAreaDomain,
    });
    let sshTarget = params.sshTarget;
    let sshTunnelError = null;
    let sshTunnelStarted = false;
    const tryStartTunnel = async () => {
        if (!sshTarget) {
            return null;
        }
        try {
            const { startSshPortForward } = await params.loadSshTunnelModule();
            const tunnel = await startSshPortForward({
                target: sshTarget,
                identity: params.sshIdentity ?? undefined,
                localPortPreferred: params.remotePort,
                remotePort: params.remotePort,
                timeoutMs: Math.min(1500, params.overallTimeoutMs),
            });
            sshTunnelStarted = true;
            return tunnel;
        }
        catch (err) {
            sshTunnelError = (0, errors_js_1.formatErrorMessage)(err);
            return null;
        }
    };
    const discoveryTask = discoveryPromise.catch(() => []);
    const tunnelTask = sshTarget ? tryStartTunnel() : Promise.resolve(null);
    const [discovery, tunnelFirst] = await Promise.all([discoveryTask, tunnelTask]);
    if (!sshTarget && params.opts.sshAuto) {
        const { parseSshTarget } = await params.loadSshTunnelModule();
        sshTarget = (0, discovery_js_1.pickAutoSshTargetFromDiscovery)({
            discovery,
            parseSshTarget,
            sshUser: (0, string_coerce_js_1.normalizeOptionalString)(process.env.USER) ?? "",
        });
    }
    const tunnel = tunnelFirst ||
        (sshTarget && !sshTunnelStarted && !sshTunnelError ? await tryStartTunnel() : null);
    const tunnelTarget = tunnel
        ? {
            id: "sshTunnel",
            kind: "sshTunnel",
            url: `ws://127.0.0.1:${tunnel.localPort}`,
            active: true,
            tunnel: {
                kind: "ssh",
                target: sshTarget ?? "",
                localPort: tunnel.localPort,
                remotePort: params.remotePort,
                pid: tunnel.pid,
            },
        }
        : null;
    const targets = tunnelTarget
        ? [tunnelTarget, ...params.baseTargets.filter((target) => target.url !== tunnelTarget.url)]
        : params.baseTargets;
    try {
        const probed = await Promise.all(targets.map(async (target) => {
            const authResolution = await (0, helpers_js_1.resolveAuthForTarget)(params.cfg, target, {
                token: (0, string_coerce_js_1.readStringValue)(params.opts.token),
                password: (0, string_coerce_js_1.readStringValue)(params.opts.password),
            });
            const probe = await (0, probe_js_1.probeGateway)({
                url: target.url,
                auth: {
                    token: authResolution.token,
                    password: authResolution.password,
                },
                tlsFingerprint: target.kind === "localLoopback" && target.url.startsWith("wss://")
                    ? params.localTlsFingerprint
                    : undefined,
                timeoutMs: (0, helpers_js_1.resolveProbeBudgetMs)(params.overallTimeoutMs, target),
            });
            return {
                target,
                probe,
                configSummary: probe.configSnapshot ? (0, helpers_js_1.extractConfigSummary)(probe.configSnapshot) : null,
                self: (0, helpers_js_1.pickGatewaySelfPresence)(probe.presence),
                authDiagnostics: authResolution.diagnostics ?? [],
            };
        }));
        return {
            discovery,
            probed,
            sshTarget,
            sshTunnelStarted,
            sshTunnelError,
        };
    }
    finally {
        if (tunnel) {
            try {
                await tunnel.stop();
            }
            catch {
                // best-effort
            }
        }
    }
}
