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
exports.collectStatusScanOverview = collectStatusScanOverview;
exports.resolveStatusSummaryFromOverview = resolveStatusSummaryFromOverview;
const config_presence_js_1 = require("../channels/config-presence.js");
const os_summary_js_1 = require("../infra/os-summary.js");
const status_scan_bootstrap_shared_js_1 = require("./status.scan.bootstrap-shared.js");
const status_scan_config_shared_js_1 = require("./status.scan.config-shared.js");
let statusScanDepsRuntimeModulePromise;
let statusAgentLocalModulePromise;
let statusUpdateModulePromise;
let statusScanRuntimeModulePromise;
let gatewayCallModulePromise;
let statusSummaryModulePromise;
let configModulePromise;
let commandConfigResolutionModulePromise;
let commandSecretTargetsModulePromise;
function loadStatusScanDepsRuntimeModule() {
    statusScanDepsRuntimeModulePromise ?? (statusScanDepsRuntimeModulePromise = Promise.resolve().then(() => __importStar(require("./status.scan.deps.runtime.js"))));
    return statusScanDepsRuntimeModulePromise;
}
function loadStatusAgentLocalModule() {
    statusAgentLocalModulePromise ?? (statusAgentLocalModulePromise = Promise.resolve().then(() => __importStar(require("./status.agent-local.js"))));
    return statusAgentLocalModulePromise;
}
function loadStatusUpdateModule() {
    statusUpdateModulePromise ?? (statusUpdateModulePromise = Promise.resolve().then(() => __importStar(require("./status.update.js"))));
    return statusUpdateModulePromise;
}
function loadStatusScanRuntimeModule() {
    statusScanRuntimeModulePromise ?? (statusScanRuntimeModulePromise = Promise.resolve().then(() => __importStar(require("./status.scan.runtime.js"))));
    return statusScanRuntimeModulePromise;
}
function loadGatewayCallModule() {
    gatewayCallModulePromise ?? (gatewayCallModulePromise = Promise.resolve().then(() => __importStar(require("../gateway/call.js"))));
    return gatewayCallModulePromise;
}
function loadStatusSummaryModule() {
    statusSummaryModulePromise ?? (statusSummaryModulePromise = Promise.resolve().then(() => __importStar(require("./status.summary.js"))));
    return statusSummaryModulePromise;
}
function loadConfigModule() {
    configModulePromise ?? (configModulePromise = Promise.resolve().then(() => __importStar(require("../config/config.js"))));
    return configModulePromise;
}
function loadCommandConfigResolutionModule() {
    commandConfigResolutionModulePromise ?? (commandConfigResolutionModulePromise = Promise.resolve().then(() => __importStar(require("../cli/command-config-resolution.js"))));
    return commandConfigResolutionModulePromise;
}
function loadCommandSecretTargetsModule() {
    commandSecretTargetsModulePromise ?? (commandSecretTargetsModulePromise = Promise.resolve().then(() => __importStar(require("../cli/command-secret-targets.js"))));
    return commandSecretTargetsModulePromise;
}
async function resolveStatusChannelsStatus(params) {
    if (!params.gatewayReachable) {
        return null;
    }
    const { callGateway } = await loadGatewayCallModule();
    return await callGateway({
        config: params.cfg,
        method: "channels.status",
        params: {
            probe: false,
            timeoutMs: Math.min(8000, params.opts.timeoutMs ?? 10000),
        },
        timeoutMs: Math.min(params.opts.all ? 5000 : 2500, params.opts.timeoutMs ?? 10000),
        ...(params.useGatewayCallOverrides === true ? (params.gatewayCallOverrides ?? {}) : {}),
    }).catch(() => null);
}
async function collectStatusScanOverview(params) {
    if (params.labels?.loadingConfig) {
        params.progress?.setLabel(params.labels.loadingConfig);
    }
    const { coldStart, sourceConfig, resolvedConfig: cfg, secretDiagnostics, } = await (0, status_scan_config_shared_js_1.loadStatusScanCommandConfig)({
        commandName: params.commandName,
        allowMissingConfigFastPath: params.allowMissingConfigFastPath,
        readBestEffortConfig: async () => (await loadConfigModule()).readBestEffortConfig(),
        resolveConfig: async (loadedConfig) => await (await loadCommandConfigResolutionModule()).resolveCommandConfigWithSecrets({
            config: loadedConfig,
            commandName: params.commandName,
            targetIds: (await loadCommandSecretTargetsModule()).getStatusCommandSecretTargetIds(),
            mode: "read_only_status",
            ...(params.runtime ? { runtime: params.runtime } : {}),
        }),
    });
    params.progress?.tick();
    const hasConfiguredChannels = params.resolveHasConfiguredChannels
        ? params.resolveHasConfiguredChannels(cfg)
        : (0, config_presence_js_1.hasPotentialConfiguredChannels)(cfg);
    const osSummary = (0, os_summary_js_1.resolveOsSummary)();
    const bootstrap = await (0, status_scan_bootstrap_shared_js_1.createStatusScanCoreBootstrap)({
        coldStart,
        cfg,
        hasConfiguredChannels,
        opts: params.opts,
        getTailnetHostname: async (runner) => await loadStatusScanDepsRuntimeModule().then(({ getTailnetHostname }) => getTailnetHostname(runner)),
        getUpdateCheckResult: async (updateParams) => await loadStatusUpdateModule().then(({ getUpdateCheckResult }) => getUpdateCheckResult(updateParams)),
        getAgentLocalStatuses: async (bootstrapCfg) => await loadStatusAgentLocalModule().then(({ getAgentLocalStatuses }) => getAgentLocalStatuses(bootstrapCfg)),
    });
    if (params.labels?.checkingTailscale) {
        params.progress?.setLabel(params.labels.checkingTailscale);
    }
    const tailscaleDns = await bootstrap.tailscaleDnsPromise;
    params.progress?.tick();
    if (params.labels?.checkingForUpdates) {
        params.progress?.setLabel(params.labels.checkingForUpdates);
    }
    const update = await bootstrap.updatePromise;
    params.progress?.tick();
    if (params.labels?.resolvingAgents) {
        params.progress?.setLabel(params.labels.resolvingAgents);
    }
    const agentStatus = await bootstrap.agentStatusPromise;
    params.progress?.tick();
    if (params.labels?.probingGateway) {
        params.progress?.setLabel(params.labels.probingGateway);
    }
    const gatewaySnapshot = await bootstrap.gatewayProbePromise;
    params.progress?.tick();
    const tailscaleHttpsUrl = await bootstrap.resolveTailscaleHttpsUrl();
    const includeChannelsData = params.includeChannelsData !== false;
    const { channelsStatus, channelIssues, channels } = includeChannelsData
        ? await (async () => {
            if (params.labels?.queryingChannelStatus) {
                params.progress?.setLabel(params.labels.queryingChannelStatus);
            }
            const channelsStatus = await resolveStatusChannelsStatus({
                cfg,
                gatewayReachable: gatewaySnapshot.gatewayReachable,
                opts: params.opts,
                gatewayCallOverrides: gatewaySnapshot.gatewayCallOverrides,
                useGatewayCallOverrides: params.useGatewayCallOverridesForChannelsStatus,
            });
            params.progress?.tick();
            const { collectChannelStatusIssues, buildChannelsTable } = await loadStatusScanRuntimeModule().then(({ statusScanRuntime }) => statusScanRuntime);
            const channelIssues = channelsStatus ? collectChannelStatusIssues(channelsStatus) : [];
            if (params.labels?.summarizingChannels) {
                params.progress?.setLabel(params.labels.summarizingChannels);
            }
            const channels = await buildChannelsTable(cfg, {
                showSecrets: params.showSecrets,
                sourceConfig,
            });
            params.progress?.tick();
            return { channelsStatus, channelIssues, channels };
        })()
        : {
            channelsStatus: null,
            channelIssues: [],
            channels: { rows: [], details: [] },
        };
    return {
        coldStart,
        hasConfiguredChannels,
        skipColdStartNetworkChecks: bootstrap.skipColdStartNetworkChecks,
        cfg,
        sourceConfig,
        secretDiagnostics,
        osSummary,
        tailscaleMode: bootstrap.tailscaleMode,
        tailscaleDns,
        tailscaleHttpsUrl,
        update,
        gatewaySnapshot,
        channelsStatus,
        channelIssues,
        channels,
        agentStatus,
    };
}
async function resolveStatusSummaryFromOverview(params) {
    if (params.overview.skipColdStartNetworkChecks) {
        return (0, status_scan_bootstrap_shared_js_1.buildColdStartStatusSummary)();
    }
    return await loadStatusSummaryModule().then(({ getStatusSummary }) => getStatusSummary({
        config: params.overview.cfg,
        sourceConfig: params.overview.sourceConfig,
    }));
}
