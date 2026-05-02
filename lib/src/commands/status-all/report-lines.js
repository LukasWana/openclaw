"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusAllReportLines = buildStatusAllReportLines;
const table_js_1 = require("../../terminal/table.js");
const theme_js_1 = require("../../terminal/theme.js");
const diagnosis_js_1 = require("./diagnosis.js");
const report_sections_js_1 = require("./report-sections.js");
const text_report_js_1 = require("./text-report.js");
async function buildStatusAllReportLines(params) {
    const rich = (0, theme_js_1.isRich)();
    const heading = (text) => (rich ? theme_js_1.theme.heading(text) : text);
    const ok = (text) => (rich ? theme_js_1.theme.success(text) : text);
    const warn = (text) => (rich ? theme_js_1.theme.warn(text) : text);
    const fail = (text) => (rich ? theme_js_1.theme.error(text) : text);
    const muted = (text) => (rich ? theme_js_1.theme.muted(text) : text);
    const tableWidth = (0, table_js_1.getTerminalTableWidth)();
    const lines = [];
    lines.push(heading("OpenClaw status --all"));
    (0, text_report_js_1.appendStatusReportSections)({
        lines,
        heading,
        sections: [
            (0, report_sections_js_1.buildStatusOverviewSection)({
                width: tableWidth,
                renderTable: table_js_1.renderTable,
                rows: params.overviewRows,
            }),
            (0, report_sections_js_1.buildStatusChannelsSection)({
                width: tableWidth,
                renderTable: table_js_1.renderTable,
                rows: params.channels.rows,
                channelIssues: params.channelIssues,
                ok,
                warn,
                muted,
                accentDim: theme_js_1.theme.accentDim,
                formatIssueMessage: (message) => message.slice(0, 90),
            }),
            ...(0, report_sections_js_1.buildStatusChannelDetailsSections)({
                details: params.channels.details,
                width: tableWidth,
                renderTable: table_js_1.renderTable,
                ok,
                warn,
            }),
            (0, report_sections_js_1.buildStatusAgentsSection)({
                width: tableWidth,
                renderTable: table_js_1.renderTable,
                agentStatus: params.agentStatus,
                ok,
                warn,
            }),
        ],
    });
    (0, text_report_js_1.appendStatusSectionHeading)({
        lines,
        heading,
        title: "Diagnosis (read-only)",
    });
    await (0, diagnosis_js_1.appendStatusAllDiagnosis)({
        lines,
        progress: params.progress,
        muted,
        ok,
        warn,
        fail,
        connectionDetailsForReport: params.connectionDetailsForReport,
        ...params.diagnosis,
    });
    return lines;
}
