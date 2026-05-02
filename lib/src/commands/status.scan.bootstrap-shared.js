"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildColdStartUpdateResult = buildColdStartUpdateResult;
exports.buildColdStartAgentLocalStatuses = buildColdStartAgentLocalStatuses;
exports.buildColdStartStatusSummary = buildColdStartStatusSummary;
exports.shouldSkipStatusScanNetworkChecks = shouldSkipStatusScanNetworkChecks;
exports.createStatusScanCoreBootstrap = createStatusScanCoreBootstrap;
exports.createStatusScanBootstrap = createStatusScanBootstrap;
const exec_js_1 = require("../process/exec.js");
const task_registry_audit_shared_js_1 = require("../tasks/task-registry.audit.shared.js");
const task_registry_summary_js_1 = require("../tasks/task-registry.summary.js");
const status_scan_shared_js_1 = require("./status.scan.shared.js");
function buildColdStartUpdateResult() {
    return {
        root: null,
        installKind: "unknown",
        packageManager: "unknown",
    };
}
function buildColdStartAgentLocalStatuses() {
    return {
        defaultId: "main",
        agents: [],
        totalSessions: 0,
        bootstrapPendingCount: 0,
    };
}
function buildColdStartStatusSummary() {
    return {
        runtimeVersion: null,
        heartbeat: {
            defaultAgentId: "main",
            agents: [],
        },
        channelSummary: [],
        queuedSystemEvents: [],
        tasks: (0, task_registry_summary_js_1.createEmptyTaskRegistrySummary)(),
        taskAudit: (0, task_registry_audit_shared_js_1.createEmptyTaskAuditSummary)(),
        sessions: {
            paths: [],
            count: 0,
            defaults: { model: null, contextTokens: null },
            recent: [],
            byAgent: [],
        },
    };
}
function shouldSkipStatusScanNetworkChecks(params) {
    return params.coldStart && !params.hasConfiguredChannels && params.all !== true;
}
async function createStatusScanCoreBootstrap(params) {
    const tailscaleMode = params.cfg.gateway?.tailscale?.mode ?? "off";
    const skipColdStartNetworkChecks = shouldSkipStatusScanNetworkChecks({
        coldStart: params.coldStart,
        hasConfiguredChannels: params.hasConfiguredChannels,
        all: params.opts.all,
    });
    const updateTimeoutMs = params.opts.all ? 6500 : 2500;
    const tailscaleDnsPromise = tailscaleMode === "off"
        ? Promise.resolve(null)
        : params
            .getTailnetHostname((cmd, args) => (0, exec_js_1.runExec)(cmd, args, { timeoutMs: 1200, maxBuffer: 200000 }))
            .catch(() => null);
    const updatePromise = skipColdStartNetworkChecks
        ? Promise.resolve(buildColdStartUpdateResult())
        : params.getUpdateCheckResult({
            timeoutMs: updateTimeoutMs,
            fetchGit: true,
            includeRegistry: true,
        });
    const agentStatusPromise = skipColdStartNetworkChecks
        ? Promise.resolve(buildColdStartAgentLocalStatuses())
        : params.getAgentLocalStatuses(params.cfg);
    const gatewayProbePromise = (0, status_scan_shared_js_1.resolveGatewayProbeSnapshot)({
        cfg: params.cfg,
        opts: {
            ...params.opts,
            ...(skipColdStartNetworkChecks ? { skipProbe: true } : {}),
        },
    });
    return {
        tailscaleMode,
        tailscaleDnsPromise,
        updatePromise,
        agentStatusPromise,
        gatewayProbePromise,
        skipColdStartNetworkChecks,
        resolveTailscaleHttpsUrl: async () => (0, status_scan_shared_js_1.buildTailscaleHttpsUrl)({
            tailscaleMode,
            tailscaleDns: await tailscaleDnsPromise,
            controlUiBasePath: params.cfg.gateway?.controlUi?.basePath,
        }),
    };
}
async function createStatusScanBootstrap(params) {
    const core = await createStatusScanCoreBootstrap({
        coldStart: params.coldStart,
        cfg: params.cfg,
        hasConfiguredChannels: params.hasConfiguredChannels,
        opts: params.opts,
        getTailnetHostname: params.getTailnetHostname,
        getUpdateCheckResult: params.getUpdateCheckResult,
        getAgentLocalStatuses: params.getAgentLocalStatuses,
    });
    const summaryPromise = core.skipColdStartNetworkChecks
        ? Promise.resolve(buildColdStartStatusSummary())
        : params.getStatusSummary({
            config: params.cfg,
            sourceConfig: params.sourceConfig,
        });
    return {
        ...core,
        summaryPromise,
    };
}
