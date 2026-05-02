"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderPendingPairingRequestsTable = renderPendingPairingRequestsTable;
const format_relative_ts_1 = require("../../infra/format-time/format-relative.ts");
const table_js_1 = require("../../terminal/table.js");
function renderPendingPairingRequestsTable(params) {
    const { pending, now, tableWidth, theme } = params;
    const rows = pending.map((r) => ({
        Request: r.requestId,
        Node: r.displayName?.trim() ? r.displayName.trim() : r.nodeId,
        IP: r.remoteIp ?? "",
        Requested: typeof r.ts === "number" ? (0, format_relative_ts_1.formatTimeAgo)(Math.max(0, now - r.ts)) : theme.muted("unknown"),
    }));
    return {
        heading: theme.heading("Pending"),
        table: (0, table_js_1.renderTable)({
            width: tableWidth,
            columns: [
                { key: "Request", header: "Request", minWidth: 8 },
                { key: "Node", header: "Node", minWidth: 14, flex: true },
                { key: "IP", header: "IP", minWidth: 10 },
                { key: "Requested", header: "Requested", minWidth: 12 },
            ],
            rows,
        }).trimEnd(),
    };
}
