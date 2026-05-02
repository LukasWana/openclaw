"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanStatusJsonWithPolicy = scanStatusJsonWithPolicy;
exports.scanStatusJsonFast = scanStatusJsonFast;
const config_presence_js_1 = require("../channels/config-presence.js");
const plugin_registry_loader_js_1 = require("../cli/plugin-registry-loader.js");
const status_scan_execute_ts_1 = require("./status.scan-execute.ts");
const status_scan_memory_ts_1 = require("./status.scan-memory.ts");
const status_scan_overview_ts_1 = require("./status.scan-overview.ts");
async function scanStatusJsonWithPolicy(opts, runtime, policy) {
    const overview = await (0, status_scan_overview_ts_1.collectStatusScanOverview)({
        commandName: policy.commandName,
        opts,
        showSecrets: false,
        runtime,
        allowMissingConfigFastPath: policy.allowMissingConfigFastPath,
        resolveHasConfiguredChannels: policy.resolveHasConfiguredChannels,
        includeChannelsData: false,
    });
    if (overview.hasConfiguredChannels) {
        await (0, plugin_registry_loader_js_1.ensureCliPluginRegistryLoaded)({
            scope: "configured-channels",
            routeLogsToStderr: true,
            config: overview.cfg,
            activationSourceConfig: overview.sourceConfig,
        });
    }
    return await (0, status_scan_execute_ts_1.executeStatusScanFromOverview)({
        overview,
        runtime,
        resolveMemory: policy.resolveMemory,
        channelIssues: [],
        channels: { rows: [], details: [] },
        pluginCompatibility: [],
    });
}
async function scanStatusJsonFast(opts, runtime) {
    return await scanStatusJsonWithPolicy(opts, runtime, {
        commandName: "status --json",
        allowMissingConfigFastPath: true,
        resolveHasConfiguredChannels: (cfg) => (0, config_presence_js_1.hasPotentialConfiguredChannels)(cfg, process.env, {
            includePersistedAuthState: false,
        }),
        resolveMemory: async ({ cfg, agentStatus, memoryPlugin }) => opts.all
            ? await (0, status_scan_memory_ts_1.resolveStatusMemoryStatusSnapshot)({
                cfg,
                agentStatus,
                memoryPlugin,
                requireDefaultStore: status_scan_memory_ts_1.resolveDefaultMemoryStorePath,
            })
            : null,
    });
}
