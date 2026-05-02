"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusOverviewSection = buildStatusOverviewSection;
exports.buildStatusChannelsSection = buildStatusChannelsSection;
exports.buildStatusChannelsTableSection = buildStatusChannelsTableSection;
exports.buildStatusChannelDetailsSections = buildStatusChannelDetailsSections;
exports.buildStatusAgentsSection = buildStatusAgentsSection;
exports.buildStatusSessionsSection = buildStatusSessionsSection;
exports.buildStatusSystemEventsSection = buildStatusSystemEventsSection;
exports.buildStatusHealthSection = buildStatusHealthSection;
exports.buildStatusUsageSection = buildStatusUsageSection;
const channels_table_js_1 = require("./channels-table.js");
const report_tables_js_1 = require("./report-tables.js");
function buildStatusOverviewSection(params) {
    return {
        kind: "table",
        title: "Overview",
        width: params.width,
        renderTable: params.renderTable,
        columns: [...report_tables_js_1.statusOverviewTableColumns],
        rows: params.rows,
    };
}
function buildStatusChannelsSection(params) {
    return {
        kind: "table",
        title: "Channels",
        width: params.width,
        renderTable: params.renderTable,
        columns: channels_table_js_1.statusChannelsTableColumns.map((column) => column.key === "Detail" ? { ...column, minWidth: 28 } : column),
        rows: (0, channels_table_js_1.buildStatusChannelsTableRows)({
            rows: params.rows,
            channelIssues: params.channelIssues,
            ok: params.ok,
            warn: params.warn,
            muted: params.muted,
            accentDim: params.accentDim,
            formatIssueMessage: params.formatIssueMessage,
        }),
    };
}
function buildStatusChannelsTableSection(params) {
    return {
        kind: "table",
        title: "Channels",
        width: params.width,
        renderTable: params.renderTable,
        columns: [...params.columns],
        rows: params.rows,
    };
}
function buildStatusChannelDetailsSections(params) {
    return (0, report_tables_js_1.buildStatusChannelDetailSections)({
        details: params.details,
        width: params.width,
        renderTable: params.renderTable,
        ok: params.ok,
        warn: params.warn,
    });
}
function buildStatusAgentsSection(params) {
    return {
        kind: "table",
        title: "Agents",
        width: params.width,
        renderTable: params.renderTable,
        columns: [...report_tables_js_1.statusAgentsTableColumns],
        rows: (0, report_tables_js_1.buildStatusAgentTableRows)({
            agentStatus: params.agentStatus,
            ok: params.ok,
            warn: params.warn,
        }),
    };
}
function buildStatusSessionsSection(params) {
    return {
        kind: "table",
        title: "Sessions",
        width: params.width,
        renderTable: params.renderTable,
        columns: [...params.columns],
        rows: params.rows,
    };
}
function buildStatusSystemEventsSection(params) {
    return {
        kind: "table",
        title: "System events",
        width: params.width,
        renderTable: params.renderTable,
        columns: [{ key: "Event", header: "Event", flex: true, minWidth: 24 }],
        rows: params.rows ?? [],
        trailer: params.trailer,
        skipIfEmpty: true,
    };
}
function buildStatusHealthSection(params) {
    return {
        kind: "table",
        title: "Health",
        width: params.width,
        renderTable: params.renderTable,
        columns: [...(params.columns ?? [])],
        rows: params.rows ?? [],
        skipIfEmpty: true,
    };
}
function buildStatusUsageSection(params) {
    return {
        kind: "lines",
        title: "Usage",
        body: params.usageLines ?? [],
        skipIfEmpty: true,
    };
}
