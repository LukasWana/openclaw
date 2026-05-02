"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanStatus = scanStatus;
const config_presence_js_1 = require("../channels/config-presence.js");
const progress_js_1 = require("../cli/progress.js");
const status_js_1 = require("../plugins/status.js");
const status_scan_execute_ts_1 = require("./status.scan-execute.ts");
const status_scan_memory_ts_1 = require("./status.scan-memory.ts");
const status_scan_overview_ts_1 = require("./status.scan-overview.ts");
const status_scan_fast_json_js_1 = require("./status.scan.fast-json.js");
async function scanStatus(opts, _runtime) {
    if (opts.json) {
        return await (0, status_scan_fast_json_js_1.scanStatusJsonWithPolicy)({
            timeoutMs: opts.timeoutMs,
            all: opts.all,
        }, _runtime, {
            commandName: "status --json",
            resolveHasConfiguredChannels: (cfg) => (0, config_presence_js_1.hasPotentialConfiguredChannels)(cfg),
            resolveMemory: async ({ cfg, agentStatus, memoryPlugin }) => await (0, status_scan_memory_ts_1.resolveStatusMemoryStatusSnapshot)({
                cfg,
                agentStatus,
                memoryPlugin,
            }),
        });
    }
    return await (0, progress_js_1.withProgress)({
        label: "Scanning status…",
        total: 10,
        enabled: true,
    }, async (progress) => {
        const overview = await (0, status_scan_overview_ts_1.collectStatusScanOverview)({
            commandName: "status",
            opts,
            showSecrets: process.env.OPENCLAW_SHOW_SECRETS?.trim() !== "0",
            progress,
            labels: {
                loadingConfig: "Loading config…",
                checkingTailscale: "Checking Tailscale…",
                checkingForUpdates: "Checking for updates…",
                resolvingAgents: "Resolving agents…",
                probingGateway: "Probing gateway…",
                queryingChannelStatus: "Querying channel status…",
                summarizingChannels: "Summarizing channels…",
            },
        });
        progress.setLabel("Checking plugins…");
        const pluginCompatibility = (0, status_js_1.buildPluginCompatibilityNotices)({ config: overview.cfg });
        progress.tick();
        progress.setLabel("Checking memory and sessions…");
        const result = await (0, status_scan_execute_ts_1.executeStatusScanFromOverview)({
            overview,
            resolveMemory: async ({ cfg, agentStatus, memoryPlugin }) => await (0, status_scan_memory_ts_1.resolveStatusMemoryStatusSnapshot)({
                cfg,
                agentStatus,
                memoryPlugin,
            }),
            channelIssues: overview.channelIssues,
            channels: overview.channels,
            pluginCompatibility,
        });
        progress.tick();
        progress.setLabel("Rendering…");
        progress.tick();
        return result;
    });
}
