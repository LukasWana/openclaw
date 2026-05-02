"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusCommandOverviewRows = buildStatusCommandOverviewRows;
exports.buildStatusAllOverviewRows = buildStatusAllOverviewRows;
const command_format_js_1 = require("../cli/command-format.js");
const version_js_1 = require("../version.js");
const status_overview_surface_ts_1 = require("./status-overview-surface.ts");
const status_overview_values_ts_1 = require("./status-overview-values.ts");
const status_command_sections_js_1 = require("./status.command-sections.js");
function buildStatusCommandOverviewRows(params) {
    const agentsValue = (0, status_command_sections_js_1.buildStatusAgentsValue)({
        agentStatus: params.agentStatus,
        formatTimeAgo: params.formatTimeAgo,
    });
    const eventsValue = (0, status_overview_values_ts_1.buildStatusEventsValue)({
        queuedSystemEvents: params.summary.queuedSystemEvents,
    });
    const tasksValue = (0, status_command_sections_js_1.buildStatusTasksValue)({
        summary: params.summary,
        warn: params.warn,
        muted: params.muted,
    });
    const probesValue = (0, status_overview_values_ts_1.buildStatusProbesValue)({
        health: params.health,
        ok: params.ok,
        muted: params.muted,
    });
    const heartbeatValue = (0, status_command_sections_js_1.buildStatusHeartbeatValue)({ summary: params.summary });
    const lastHeartbeatValue = (0, status_command_sections_js_1.buildStatusLastHeartbeatValue)({
        deep: params.opts.deep,
        gatewayReachable: params.surface.gatewayReachable,
        lastHeartbeat: params.lastHeartbeat,
        warn: params.warn,
        muted: params.muted,
        formatTimeAgo: params.formatTimeAgo,
    });
    const memoryValue = (0, status_command_sections_js_1.buildStatusMemoryValue)({
        memory: params.memory,
        memoryPlugin: params.memoryPlugin,
        ok: params.ok,
        warn: params.warn,
        muted: params.muted,
        resolveMemoryVectorState: params.resolveMemoryVectorState,
        resolveMemoryFtsState: params.resolveMemoryFtsState,
        resolveMemoryCacheSummary: params.resolveMemoryCacheSummary,
    });
    const pluginCompatibilityValue = (0, status_overview_values_ts_1.buildStatusPluginCompatibilityValue)({
        notices: params.pluginCompatibility,
        ok: params.ok,
        warn: params.warn,
    });
    return (0, status_overview_surface_ts_1.buildStatusOverviewRowsFromSurface)({
        surface: params.surface,
        decorateOk: params.ok,
        decorateWarn: params.warn,
        decorateTailscaleOff: params.muted,
        decorateTailscaleWarn: params.warn,
        prefixRows: [{ Item: "OS", Value: `${params.osLabel} · node ${process.versions.node}` }],
        updateValue: params.updateValue,
        agentsValue,
        suffixRows: [
            { Item: "Memory", Value: memoryValue },
            { Item: "Plugin compatibility", Value: pluginCompatibilityValue },
            { Item: "Probes", Value: probesValue },
            { Item: "Events", Value: eventsValue },
            { Item: "Tasks", Value: tasksValue },
            { Item: "Heartbeat", Value: heartbeatValue },
            ...(lastHeartbeatValue ? [{ Item: "Last heartbeat", Value: lastHeartbeatValue }] : []),
            {
                Item: "Sessions",
                Value: (0, status_overview_values_ts_1.buildStatusSessionsOverviewValue)({
                    sessions: params.summary.sessions,
                    formatKTokens: params.formatKTokens,
                }),
            },
        ],
        gatewayAuthWarningValue: params.surface.gatewayProbeAuthWarning
            ? params.warn(params.surface.gatewayProbeAuthWarning)
            : null,
    });
}
function buildStatusAllOverviewRows(params) {
    return (0, status_overview_surface_ts_1.buildStatusOverviewRowsFromSurface)({
        surface: params.surface,
        tailscaleBackendState: params.tailscaleBackendState,
        includeBackendStateWhenOff: true,
        includeBackendStateWhenOn: true,
        includeDnsNameWhenOff: true,
        prefixRows: [
            { Item: "Version", Value: version_js_1.VERSION },
            { Item: "OS", Value: params.osLabel },
            { Item: "Node", Value: process.versions.node },
            { Item: "Config", Value: params.configPath },
        ],
        middleRows: [
            { Item: "Security", Value: `Run: ${(0, command_format_js_1.formatCliCommand)("openclaw security audit --deep")}` },
        ],
        agentsValue: (0, status_overview_values_ts_1.buildStatusAllAgentsValue)({
            agentStatus: params.agentStatus,
        }),
        suffixRows: [
            {
                Item: "Secrets",
                Value: (0, status_overview_values_ts_1.buildStatusSecretsValue)(params.secretDiagnosticsCount),
            },
        ],
        gatewaySelfFallbackValue: "unknown",
    });
}
