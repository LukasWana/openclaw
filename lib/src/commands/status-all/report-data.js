"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusAllReportData = buildStatusAllReportData;
const exec_defaults_js_1 = require("../../agents/exec-defaults.js");
const skills_status_js_1 = require("../../agents/skills-status.js");
const config_js_1 = require("../../config/config.js");
const diagnostics_js_1 = require("../../daemon/diagnostics.js");
const ports_js_1 = require("../../infra/ports.js");
const restart_sentinel_js_1 = require("../../infra/restart-sentinel.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const status_js_1 = require("../../plugins/status.js");
const status_overview_rows_ts_1 = require("../status-overview-rows.ts");
const status_overview_surface_ts_1 = require("../status-overview-surface.ts");
const status_runtime_shared_ts_1 = require("../status-runtime-shared.ts");
const status_gateway_connection_ts_1 = require("../status.gateway-connection.ts");
function resolveStatusAllConfigPath(path) {
    const trimmed = path?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : "(unknown config path)";
}
async function resolveStatusAllLocalDiagnosis(params) {
    const { overview } = params;
    const snap = await (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const configPath = resolveStatusAllConfigPath(snap?.path);
    const health = params.nodeOnlyGateway
        ? undefined
        : await (0, status_runtime_shared_ts_1.resolveStatusGatewayHealthSafe)({
            config: overview.cfg,
            timeoutMs: Math.min(8000, params.timeoutMs ?? 10000),
            gatewayReachable: params.gatewayReachable,
            gatewayProbeError: params.gatewayProbe?.error ?? null,
            ...(params.gatewayCallOverrides ? { callOverrides: params.gatewayCallOverrides } : {}),
        });
    params.progress.setLabel("Checking local state…");
    const sentinel = await (0, restart_sentinel_js_1.readRestartSentinel)().catch(() => null);
    const lastErr = await (0, diagnostics_js_1.readLastGatewayErrorLine)(process.env).catch(() => null);
    const port = (0, config_js_1.resolveGatewayPort)(overview.cfg);
    const portUsage = await (0, ports_js_1.inspectPortUsage)(port).catch(() => null);
    params.progress.tick();
    const defaultWorkspace = overview.agentStatus.agents.find((a) => a.id === overview.agentStatus.defaultId)
        ?.workspaceDir ??
        overview.agentStatus.agents[0]?.workspaceDir ??
        null;
    const skillStatus = defaultWorkspace != null
        ? (() => {
            try {
                return (0, skills_status_js_1.buildWorkspaceSkillStatus)(defaultWorkspace, {
                    config: overview.cfg,
                    eligibility: {
                        remote: (0, skills_remote_js_1.getRemoteSkillEligibility)({
                            advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
                                cfg: overview.cfg,
                                agentId: overview.agentStatus.defaultId,
                            }),
                        }),
                    },
                });
            }
            catch {
                return null;
            }
        })()
        : null;
    const pluginCompatibility = (0, status_js_1.buildPluginCompatibilityNotices)({ config: overview.cfg });
    return {
        configPath,
        health,
        diagnosis: {
            snap,
            remoteUrlMissing: overview.gatewaySnapshot.remoteUrlMissing,
            secretDiagnostics: overview.secretDiagnostics,
            sentinel,
            lastErr,
            port,
            portUsage,
            tailscaleMode: overview.tailscaleMode,
            tailscale: {
                backendState: null,
                dnsName: overview.tailscaleDns,
                ips: [],
                error: null,
            },
            tailscaleHttpsUrl: overview.tailscaleHttpsUrl,
            skillStatus,
            pluginCompatibility,
            channelsStatus: overview.channelsStatus,
            channelIssues: overview.channelIssues,
            gatewayReachable: params.gatewayReachable,
            health,
            nodeOnlyGateway: params.nodeOnlyGateway,
        },
    };
}
async function buildStatusAllReportData(params) {
    const gatewaySnapshot = params.overview.gatewaySnapshot;
    const { configPath, health, diagnosis } = await resolveStatusAllLocalDiagnosis({
        overview: params.overview,
        progress: params.progress,
        gatewayReachable: gatewaySnapshot.gatewayReachable,
        gatewayProbe: gatewaySnapshot.gatewayProbe,
        gatewayCallOverrides: gatewaySnapshot.gatewayCallOverrides,
        nodeOnlyGateway: params.nodeOnlyGateway,
        timeoutMs: params.timeoutMs,
    });
    const overviewSurface = (0, status_overview_surface_ts_1.buildStatusOverviewSurfaceFromOverview)({
        overview: params.overview,
        gatewayService: params.daemon,
        nodeService: params.nodeService,
        nodeOnlyGateway: params.nodeOnlyGateway,
    });
    const overviewRows = (0, status_overview_rows_ts_1.buildStatusAllOverviewRows)({
        surface: overviewSurface,
        osLabel: params.overview.osSummary.label,
        configPath,
        secretDiagnosticsCount: params.overview.secretDiagnostics.length,
        agentStatus: params.overview.agentStatus,
        tailscaleBackendState: diagnosis.tailscale.backendState,
    });
    return {
        overviewRows,
        channels: params.overview.channels,
        channelIssues: params.overview.channelIssues.map((issue) => ({
            channel: issue.channel,
            message: issue.message,
        })),
        agentStatus: params.overview.agentStatus,
        connectionDetailsForReport: (0, status_gateway_connection_ts_1.resolveStatusAllConnectionDetails)({
            nodeOnlyGateway: params.nodeOnlyGateway,
            remoteUrlMissing: gatewaySnapshot.remoteUrlMissing,
            gatewayConnection: gatewaySnapshot.gatewayConnection,
            bindMode: params.overview.cfg.gateway?.bind ?? "loopback",
            configPath,
        }),
        diagnosis: {
            ...diagnosis,
            health,
        },
    };
}
