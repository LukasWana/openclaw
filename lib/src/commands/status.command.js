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
exports.resolvePairingRecoveryContext = resolvePairingRecoveryContext;
exports.statusCommand = statusCommand;
const progress_js_1 = require("../cli/progress.js");
const status_json_command_ts_1 = require("./status-json-command.ts");
const status_overview_surface_ts_1 = require("./status-overview-surface.ts");
const status_runtime_shared_ts_1 = require("./status-runtime-shared.ts");
const status_command_report_data_ts_1 = require("./status.command-report-data.ts");
const status_command_report_ts_1 = require("./status.command-report.ts");
const status_gateway_connection_ts_1 = require("./status.gateway-connection.ts");
let statusScanModulePromise;
let statusScanFastJsonModulePromise;
let statusAllModulePromise;
let statusCommandTextRuntimePromise;
let statusGatewayConnectionRuntimePromise;
let statusNodeModeModulePromise;
function loadStatusScanModule() {
    statusScanModulePromise ?? (statusScanModulePromise = Promise.resolve().then(() => __importStar(require("./status.scan.js"))));
    return statusScanModulePromise;
}
function loadStatusScanFastJsonModule() {
    statusScanFastJsonModulePromise ?? (statusScanFastJsonModulePromise = Promise.resolve().then(() => __importStar(require("./status.scan.fast-json.js"))));
    return statusScanFastJsonModulePromise;
}
function loadStatusAllModule() {
    statusAllModulePromise ?? (statusAllModulePromise = Promise.resolve().then(() => __importStar(require("./status-all.js"))));
    return statusAllModulePromise;
}
function loadStatusCommandTextRuntime() {
    statusCommandTextRuntimePromise ?? (statusCommandTextRuntimePromise = Promise.resolve().then(() => __importStar(require("./status.command.text-runtime.js"))));
    return statusCommandTextRuntimePromise;
}
function loadStatusGatewayConnectionRuntime() {
    statusGatewayConnectionRuntimePromise ?? (statusGatewayConnectionRuntimePromise = Promise.resolve().then(() => __importStar(require("./status.gateway-connection.runtime.js"))));
    return statusGatewayConnectionRuntimePromise;
}
function loadStatusNodeModeModule() {
    statusNodeModeModulePromise ?? (statusNodeModeModulePromise = Promise.resolve().then(() => __importStar(require("./status.node-mode.js"))));
    return statusNodeModeModulePromise;
}
function resolvePairingRecoveryContext(params) {
    const sanitizeRequestId = (value) => {
        const trimmed = value.trim();
        if (!trimmed) {
            return null;
        }
        // Keep CLI guidance injection-safe: allow only compact id characters.
        if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(trimmed)) {
            return null;
        }
        return trimmed;
    };
    const source = [params.error, params.closeReason]
        .filter((part) => typeof part === "string" && part.trim().length > 0)
        .join(" ");
    if (!source || !/pairing required/i.test(source)) {
        return null;
    }
    const requestIdMatch = source.match(/requestId:\s*([^\s)]+)/i);
    const requestId = requestIdMatch && requestIdMatch[1] ? sanitizeRequestId(requestIdMatch[1]) : null;
    return { requestId: requestId || null };
}
async function statusCommand(opts, runtime) {
    if (opts.all && !opts.json) {
        await loadStatusAllModule().then(({ statusAllCommand }) => statusAllCommand(runtime, { timeoutMs: opts.timeoutMs }));
        return;
    }
    if (opts.json) {
        await (0, status_json_command_ts_1.runStatusJsonCommand)({
            opts,
            runtime,
            includeSecurityAudit: opts.all === true,
            includePluginCompatibility: true,
            suppressHealthErrors: true,
            scanStatusJsonFast: async (scanOpts, runtimeForScan) => await loadStatusScanFastJsonModule().then(({ scanStatusJsonFast }) => scanStatusJsonFast(scanOpts, runtimeForScan)),
        });
        return;
    }
    const scan = await loadStatusScanModule().then(({ scanStatus }) => scanStatus({ json: false, timeoutMs: opts.timeoutMs, all: opts.all }, runtime));
    const { cfg, osSummary, tailscaleMode, tailscaleDns, tailscaleHttpsUrl, update, gatewayConnection, remoteUrlMissing, gatewayMode, gatewayProbeAuth, gatewayProbeAuthWarning, gatewayProbe, gatewayReachable, gatewaySelf, channelIssues, agentStatus, channels, summary, secretDiagnostics, memory, memoryPlugin, pluginCompatibility, } = scan;
    const { securityAudit, usage, health, lastHeartbeat, gatewayService: daemon, nodeService: nodeDaemon, } = await (0, status_runtime_shared_ts_1.resolveStatusRuntimeSnapshot)({
        config: scan.cfg,
        sourceConfig: scan.sourceConfig,
        timeoutMs: opts.timeoutMs,
        usage: opts.usage,
        deep: opts.deep,
        gatewayReachable,
        includeSecurityAudit: true,
        resolveSecurityAudit: async (input) => await (0, progress_js_1.withProgress)({
            label: "Running security audit…",
            indeterminate: true,
            enabled: true,
        }, async () => await (0, status_runtime_shared_ts_1.resolveStatusSecurityAudit)(input)),
        resolveUsage: async (timeoutMs) => await (0, progress_js_1.withProgress)({
            label: "Fetching usage snapshot…",
            indeterminate: true,
            enabled: opts.json !== true,
        }, async () => await (0, status_runtime_shared_ts_1.resolveStatusUsageSummary)(timeoutMs)),
        resolveHealth: async (input) => await (0, progress_js_1.withProgress)({
            label: "Checking gateway health…",
            indeterminate: true,
            enabled: opts.json !== true,
        }, async () => await (0, status_runtime_shared_ts_1.resolveStatusGatewayHealth)(input)),
    });
    const rich = true;
    const { buildStatusUpdateSurface, formatCliCommand, formatHealthChannelLines, formatKTokens, formatPromptCacheCompact, formatPluginCompatibilityNotice, formatTimeAgo, formatTokensCompact, formatUpdateAvailableHint, getTerminalTableWidth, info, renderTable, resolveMemoryCacheSummary, resolveMemoryFtsState, resolveMemoryVectorState, shortenText, theme, } = await loadStatusCommandTextRuntime();
    const muted = (value) => (rich ? theme.muted(value) : value);
    const ok = (value) => (rich ? theme.success(value) : value);
    const warn = (value) => (rich ? theme.warn(value) : value);
    const updateSurface = buildStatusUpdateSurface({
        updateConfigChannel: cfg.update?.channel,
        update,
    });
    if (opts.verbose) {
        const { buildGatewayConnectionDetails } = await loadStatusGatewayConnectionRuntime();
        const details = buildGatewayConnectionDetails({ config: scan.cfg });
        (0, status_gateway_connection_ts_1.logGatewayConnectionDetails)({
            runtime,
            info,
            message: details.message,
            trailingBlankLine: true,
        });
    }
    const tableWidth = getTerminalTableWidth();
    if (secretDiagnostics.length > 0) {
        runtime.log(theme.warn("Secret diagnostics:"));
        for (const entry of secretDiagnostics) {
            runtime.log(`- ${entry}`);
        }
        runtime.log("");
    }
    const nodeOnlyGateway = await loadStatusNodeModeModule().then(({ resolveNodeOnlyGatewayInfo }) => resolveNodeOnlyGatewayInfo({
        daemon,
        node: nodeDaemon,
    }));
    const pairingRecovery = resolvePairingRecoveryContext({
        error: gatewayProbe?.error ?? null,
        closeReason: gatewayProbe?.close?.reason ?? null,
    });
    const usageLines = usage
        ? await (0, status_runtime_shared_ts_1.loadStatusProviderUsageModule)().then(({ formatUsageReportLines }) => formatUsageReportLines(usage))
        : undefined;
    const overviewSurface = (0, status_overview_surface_ts_1.buildStatusOverviewSurfaceFromScan)({
        scan: {
            cfg,
            update,
            tailscaleMode,
            tailscaleDns,
            tailscaleHttpsUrl,
            gatewayMode,
            remoteUrlMissing,
            gatewayConnection,
            gatewayReachable,
            gatewayProbe,
            gatewayProbeAuth,
            gatewayProbeAuthWarning,
            gatewaySelf,
        },
        gatewayService: daemon,
        nodeService: nodeDaemon,
        nodeOnlyGateway,
    });
    const lines = await (0, status_command_report_ts_1.buildStatusCommandReportLines)(await (0, status_command_report_data_ts_1.buildStatusCommandReportData)({
        opts,
        surface: overviewSurface,
        osSummary,
        summary,
        securityAudit,
        health,
        usageLines,
        lastHeartbeat,
        agentStatus,
        channels,
        channelIssues,
        memory,
        memoryPlugin,
        pluginCompatibility,
        pairingRecovery,
        tableWidth,
        ok,
        warn,
        muted,
        shortenText,
        formatCliCommand,
        formatTimeAgo,
        formatKTokens,
        formatTokensCompact,
        formatPromptCacheCompact,
        formatHealthChannelLines,
        formatPluginCompatibilityNotice,
        formatUpdateAvailableHint,
        resolveMemoryVectorState,
        resolveMemoryFtsState,
        resolveMemoryCacheSummary,
        accentDim: theme.accentDim,
        theme,
        renderTable,
        updateValue: updateSurface.updateAvailable
            ? warn(`available · ${updateSurface.updateLine}`)
            : updateSurface.updateLine,
    }));
    for (const line of lines) {
        runtime.log(line);
    }
}
