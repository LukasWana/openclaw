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
exports.gatherDaemonStatus = gatherDaemonStatus;
exports.renderPortDiagnosticsForCli = renderPortDiagnosticsForCli;
exports.resolvePortListeningAddresses = resolvePortListeningAddresses;
const config_js_1 = require("../../config/config.js");
const diagnostics_js_1 = require("../../daemon/diagnostics.js");
const service_js_1 = require("../../daemon/service.js");
const credentials_js_1 = require("../../gateway/credentials.js");
const network_discovery_display_js_1 = require("../../infra/network-discovery-display.js");
const parse_finite_number_js_1 = require("../../infra/parse-finite-number.js");
const ports_js_1 = require("../../infra/ports.js");
const log_file_path_js_1 = require("../../logging/log-file-path.js");
const shared_js_1 = require("./shared.js");
let gatewayProbeAuthModulePromise;
let daemonInspectModulePromise;
let serviceAuditModulePromise;
let gatewayTlsModulePromise;
let daemonProbeModulePromise;
let restartHealthModulePromise;
function loadGatewayProbeAuthModule() {
    gatewayProbeAuthModulePromise ?? (gatewayProbeAuthModulePromise = Promise.resolve().then(() => __importStar(require("../../gateway/probe-auth.js"))));
    return gatewayProbeAuthModulePromise;
}
function loadDaemonInspectModule() {
    daemonInspectModulePromise ?? (daemonInspectModulePromise = Promise.resolve().then(() => __importStar(require("../../daemon/inspect.js"))));
    return daemonInspectModulePromise;
}
function loadServiceAuditModule() {
    serviceAuditModulePromise ?? (serviceAuditModulePromise = Promise.resolve().then(() => __importStar(require("../../daemon/service-audit.js"))));
    return serviceAuditModulePromise;
}
function loadGatewayTlsModule() {
    gatewayTlsModulePromise ?? (gatewayTlsModulePromise = Promise.resolve().then(() => __importStar(require("../../infra/tls/gateway.js"))));
    return gatewayTlsModulePromise;
}
function loadDaemonProbeModule() {
    daemonProbeModulePromise ?? (daemonProbeModulePromise = Promise.resolve().then(() => __importStar(require("./probe.js"))));
    return daemonProbeModulePromise;
}
function loadRestartHealthModule() {
    restartHealthModulePromise ?? (restartHealthModulePromise = Promise.resolve().then(() => __importStar(require("./restart-health.js"))));
    return restartHealthModulePromise;
}
function resolveSnapshotRuntimeConfig(snapshot) {
    if (!snapshot?.valid || !snapshot.runtimeConfig) {
        return null;
    }
    return snapshot.runtimeConfig;
}
function appendProbeNote(existing, extra) {
    const values = [existing, extra].filter((value) => Boolean(value?.trim()));
    if (values.length === 0) {
        return undefined;
    }
    return [...new Set(values)].join(" ");
}
function shouldReportPortUsage(status, rpcOk) {
    if (status !== "busy") {
        return false;
    }
    if (rpcOk === true) {
        return false;
    }
    return true;
}
async function loadDaemonConfigContext(serviceEnv) {
    const mergedDaemonEnv = {
        ...process.env,
        ...(serviceEnv ?? undefined),
    };
    const cliConfigPath = (0, config_js_1.resolveConfigPath)(process.env, (0, config_js_1.resolveStateDir)(process.env));
    const daemonConfigPath = (0, config_js_1.resolveConfigPath)(mergedDaemonEnv, (0, config_js_1.resolveStateDir)(mergedDaemonEnv));
    const cliIO = (0, config_js_1.createConfigIO)({ env: process.env, configPath: cliConfigPath });
    const sharesDaemonConfigContext = !serviceEnv && cliConfigPath === daemonConfigPath;
    const daemonIO = sharesDaemonConfigContext
        ? cliIO
        : (0, config_js_1.createConfigIO)({
            env: mergedDaemonEnv,
            configPath: daemonConfigPath,
        });
    const cliSnapshotPromise = cliIO.readConfigFileSnapshot().catch(() => null);
    const daemonSnapshotPromise = sharesDaemonConfigContext
        ? cliSnapshotPromise
        : daemonIO.readConfigFileSnapshot().catch(() => null);
    const [cliSnapshot, daemonSnapshot] = await Promise.all([
        cliSnapshotPromise,
        daemonSnapshotPromise,
    ]);
    const cliCfg = resolveSnapshotRuntimeConfig(cliSnapshot) ?? cliIO.loadConfig();
    const daemonCfg = sharesDaemonConfigContext && cliSnapshot === daemonSnapshot
        ? cliCfg
        : (resolveSnapshotRuntimeConfig(daemonSnapshot) ?? daemonIO.loadConfig());
    const cliConfigSummary = {
        path: cliSnapshot?.path ?? cliConfigPath,
        exists: cliSnapshot?.exists ?? false,
        valid: cliSnapshot?.valid ?? true,
        ...(cliSnapshot?.issues?.length ? { issues: cliSnapshot.issues } : {}),
        controlUi: cliCfg.gateway?.controlUi,
    };
    const daemonConfigSummary = {
        path: daemonSnapshot?.path ?? daemonConfigPath,
        exists: daemonSnapshot?.exists ?? false,
        valid: daemonSnapshot?.valid ?? true,
        ...(daemonSnapshot?.issues?.length ? { issues: daemonSnapshot.issues } : {}),
        controlUi: daemonCfg.gateway?.controlUi,
    };
    return {
        mergedDaemonEnv,
        cliCfg,
        daemonCfg,
        cliConfigSummary,
        daemonConfigSummary,
        configMismatch: cliConfigSummary.path !== daemonConfigSummary.path,
    };
}
async function resolveGatewayStatusSummary(params) {
    const portFromArgs = (0, shared_js_1.parsePortFromArgs)(params.commandProgramArguments);
    const daemonPort = portFromArgs ?? (0, config_js_1.resolveGatewayPort)(params.daemonCfg, params.mergedDaemonEnv);
    const portSource = portFromArgs
        ? "service args"
        : "env/config";
    const bindMode = params.daemonCfg.gateway?.bind ?? "loopback";
    const customBindHost = params.daemonCfg.gateway?.customBindHost;
    const { bindHost, warning: bindHostWarning } = await (0, network_discovery_display_js_1.resolveBestEffortGatewayBindHostForDisplay)({
        bindMode,
        customBindHost,
        warningPrefix: "Status is using fallback network details because interface discovery failed",
    });
    const { tailnetIPv4, warning: tailnetWarning } = (0, network_discovery_display_js_1.inspectBestEffortPrimaryTailnetIPv4)({
        warningPrefix: "Status could not inspect tailnet addresses",
    });
    const probeHost = (0, shared_js_1.pickProbeHostForBind)(bindMode, tailnetIPv4, customBindHost);
    const probeUrlOverride = (0, credentials_js_1.trimToUndefined)(params.rpcUrlOverride) ?? null;
    const scheme = params.daemonCfg.gateway?.tls?.enabled === true ? "wss" : "ws";
    const probeUrl = probeUrlOverride ?? `${scheme}://${probeHost}:${daemonPort}`;
    let probeNote = !probeUrlOverride && bindMode === "lan"
        ? `bind=lan listens on 0.0.0.0 (all interfaces); probing via ${probeHost}.`
        : !probeUrlOverride && bindMode === "loopback"
            ? "Loopback-only gateway; only local clients can connect."
            : undefined;
    probeNote = appendProbeNote(probeNote, bindHostWarning);
    probeNote = appendProbeNote(probeNote, tailnetWarning);
    return {
        gateway: {
            bindMode,
            bindHost,
            customBindHost,
            port: daemonPort,
            portSource,
            probeUrl,
            ...(probeNote ? { probeNote } : {}),
        },
        daemonPort,
        cliPort: (0, config_js_1.resolveGatewayPort)(params.cliCfg, process.env),
        probeUrlOverride,
    };
}
function toPortStatusSummary(diagnostics) {
    if (!diagnostics) {
        return undefined;
    }
    return {
        port: diagnostics.port,
        status: diagnostics.status,
        listeners: diagnostics.listeners,
        hints: diagnostics.hints,
    };
}
async function inspectDaemonPortStatuses(params) {
    const [portDiagnostics, portCliDiagnostics] = await Promise.all([
        (0, ports_js_1.inspectPortUsage)(params.daemonPort).catch(() => null),
        params.cliPort !== params.daemonPort
            ? (0, ports_js_1.inspectPortUsage)(params.cliPort).catch(() => null)
            : null,
    ]);
    return {
        portStatus: toPortStatusSummary(portDiagnostics),
        portCliStatus: toPortStatusSummary(portCliDiagnostics),
    };
}
async function gatherDaemonStatus(opts) {
    const service = (0, service_js_1.resolveGatewayService)();
    const command = await service.readCommand(process.env).catch(() => null);
    const serviceEnv = command?.environment
        ? {
            ...process.env,
            ...command.environment,
        }
        : process.env;
    const [loaded, runtime] = await Promise.all([
        service.isLoaded({ env: serviceEnv }).catch(() => false),
        service.readRuntime(serviceEnv).catch((err) => ({ status: "unknown", detail: String(err) })),
    ]);
    const configAudit = command
        ? await loadServiceAuditModule().then(({ auditGatewayServiceConfig }) => auditGatewayServiceConfig({
            env: process.env,
            command,
        }))
        : { ok: true, issues: [] };
    const { mergedDaemonEnv, cliCfg, daemonCfg, cliConfigSummary, daemonConfigSummary, configMismatch, } = await loadDaemonConfigContext(command?.environment);
    const { gateway, daemonPort, cliPort, probeUrlOverride } = await resolveGatewayStatusSummary({
        cliCfg,
        daemonCfg,
        mergedDaemonEnv,
        commandProgramArguments: command?.programArguments,
        rpcUrlOverride: opts.rpc.url,
    });
    const { portStatus, portCliStatus } = await inspectDaemonPortStatuses({
        daemonPort,
        cliPort,
    });
    const extraServices = opts.deep
        ? await loadDaemonInspectModule()
            .then(({ findExtraGatewayServices }) => findExtraGatewayServices(process.env, {
            deep: true,
        }))
            .catch(() => [])
        : [];
    const timeoutMs = (0, parse_finite_number_js_1.parseStrictPositiveInteger)(opts.rpc.timeout ?? "10000") ?? 10000;
    const tlsEnabled = daemonCfg.gateway?.tls?.enabled === true;
    const shouldUseLocalTlsRuntime = opts.probe && !probeUrlOverride && tlsEnabled;
    const tlsRuntime = shouldUseLocalTlsRuntime
        ? await loadGatewayTlsModule().then(({ loadGatewayTlsRuntime }) => loadGatewayTlsRuntime(daemonCfg.gateway?.tls))
        : undefined;
    let daemonProbeAuth;
    let rpcAuthWarning;
    if (opts.probe) {
        const probeMode = daemonCfg.gateway?.mode === "remote" ? "remote" : "local";
        const probeAuthResolution = await loadGatewayProbeAuthModule().then(({ resolveGatewayProbeAuthSafeWithSecretInputs }) => resolveGatewayProbeAuthSafeWithSecretInputs({
            cfg: daemonCfg,
            mode: probeMode,
            env: mergedDaemonEnv,
            explicitAuth: {
                token: opts.rpc.token,
                password: opts.rpc.password,
            },
        }));
        daemonProbeAuth = probeAuthResolution.auth;
        rpcAuthWarning = probeAuthResolution.warning;
    }
    const rpc = opts.probe
        ? await loadDaemonProbeModule().then(({ probeGatewayStatus }) => probeGatewayStatus({
            url: gateway.probeUrl,
            token: daemonProbeAuth?.token,
            password: daemonProbeAuth?.password,
            tlsFingerprint: shouldUseLocalTlsRuntime && tlsRuntime?.enabled
                ? tlsRuntime.fingerprintSha256
                : undefined,
            timeoutMs,
            json: opts.rpc.json,
            requireRpc: opts.requireRpc,
            configPath: daemonConfigSummary.path,
        }))
        : undefined;
    if (rpc?.ok) {
        rpcAuthWarning = undefined;
    }
    const health = opts.probe && loaded
        ? await loadRestartHealthModule()
            .then(({ inspectGatewayRestart }) => inspectGatewayRestart({
            service,
            port: daemonPort,
            env: serviceEnv,
        }))
            .catch(() => undefined)
        : undefined;
    let lastError;
    if (loaded && runtime?.status === "running" && portStatus && portStatus.status !== "busy") {
        lastError = (await (0, diagnostics_js_1.readLastGatewayErrorLine)(mergedDaemonEnv)) ?? undefined;
    }
    return {
        logFile: (0, log_file_path_js_1.resolveConfiguredLogFilePath)(cliCfg),
        service: {
            label: service.label,
            loaded,
            loadedText: service.loadedText,
            notLoadedText: service.notLoadedText,
            command,
            runtime,
            configAudit,
        },
        config: {
            cli: cliConfigSummary,
            daemon: daemonConfigSummary,
            ...(configMismatch ? { mismatch: true } : {}),
        },
        gateway,
        port: portStatus,
        ...(portCliStatus ? { portCli: portCliStatus } : {}),
        lastError,
        ...(rpc
            ? {
                rpc: {
                    ...rpc,
                    url: gateway.probeUrl,
                    ...(rpcAuthWarning ? { authWarning: rpcAuthWarning } : {}),
                },
            }
            : {}),
        ...(health
            ? {
                health: {
                    healthy: health.healthy,
                    staleGatewayPids: health.staleGatewayPids,
                },
            }
            : {}),
        extraServices,
    };
}
function renderPortDiagnosticsForCli(status, rpcOk) {
    if (!status.port || !shouldReportPortUsage(status.port.status, rpcOk)) {
        return [];
    }
    return (0, ports_js_1.formatPortDiagnostics)({
        port: status.port.port,
        status: status.port.status,
        listeners: status.port.listeners,
        hints: status.port.hints,
    });
}
function resolvePortListeningAddresses(status) {
    const addrs = Array.from(new Set(status.port?.listeners
        ?.map((l) => (l.address ? (0, shared_js_1.normalizeListenerAddress)(l.address) : ""))
        .filter((v) => Boolean(v)) ?? []));
    return addrs;
}
