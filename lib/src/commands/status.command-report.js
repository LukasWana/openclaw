"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusCommandReportLines = buildStatusCommandReportLines;
const report_sections_js_1 = require("./status-all/report-sections.js");
const text_report_js_1 = require("./status-all/text-report.js");
async function buildStatusCommandReportLines(params) {
    const lines = [];
    lines.push(params.heading("OpenClaw status"));
    (0, text_report_js_1.appendStatusReportSections)({
        lines,
        heading: params.heading,
        sections: [
            {
                ...(0, report_sections_js_1.buildStatusOverviewSection)({
                    width: params.width,
                    renderTable: params.renderTable,
                    rows: params.overviewRows,
                }),
            },
            {
                kind: "raw",
                body: params.showTaskMaintenanceHint ? ["", params.muted(params.taskMaintenanceHint)] : [],
                skipIfEmpty: true,
            },
            {
                kind: "lines",
                title: "Plugin compatibility",
                body: params.pluginCompatibilityLines,
                skipIfEmpty: true,
            },
            {
                kind: "raw",
                body: params.pairingRecoveryLines.length > 0 ? ["", ...params.pairingRecoveryLines] : [],
                skipIfEmpty: true,
            },
            {
                kind: "lines",
                title: "Security audit",
                body: params.securityAuditLines,
            },
            {
                ...(0, report_sections_js_1.buildStatusChannelsTableSection)({
                    width: params.width,
                    renderTable: params.renderTable,
                    columns: params.channelsColumns,
                    rows: params.channelsRows,
                }),
            },
            {
                ...(0, report_sections_js_1.buildStatusSessionsSection)({
                    width: params.width,
                    renderTable: params.renderTable,
                    columns: params.sessionsColumns,
                    rows: params.sessionsRows,
                }),
            },
            {
                ...(0, report_sections_js_1.buildStatusSystemEventsSection)({
                    width: params.width,
                    renderTable: params.renderTable,
                    rows: params.systemEventsRows,
                    trailer: params.systemEventsTrailer,
                }),
            },
            {
                ...(0, report_sections_js_1.buildStatusHealthSection)({
                    width: params.width,
                    renderTable: params.renderTable,
                    columns: params.healthColumns,
                    rows: params.healthRows,
                }),
            },
            {
                ...(0, report_sections_js_1.buildStatusUsageSection)({ usageLines: params.usageLines }),
            },
            {
                kind: "raw",
                body: ["", ...params.footerLines],
            },
        ],
    });
    return lines;
}
