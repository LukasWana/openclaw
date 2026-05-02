"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusCommandReportData = buildStatusCommandReportData;
const channels_table_js_1 = require("./status-all/channels-table.js");
const status_overview_rows_ts_1 = require("./status-overview-rows.ts");
const status_command_sections_js_1 = require("./status.command-sections.js");
async function buildStatusCommandReportData(params) {
    const overviewRows = (0, status_overview_rows_ts_1.buildStatusCommandOverviewRows)({
        opts: params.opts,
        surface: params.surface,
        osLabel: params.osSummary.label,
        summary: params.summary,
        health: params.health,
        lastHeartbeat: params.lastHeartbeat,
        agentStatus: params.agentStatus,
        memory: params.memory,
        memoryPlugin: params.memoryPlugin,
        pluginCompatibility: params.pluginCompatibility,
        ok: params.ok,
        warn: params.warn,
        muted: params.muted,
        formatTimeAgo: params.formatTimeAgo,
        formatKTokens: params.formatKTokens,
        resolveMemoryVectorState: params.resolveMemoryVectorState,
        resolveMemoryFtsState: params.resolveMemoryFtsState,
        resolveMemoryCacheSummary: params.resolveMemoryCacheSummary,
        updateValue: params.updateValue,
    });
    const sessionsColumns = [
        { key: "Key", header: "Key", minWidth: 20, flex: true },
        { key: "Kind", header: "Kind", minWidth: 6 },
        { key: "Age", header: "Age", minWidth: 9 },
        { key: "Model", header: "Model", minWidth: 14 },
        { key: "Tokens", header: "Tokens", minWidth: 16 },
        ...(params.opts.verbose ? [{ key: "Cache", header: "Cache", minWidth: 16, flex: true }] : []),
    ];
    const securityAudit = params.securityAudit ?? {
        summary: { critical: 0, warn: 0, info: 0 },
        findings: [],
    };
    return {
        heading: params.theme.heading,
        muted: params.theme.muted,
        renderTable: params.renderTable,
        width: params.tableWidth,
        overviewRows,
        showTaskMaintenanceHint: params.summary.taskAudit.errors > 0,
        taskMaintenanceHint: `Task maintenance: ${params.formatCliCommand("openclaw tasks maintenance --apply")}`,
        pluginCompatibilityLines: (0, status_command_sections_js_1.buildStatusPluginCompatibilityLines)({
            notices: params.pluginCompatibility,
            formatNotice: params.formatPluginCompatibilityNotice,
            warn: params.theme.warn,
            muted: params.theme.muted,
        }),
        pairingRecoveryLines: (0, status_command_sections_js_1.buildStatusPairingRecoveryLines)({
            pairingRecovery: params.pairingRecovery,
            warn: params.theme.warn,
            muted: params.theme.muted,
            formatCliCommand: params.formatCliCommand,
        }),
        securityAuditLines: (0, status_command_sections_js_1.buildStatusSecurityAuditLines)({
            securityAudit,
            theme: params.theme,
            shortenText: params.shortenText,
            formatCliCommand: params.formatCliCommand,
        }),
        channelsColumns: channels_table_js_1.statusChannelsTableColumns,
        channelsRows: (0, channels_table_js_1.buildStatusChannelsTableRows)({
            rows: params.channels.rows,
            channelIssues: params.channelIssues,
            ok: params.ok,
            warn: params.warn,
            muted: params.muted,
            accentDim: params.accentDim,
            formatIssueMessage: (message) => params.shortenText(message, 84),
        }),
        sessionsColumns,
        sessionsRows: (0, status_command_sections_js_1.buildStatusSessionsRows)({
            recent: params.summary.sessions.recent,
            verbose: params.opts.verbose,
            shortenText: params.shortenText,
            formatTimeAgo: params.formatTimeAgo,
            formatTokensCompact: params.formatTokensCompact,
            formatPromptCacheCompact: params.formatPromptCacheCompact,
            muted: params.muted,
        }),
        systemEventsRows: (0, status_command_sections_js_1.buildStatusSystemEventsRows)({
            queuedSystemEvents: params.summary.queuedSystemEvents,
        }),
        systemEventsTrailer: (0, status_command_sections_js_1.buildStatusSystemEventsTrailer)({
            queuedSystemEvents: params.summary.queuedSystemEvents,
            muted: params.muted,
        }),
        healthColumns: params.health ? status_command_sections_js_1.statusHealthColumns : undefined,
        healthRows: params.health
            ? (0, status_command_sections_js_1.buildStatusHealthRows)({
                health: params.health,
                formatHealthChannelLines: params.formatHealthChannelLines,
                ok: params.ok,
                warn: params.warn,
                muted: params.muted,
            })
            : undefined,
        usageLines: params.usageLines,
        footerLines: (0, status_command_sections_js_1.buildStatusFooterLines)({
            updateHint: params.formatUpdateAvailableHint(params.surface.update),
            warn: params.theme.warn,
            formatCliCommand: params.formatCliCommand,
            nodeOnlyGateway: params.surface.nodeOnlyGateway,
            gatewayReachable: params.surface.gatewayReachable,
        }),
    };
}
