"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.gatewayStatusCommand = gatewayStatusCommand;
const progress_js_1 = require("../cli/progress.js");
const config_js_1 = require("../config/config.js");
const widearea_dns_js_1 = require("../infra/widearea-dns.js");
const theme_js_1 = require("../terminal/theme.js");
const discovery_js_1 = require("./gateway-status/discovery.js");
const helpers_js_1 = require("./gateway-status/helpers.js");
const output_js_1 = require("./gateway-status/output.js");
const probe_run_js_1 = require("./gateway-status/probe-run.js");
let sshConfigModulePromise;
let sshTunnelModulePromise;
let gatewayTlsModulePromise;
function loadSshConfigModule() {
    sshConfigModulePromise ?? (sshConfigModulePromise = Promise.resolve().then(() => __importStar(require("../infra/ssh-config.js"))));
    return sshConfigModulePromise;
}
function loadSshTunnelModule() {
    sshTunnelModulePromise ?? (sshTunnelModulePromise = Promise.resolve().then(() => __importStar(require("../infra/ssh-tunnel.js"))));
    return sshTunnelModulePromise;
}
function loadGatewayTlsModule() {
    gatewayTlsModulePromise ?? (gatewayTlsModulePromise = Promise.resolve().then(() => __importStar(require("../infra/tls/gateway.js"))));
    return gatewayTlsModulePromise;
}
async function gatewayStatusCommand(opts, runtime) {
    const startedAt = Date.now();
    const cfg = await (0, config_js_1.readBestEffortConfig)();
    const rich = (0, theme_js_1.isRich)() && opts.json !== true;
    const overallTimeoutMs = (0, helpers_js_1.parseTimeoutMs)(opts.timeout, 3000);
    const wideAreaDomain = (0, widearea_dns_js_1.resolveWideAreaDiscoveryDomain)({
        configDomain: cfg.discovery?.wideArea?.domain,
    });
    const baseTargets = (0, helpers_js_1.resolveTargets)(cfg, opts.url);
    const network = (0, helpers_js_1.buildNetworkHints)(cfg);
    const remotePort = (0, config_js_1.resolveGatewayPort)(cfg);
    const discoveryTimeoutMs = Math.min(1200, overallTimeoutMs);
    let sshTarget = (0, helpers_js_1.sanitizeSshTarget)(opts.ssh) ?? (0, helpers_js_1.sanitizeSshTarget)(cfg.gateway?.remote?.sshTarget);
    let sshIdentity = (0, helpers_js_1.sanitizeSshTarget)(opts.sshIdentity) ?? (0, helpers_js_1.sanitizeSshTarget)(cfg.gateway?.remote?.sshIdentity);
    if (!sshTarget) {
        sshTarget = (0, discovery_js_1.inferSshTargetFromRemoteUrl)(cfg.gateway?.remote?.url);
    }
    if (sshTarget) {
        const resolved = await (0, discovery_js_1.resolveSshTarget)({
            rawTarget: sshTarget,
            identity: sshIdentity,
            overallTimeoutMs,
            loadSshConfigModule,
            loadSshTunnelModule,
        });
        if (resolved) {
            sshTarget = resolved.target;
            if (!sshIdentity && resolved.identity) {
                sshIdentity = resolved.identity;
            }
        }
    }
    const localTlsRuntime = cfg.gateway?.tls?.enabled === true
        ? await loadGatewayTlsModule().then(({ loadGatewayTlsRuntime }) => loadGatewayTlsRuntime(cfg.gateway?.tls))
        : undefined;
    const probePass = await (0, progress_js_1.withProgress)({
        label: "Inspecting gateways…",
        indeterminate: true,
        enabled: opts.json !== true,
    }, async () => await (0, probe_run_js_1.runGatewayStatusProbePass)({
        cfg,
        opts,
        overallTimeoutMs,
        discoveryTimeoutMs,
        wideAreaDomain,
        baseTargets,
        remotePort,
        sshTarget,
        sshIdentity,
        loadSshTunnelModule,
        localTlsFingerprint: localTlsRuntime?.enabled
            ? localTlsRuntime.fingerprintSha256
            : undefined,
    }));
    const warnings = (0, output_js_1.buildGatewayStatusWarnings)({
        probed: probePass.probed,
        sshTarget: probePass.sshTarget,
        sshTunnelStarted: probePass.sshTunnelStarted,
        sshTunnelError: probePass.sshTunnelError,
        localTlsLoadError: localTlsRuntime && !localTlsRuntime.enabled && localTlsRuntime.required
            ? (localTlsRuntime.error ?? "gateway tls is enabled but local TLS runtime could not load")
            : null,
    });
    const primary = (0, output_js_1.pickPrimaryProbedTarget)(probePass.probed);
    if (opts.json) {
        (0, output_js_1.writeGatewayStatusJson)({
            runtime,
            startedAt,
            overallTimeoutMs,
            discoveryTimeoutMs,
            network,
            discovery: probePass.discovery,
            probed: probePass.probed,
            warnings,
            primaryTargetId: primary?.target.id ?? null,
        });
        return;
    }
    (0, output_js_1.writeGatewayStatusText)({
        runtime,
        rich,
        overallTimeoutMs,
        wideAreaDomain,
        discovery: probePass.discovery,
        probed: probePass.probed,
        warnings,
    });
}
