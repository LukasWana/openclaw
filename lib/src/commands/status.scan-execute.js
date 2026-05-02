"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeStatusScanFromOverview = executeStatusScanFromOverview;
const status_scan_overview_ts_1 = require("./status.scan-overview.ts");
const status_scan_result_ts_1 = require("./status.scan-result.ts");
const status_scan_shared_js_1 = require("./status.scan.shared.js");
async function executeStatusScanFromOverview(params) {
    const memoryPlugin = (0, status_scan_shared_js_1.resolveMemoryPluginStatus)(params.overview.cfg);
    const [memory, summary] = await Promise.all([
        params.resolveMemory({
            cfg: params.overview.cfg,
            agentStatus: params.overview.agentStatus,
            memoryPlugin,
            ...(params.runtime ? { runtime: params.runtime } : {}),
        }),
        (0, status_scan_overview_ts_1.resolveStatusSummaryFromOverview)({ overview: params.overview }),
    ]);
    return (0, status_scan_result_ts_1.buildStatusScanResult)({
        cfg: params.overview.cfg,
        sourceConfig: params.overview.sourceConfig,
        secretDiagnostics: params.overview.secretDiagnostics,
        osSummary: params.overview.osSummary,
        tailscaleMode: params.overview.tailscaleMode,
        tailscaleDns: params.overview.tailscaleDns,
        tailscaleHttpsUrl: params.overview.tailscaleHttpsUrl,
        update: params.overview.update,
        gatewaySnapshot: params.overview.gatewaySnapshot,
        channelIssues: params.channelIssues,
        agentStatus: params.overview.agentStatus,
        channels: params.channels,
        summary,
        memory,
        memoryPlugin,
        pluginCompatibility: params.pluginCompatibility,
    });
}
