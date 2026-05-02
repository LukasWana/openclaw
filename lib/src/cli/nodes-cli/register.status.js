"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesStatusCommands = registerNodesStatusCommands;
const errors_js_1 = require("../../infra/errors.js");
const format_relative_ts_1 = require("../../infra/format-time/format-relative.ts");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const table_js_1 = require("../../terminal/table.js");
const utils_js_1 = require("../../utils.js");
const parse_duration_js_1 = require("../parse-duration.js");
const cli_utils_js_1 = require("./cli-utils.js");
const format_js_1 = require("./format.js");
const pairing_render_js_1 = require("./pairing-render.js");
const rpc_js_1 = require("./rpc.js");
function formatVersionLabel(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return raw;
    }
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed).startsWith("v")) {
        return trimmed;
    }
    return /^\d/.test(trimmed) ? `v${trimmed}` : trimmed;
}
function resolveNodeVersions(node) {
    const core = (0, string_coerce_js_1.normalizeOptionalString)(node.coreVersion);
    const ui = (0, string_coerce_js_1.normalizeOptionalString)(node.uiVersion);
    if (core || ui) {
        return { core, ui };
    }
    const legacy = node.version?.trim();
    if (!legacy) {
        return { core: undefined, ui: undefined };
    }
    const platform = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(node.platform) ?? "";
    const headless = platform === "darwin" || platform === "linux" || platform === "win32" || platform === "windows";
    return headless ? { core: legacy, ui: undefined } : { core: undefined, ui: legacy };
}
function formatNodeVersions(node) {
    const { core, ui } = resolveNodeVersions(node);
    const parts = [];
    if (core) {
        parts.push(`core ${formatVersionLabel(core)}`);
    }
    if (ui) {
        parts.push(`ui ${formatVersionLabel(ui)}`);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
}
function formatPathEnv(raw) {
    if (typeof raw !== "string") {
        return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    const parts = trimmed.split(":").filter(Boolean);
    const display = parts.length <= 3 ? trimmed : `${parts.slice(0, 2).join(":")}:…:${parts.slice(-1)[0]}`;
    return (0, utils_js_1.shortenHomeInString)(display);
}
function formatClientLabel(node) {
    const clientId = node.clientId?.trim();
    const clientMode = node.clientMode?.trim();
    if (clientId && clientMode) {
        return `${clientId}/${clientMode}`;
    }
    return clientId || clientMode || null;
}
function parseSinceMs(raw, label) {
    if (raw === undefined || raw === null) {
        return undefined;
    }
    const value = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? (typeof raw === "number" ? String(raw) : null);
    if (value === null) {
        runtime_js_1.defaultRuntime.error(`${label}: invalid duration value`);
        runtime_js_1.defaultRuntime.exit(1);
        return undefined;
    }
    if (!value) {
        return undefined;
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(value);
    }
    catch (err) {
        const message = (0, errors_js_1.formatErrorMessage)(err);
        runtime_js_1.defaultRuntime.error(`${label}: ${message}`);
        runtime_js_1.defaultRuntime.exit(1);
        return undefined;
    }
}
function registerNodesStatusCommands(nodes) {
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("status")
        .description("List known nodes with connection status and capabilities")
        .option("--connected", "Only show connected nodes")
        .option("--last-connected <duration>", "Only show nodes connected within duration (e.g. 24h)")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("status", async () => {
            const connectedOnly = Boolean(opts.connected);
            const sinceMs = parseSinceMs(opts.lastConnected, "Invalid --last-connected");
            const result = await (0, rpc_js_1.callGatewayCli)("node.list", opts, {});
            const obj = typeof result === "object" && result !== null ? result : {};
            const { ok, warn, muted } = (0, cli_utils_js_1.getNodesTheme)();
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const now = Date.now();
            const nodes = (0, format_js_1.parseNodeList)(result);
            const lastConnectedById = sinceMs !== undefined
                ? new Map((0, format_js_1.parsePairingList)(await (0, rpc_js_1.callGatewayCli)("node.pair.list", opts, {})).paired.map((entry) => [entry.nodeId, entry]))
                : null;
            const filtered = nodes.filter((n) => {
                if (connectedOnly && !n.connected) {
                    return false;
                }
                if (sinceMs !== undefined) {
                    const paired = lastConnectedById?.get(n.nodeId);
                    const lastConnectedAtMs = typeof paired?.lastConnectedAtMs === "number"
                        ? paired.lastConnectedAtMs
                        : typeof n.connectedAtMs === "number"
                            ? n.connectedAtMs
                            : undefined;
                    if (typeof lastConnectedAtMs !== "number") {
                        return false;
                    }
                    if (now - lastConnectedAtMs > sinceMs) {
                        return false;
                    }
                }
                return true;
            });
            if (opts.json) {
                const ts = typeof obj.ts === "number" ? obj.ts : Date.now();
                runtime_js_1.defaultRuntime.writeJson({ ...obj, ts, nodes: filtered });
                return;
            }
            const pairedCount = filtered.filter((n) => Boolean(n.paired)).length;
            const connectedCount = filtered.filter((n) => Boolean(n.connected)).length;
            const filteredLabel = filtered.length !== nodes.length ? ` (of ${nodes.length})` : "";
            runtime_js_1.defaultRuntime.log(`Known: ${filtered.length}${filteredLabel} · Paired: ${pairedCount} · Connected: ${connectedCount}`);
            if (filtered.length === 0) {
                return;
            }
            const rows = filtered.map((n) => {
                const name = n.displayName?.trim() ? n.displayName.trim() : n.nodeId;
                const perms = (0, format_js_1.formatPermissions)(n.permissions);
                const versions = formatNodeVersions(n);
                const pathEnv = formatPathEnv(n.pathEnv);
                const client = formatClientLabel(n);
                const detailParts = [
                    client ? `client: ${client}` : null,
                    n.deviceFamily ? `device: ${n.deviceFamily}` : null,
                    n.modelIdentifier ? `hw: ${n.modelIdentifier}` : null,
                    perms ? `perms: ${perms}` : null,
                    versions,
                    pathEnv ? `path: ${pathEnv}` : null,
                ].filter(Boolean);
                const caps = Array.isArray(n.caps)
                    ? n.caps.map(String).filter(Boolean).toSorted().join(", ")
                    : "?";
                const paired = n.paired ? ok("paired") : warn("unpaired");
                const connected = n.connected ? ok("connected") : muted("disconnected");
                const since = typeof n.connectedAtMs === "number"
                    ? ` (${(0, format_relative_ts_1.formatTimeAgo)(Math.max(0, now - n.connectedAtMs))})`
                    : "";
                return {
                    Node: name,
                    ID: n.nodeId,
                    IP: n.remoteIp ?? "",
                    Detail: detailParts.join(" · "),
                    Status: `${paired} · ${connected}${since}`,
                    Caps: caps,
                };
            });
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Node", header: "Node", minWidth: 14, flex: true },
                    { key: "ID", header: "ID", minWidth: 10 },
                    { key: "IP", header: "IP", minWidth: 10 },
                    { key: "Detail", header: "Detail", minWidth: 18, flex: true },
                    { key: "Status", header: "Status", minWidth: 18 },
                    { key: "Caps", header: "Caps", minWidth: 12, flex: true },
                ],
                rows,
            }).trimEnd());
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("describe")
        .description("Describe a node (capabilities + supported invoke commands)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("describe", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, opts.node ?? "");
            const result = await (0, rpc_js_1.callGatewayCli)("node.describe", opts, {
                nodeId,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(result);
                return;
            }
            const obj = typeof result === "object" && result !== null ? result : {};
            const displayName = typeof obj.displayName === "string" ? obj.displayName : nodeId;
            const connected = Boolean(obj.connected);
            const paired = Boolean(obj.paired);
            const caps = Array.isArray(obj.caps)
                ? obj.caps.map(String).filter(Boolean).toSorted()
                : null;
            const commands = Array.isArray(obj.commands)
                ? obj.commands.map(String).filter(Boolean).toSorted()
                : [];
            const perms = (0, format_js_1.formatPermissions)(obj.permissions);
            const family = typeof obj.deviceFamily === "string" ? obj.deviceFamily : null;
            const model = typeof obj.modelIdentifier === "string" ? obj.modelIdentifier : null;
            const client = formatClientLabel(obj);
            const ip = typeof obj.remoteIp === "string" ? obj.remoteIp : null;
            const pathEnv = typeof obj.pathEnv === "string" ? obj.pathEnv : null;
            const versions = formatNodeVersions(obj);
            const { heading, ok, warn, muted } = (0, cli_utils_js_1.getNodesTheme)();
            const status = `${paired ? ok("paired") : warn("unpaired")} · ${connected ? ok("connected") : muted("disconnected")}`;
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const rows = [
                { Field: "ID", Value: nodeId },
                displayName ? { Field: "Name", Value: displayName } : null,
                client ? { Field: "Client", Value: client } : null,
                ip ? { Field: "IP", Value: ip } : null,
                family ? { Field: "Device", Value: family } : null,
                model ? { Field: "Model", Value: model } : null,
                perms ? { Field: "Perms", Value: perms } : null,
                versions ? { Field: "Version", Value: versions } : null,
                pathEnv ? { Field: "PATH", Value: pathEnv } : null,
                { Field: "Status", Value: status },
                { Field: "Caps", Value: caps ? caps.join(", ") : "?" },
            ].filter(Boolean);
            runtime_js_1.defaultRuntime.log(heading("Node"));
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Field", header: "Field", minWidth: 8 },
                    { key: "Value", header: "Value", minWidth: 24, flex: true },
                ],
                rows,
            }).trimEnd());
            runtime_js_1.defaultRuntime.log("");
            runtime_js_1.defaultRuntime.log(heading("Commands"));
            if (commands.length === 0) {
                runtime_js_1.defaultRuntime.log(muted("- (none reported)"));
                return;
            }
            for (const c of commands) {
                runtime_js_1.defaultRuntime.log(`- ${c}`);
            }
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(nodes
        .command("list")
        .description("List pending and paired nodes")
        .option("--connected", "Only show connected nodes")
        .option("--last-connected <duration>", "Only show nodes connected within duration (e.g. 24h)")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("list", async () => {
            const connectedOnly = Boolean(opts.connected);
            const sinceMs = parseSinceMs(opts.lastConnected, "Invalid --last-connected");
            const result = await (0, rpc_js_1.callGatewayCli)("node.pair.list", opts, {});
            const { pending, paired } = (0, format_js_1.parsePairingList)(result);
            const { heading, muted, warn } = (0, cli_utils_js_1.getNodesTheme)();
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const now = Date.now();
            const hasFilters = connectedOnly || sinceMs !== undefined;
            const pendingRows = hasFilters ? [] : pending;
            const connectedById = hasFilters
                ? new Map((0, format_js_1.parseNodeList)(await (0, rpc_js_1.callGatewayCli)("node.list", opts, {})).map((node) => [
                    node.nodeId,
                    node,
                ]))
                : null;
            const filteredPaired = paired.filter((node) => {
                if (connectedOnly) {
                    const live = connectedById?.get(node.nodeId);
                    if (!live?.connected) {
                        return false;
                    }
                }
                if (sinceMs !== undefined) {
                    const live = connectedById?.get(node.nodeId);
                    const lastConnectedAtMs = typeof node.lastConnectedAtMs === "number"
                        ? node.lastConnectedAtMs
                        : typeof live?.connectedAtMs === "number"
                            ? live.connectedAtMs
                            : undefined;
                    if (typeof lastConnectedAtMs !== "number") {
                        return false;
                    }
                    if (now - lastConnectedAtMs > sinceMs) {
                        return false;
                    }
                }
                return true;
            });
            const filteredLabel = hasFilters && filteredPaired.length !== paired.length ? ` (of ${paired.length})` : "";
            runtime_js_1.defaultRuntime.log(`Pending: ${pendingRows.length} · Paired: ${filteredPaired.length}${filteredLabel}`);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ pending: pendingRows, paired: filteredPaired });
                return;
            }
            if (pendingRows.length > 0) {
                const rendered = (0, pairing_render_js_1.renderPendingPairingRequestsTable)({
                    pending: pendingRows,
                    now,
                    tableWidth,
                    theme: { heading, warn, muted },
                });
                runtime_js_1.defaultRuntime.log("");
                runtime_js_1.defaultRuntime.log(rendered.heading);
                runtime_js_1.defaultRuntime.log(rendered.table);
            }
            if (filteredPaired.length > 0) {
                const pairedRows = filteredPaired.map((n) => {
                    const live = connectedById?.get(n.nodeId);
                    const lastConnectedAtMs = typeof n.lastConnectedAtMs === "number"
                        ? n.lastConnectedAtMs
                        : typeof live?.connectedAtMs === "number"
                            ? live.connectedAtMs
                            : undefined;
                    return {
                        Node: n.displayName?.trim() ? n.displayName.trim() : n.nodeId,
                        Id: n.nodeId,
                        IP: n.remoteIp ?? "",
                        LastConnect: typeof lastConnectedAtMs === "number"
                            ? (0, format_relative_ts_1.formatTimeAgo)(Math.max(0, now - lastConnectedAtMs))
                            : muted("unknown"),
                    };
                });
                runtime_js_1.defaultRuntime.log("");
                runtime_js_1.defaultRuntime.log(heading("Paired"));
                runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                    width: tableWidth,
                    columns: [
                        { key: "Node", header: "Node", minWidth: 14, flex: true },
                        { key: "Id", header: "ID", minWidth: 10 },
                        { key: "IP", header: "IP", minWidth: 10 },
                        { key: "LastConnect", header: "Last Connect", minWidth: 14 },
                    ],
                    rows: pairedRows,
                }).trimEnd());
            }
        });
    }));
}
