"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.statusAllCommand = statusAllCommand;
const progress_js_1 = require("../cli/progress.js");
const report_data_js_1 = require("./status-all/report-data.js");
const report_lines_js_1 = require("./status-all/report-lines.js");
const status_runtime_shared_ts_1 = require("./status-runtime-shared.ts");
const status_node_mode_js_1 = require("./status.node-mode.js");
const status_scan_overview_ts_1 = require("./status.scan-overview.ts");
async function statusAllCommand(runtime, opts) {
    await (0, progress_js_1.withProgress)({ label: "Scanning status --all…", total: 11 }, async (progress) => {
        const overview = await (0, status_scan_overview_ts_1.collectStatusScanOverview)({
            commandName: "status --all",
            opts: {
                timeoutMs: opts?.timeoutMs,
            },
            showSecrets: false,
            runtime,
            useGatewayCallOverridesForChannelsStatus: true,
            progress,
            labels: {
                loadingConfig: "Loading config…",
                checkingTailscale: "Checking Tailscale…",
                checkingForUpdates: "Checking for updates…",
                resolvingAgents: "Scanning agents…",
                probingGateway: "Probing gateway…",
                queryingChannelStatus: "Querying gateway…",
                summarizingChannels: "Summarizing channels…",
            },
        });
        progress.setLabel("Checking services…");
        const [daemon, nodeService] = await (0, status_runtime_shared_ts_1.resolveStatusServiceSummaries)();
        const nodeOnlyGateway = await (0, status_node_mode_js_1.resolveNodeOnlyGatewayInfo)({
            daemon,
            node: nodeService,
        });
        progress.tick();
        const lines = await (0, report_lines_js_1.buildStatusAllReportLines)({
            progress,
            ...(await (0, report_data_js_1.buildStatusAllReportData)({
                overview,
                daemon,
                nodeService,
                nodeOnlyGateway,
                progress,
                timeoutMs: opts?.timeoutMs,
            })),
        });
        progress.setLabel("Rendering…");
        runtime.log(lines.join("\n"));
        progress.tick();
    });
}
