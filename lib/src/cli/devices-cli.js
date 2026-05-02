"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDevicesCli = registerDevicesCli;
const call_js_1 = require("../gateway/call.js");
const net_js_1 = require("../gateway/net.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const device_pairing_js_1 = require("../infra/device-pairing.js");
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const table_js_1 = require("../terminal/table.js");
const theme_js_1 = require("../terminal/theme.js");
const progress_js_1 = require("./progress.js");
const FALLBACK_NOTICE = "Direct scope access failed; using local fallback.";
const DEFAULT_DEVICES_TIMEOUT_MS = 10000;
const devicesCallOpts = (cmd, defaults) => cmd
    .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
    .option("--token <token>", "Gateway token (if required)")
    .option("--password <password>", "Gateway password (password auth)")
    .option("--timeout <ms>", "Timeout in ms", String(defaults?.timeoutMs ?? DEFAULT_DEVICES_TIMEOUT_MS))
    .option("--json", "Output JSON", false);
const callGatewayCli = async (method, opts, params) => (0, progress_js_1.withProgress)({
    label: `Devices ${method}`,
    indeterminate: true,
    enabled: opts.json !== true,
}, async () => await (0, call_js_1.callGateway)({
    url: opts.url,
    token: opts.token,
    password: opts.password,
    method,
    params,
    timeoutMs: Number(opts.timeout ?? DEFAULT_DEVICES_TIMEOUT_MS),
    clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
    mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
}));
function normalizeErrorMessage(error) {
    if (error instanceof Error) {
        return error.message;
    }
    return String(error);
}
function shouldUseLocalPairingFallback(opts, error) {
    const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizeErrorMessage(error));
    if (!message.includes("pairing required")) {
        return false;
    }
    if (typeof opts.url === "string" && opts.url.trim().length > 0) {
        // Explicit --url might point at a remote/tunneled gateway; never silently
        // switch to local pairing files in that case.
        return false;
    }
    const connection = (0, call_js_1.buildGatewayConnectionDetails)();
    if (connection.urlSource !== "local loopback") {
        return false;
    }
    try {
        return (0, net_js_1.isLoopbackHost)(new URL(connection.url).hostname);
    }
    catch {
        return false;
    }
}
function redactLocalPairedDevice(device) {
    const { tokens, ...rest } = device;
    return {
        ...rest,
        tokens: (0, device_pairing_js_1.summarizeDeviceTokens)(tokens),
    };
}
async function listPairingWithFallback(opts) {
    try {
        return parseDevicePairingList(await callGatewayCli("device.pair.list", opts, {}));
    }
    catch (error) {
        if (!shouldUseLocalPairingFallback(opts, error)) {
            throw error;
        }
        if (opts.json !== true) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(FALLBACK_NOTICE));
        }
        const local = await (0, device_pairing_js_1.listDevicePairing)();
        return {
            pending: local.pending,
            paired: local.paired.map((device) => redactLocalPairedDevice(device)),
        };
    }
}
async function approvePairingWithFallback(opts, requestId) {
    try {
        return await callGatewayCli("device.pair.approve", opts, { requestId });
    }
    catch (error) {
        if (!shouldUseLocalPairingFallback(opts, error)) {
            throw error;
        }
        if (opts.json !== true) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(FALLBACK_NOTICE));
        }
        const approved = await (0, device_pairing_js_1.approveDevicePairing)(requestId, {
            // Local CLI fallback already assumes direct machine access; treat it as an
            // explicit admin approval path instead of relying on missing caller scopes.
            callerScopes: ["operator.admin"],
        });
        if (!approved) {
            return null;
        }
        if (approved.status === "forbidden") {
            throw new Error((0, device_pairing_js_1.formatDevicePairingForbiddenMessage)(approved), { cause: error });
        }
        return {
            requestId,
            device: redactLocalPairedDevice(approved.device),
        };
    }
}
function parseDevicePairingList(value) {
    const obj = typeof value === "object" && value !== null ? value : {};
    return {
        pending: Array.isArray(obj.pending) ? obj.pending : [],
        paired: Array.isArray(obj.paired) ? obj.paired : [],
    };
}
function selectLatestPendingRequest(pending) {
    if (!pending?.length) {
        return null;
    }
    return pending.reduce((latest, current) => {
        const latestTs = typeof latest.ts === "number" ? latest.ts : 0;
        const currentTs = typeof current.ts === "number" ? current.ts : 0;
        return currentTs > latestTs ? current : latest;
    });
}
function formatTokenSummary(tokens) {
    if (!tokens || tokens.length === 0) {
        return "none";
    }
    const parts = tokens
        .map((t) => `${t.role}${t.revokedAtMs ? " (revoked)" : ""}`)
        .toSorted((a, b) => a.localeCompare(b));
    return parts.join(", ");
}
function formatPendingRoles(request) {
    const role = (0, string_coerce_js_1.normalizeOptionalString)(request.role) ?? "";
    if (role) {
        return role;
    }
    const roles = Array.isArray(request.roles)
        ? request.roles.map((item) => item.trim()).filter((item) => item.length > 0)
        : [];
    if (roles.length === 0) {
        return "";
    }
    return roles.join(", ");
}
function formatPendingScopes(request) {
    const scopes = Array.isArray(request.scopes)
        ? request.scopes.map((item) => item.trim()).filter((item) => item.length > 0)
        : [];
    if (scopes.length === 0) {
        return "";
    }
    return scopes.join(", ");
}
function formatPendingDeviceIdentity(request) {
    return (0, string_coerce_js_1.normalizeOptionalString)(request.displayName) ?? request.deviceId;
}
function quoteCliArg(value) {
    if (/^[A-Za-z0-9_/:=.,@%+-]+$/.test(value)) {
        return value;
    }
    return `'${value.replaceAll("'", "'\\''")}'`;
}
function buildExplicitApproveCommand(opts, requestId) {
    const args = ["openclaw", "devices", "approve", requestId];
    const url = (0, string_coerce_js_1.normalizeOptionalString)(opts.url);
    if (url) {
        args.push("--url", url);
    }
    const timeout = (0, string_coerce_js_1.normalizeOptionalString)(opts.timeout);
    if (timeout && timeout !== String(DEFAULT_DEVICES_TIMEOUT_MS)) {
        args.push("--timeout", timeout);
    }
    if (opts.json === true) {
        args.push("--json");
    }
    return args.map(quoteCliArg).join(" ");
}
function formatAuthFlagReminder(opts) {
    const flags = [];
    if ((0, string_coerce_js_1.normalizeOptionalString)(opts.token)) {
        flags.push("--token");
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(opts.password)) {
        flags.push("--password");
    }
    if (flags.length === 0) {
        return "";
    }
    return `Reuse the same ${flags.join("/")} option${flags.length === 1 ? "" : "s"} when rerunning.`;
}
function resolveRequiredDeviceRole(opts) {
    const deviceId = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.device) ?? "";
    const role = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.role) ?? "";
    if (deviceId && role) {
        return { deviceId, role };
    }
    runtime_js_1.defaultRuntime.error("--device and --role required");
    runtime_js_1.defaultRuntime.exit(1);
    return null;
}
function registerDevicesCli(program) {
    const devices = program.command("devices").description("Device pairing and auth tokens");
    devicesCallOpts(devices
        .command("list")
        .description("List pending and paired devices")
        .action(async (opts) => {
        const list = await listPairingWithFallback(opts);
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson(list);
            return;
        }
        if (list.pending?.length) {
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Pending")} ${theme_js_1.theme.muted(`(${list.pending.length})`)}`);
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Request", header: "Request", minWidth: 10 },
                    { key: "Device", header: "Device", minWidth: 16, flex: true },
                    { key: "Role", header: "Role", minWidth: 8 },
                    { key: "Scopes", header: "Scopes", minWidth: 14, flex: true },
                    { key: "IP", header: "IP", minWidth: 12 },
                    { key: "Age", header: "Age", minWidth: 8 },
                    { key: "Flags", header: "Flags", minWidth: 8 },
                ],
                rows: list.pending.map((req) => ({
                    Request: req.requestId,
                    Device: req.displayName || req.deviceId,
                    Role: formatPendingRoles(req),
                    Scopes: formatPendingScopes(req),
                    IP: req.remoteIp ?? "",
                    Age: typeof req.ts === "number" ? (0, format_relative_ts_1.formatTimeAgo)(Date.now() - req.ts) : "",
                    Flags: req.isRepair ? "repair" : "",
                })),
            }).trimEnd());
        }
        if (list.paired?.length) {
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.heading("Paired")} ${theme_js_1.theme.muted(`(${list.paired.length})`)}`);
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Device", header: "Device", minWidth: 16, flex: true },
                    { key: "Roles", header: "Roles", minWidth: 12, flex: true },
                    { key: "Scopes", header: "Scopes", minWidth: 12, flex: true },
                    { key: "Tokens", header: "Tokens", minWidth: 12, flex: true },
                    { key: "IP", header: "IP", minWidth: 12 },
                ],
                rows: list.paired.map((device) => ({
                    Device: device.displayName || device.deviceId,
                    Roles: device.roles?.length ? device.roles.join(", ") : "",
                    Scopes: device.scopes?.length ? device.scopes.join(", ") : "",
                    Tokens: formatTokenSummary(device.tokens),
                    IP: device.remoteIp ?? "",
                })),
            }).trimEnd());
        }
        if (!list.pending?.length && !list.paired?.length) {
            runtime_js_1.defaultRuntime.log(theme_js_1.theme.muted("No device pairing entries."));
        }
    }));
    devicesCallOpts(devices
        .command("remove")
        .description("Remove a paired device entry")
        .argument("<deviceId>", "Paired device id")
        .action(async (deviceId, opts) => {
        const trimmed = deviceId.trim();
        if (!trimmed) {
            runtime_js_1.defaultRuntime.error("deviceId is required");
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        const result = await callGatewayCli("device.pair.remove", opts, { deviceId: trimmed });
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson(result);
            return;
        }
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("Removed")} ${theme_js_1.theme.command(trimmed)}`);
    }));
    devicesCallOpts(devices
        .command("clear")
        .description("Clear paired devices from the gateway table")
        .option("--pending", "Also reject all pending pairing requests", false)
        .option("--yes", "Confirm destructive clear", false)
        .action(async (opts) => {
        if (!opts.yes) {
            runtime_js_1.defaultRuntime.error("Refusing to clear pairing table without --yes");
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        const list = parseDevicePairingList(await callGatewayCli("device.pair.list", opts, {}));
        const removedDeviceIds = [];
        const rejectedRequestIds = [];
        const paired = Array.isArray(list.paired) ? list.paired : [];
        for (const device of paired) {
            const deviceId = (0, string_coerce_js_1.normalizeOptionalString)(device.deviceId) ?? "";
            if (!deviceId) {
                continue;
            }
            await callGatewayCli("device.pair.remove", opts, { deviceId });
            removedDeviceIds.push(deviceId);
        }
        if (opts.pending) {
            const pending = Array.isArray(list.pending) ? list.pending : [];
            for (const req of pending) {
                const requestId = (0, string_coerce_js_1.normalizeOptionalString)(req.requestId) ?? "";
                if (!requestId) {
                    continue;
                }
                await callGatewayCli("device.pair.reject", opts, { requestId });
                rejectedRequestIds.push(requestId);
            }
        }
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson({
                removedDevices: removedDeviceIds,
                rejectedPending: rejectedRequestIds,
            });
            return;
        }
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("Cleared")} ${removedDeviceIds.length} paired device${removedDeviceIds.length === 1 ? "" : "s"}`);
        if (opts.pending) {
            runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("Rejected")} ${rejectedRequestIds.length} pending request${rejectedRequestIds.length === 1 ? "" : "s"}`);
        }
    }));
    devicesCallOpts(devices
        .command("approve")
        .description("Approve a pending device pairing request")
        .argument("[requestId]", "Pending request id")
        .option("--latest", "Show the most recent pending request to approve explicitly", false)
        .action(async (requestId, opts) => {
        let resolvedRequestId = requestId?.trim();
        const usingImplicitSelection = !resolvedRequestId || Boolean(opts.latest);
        let selectedRequest = null;
        if (usingImplicitSelection) {
            selectedRequest = selectLatestPendingRequest((await listPairingWithFallback(opts)).pending);
            resolvedRequestId = selectedRequest?.requestId?.trim();
        }
        if (!resolvedRequestId) {
            runtime_js_1.defaultRuntime.error("No pending device pairing requests to approve");
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        if (usingImplicitSelection) {
            // Keep implicit selection preview-only. A second command with the exact
            // requestId binds the approval to the request the operator inspected.
            const req = selectedRequest;
            const approveCommand = buildExplicitApproveCommand(opts, req.requestId);
            const authReminder = formatAuthFlagReminder(opts);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({
                    selected: req,
                    approveCommand,
                    requiresAuthFlags: {
                        token: Boolean((0, string_coerce_js_1.normalizeOptionalString)(opts.token)),
                        password: Boolean((0, string_coerce_js_1.normalizeOptionalString)(opts.password)),
                    },
                });
                runtime_js_1.defaultRuntime.exit(1);
                return;
            }
            runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("Selected pending device request")} ${theme_js_1.theme.command(req.requestId)}`);
            runtime_js_1.defaultRuntime.log(`  Device: ${formatPendingDeviceIdentity(req)}`);
            const role = formatPendingRoles(req);
            if (role) {
                runtime_js_1.defaultRuntime.log(`  Role:   ${role}`);
            }
            const scopes = formatPendingScopes(req);
            if (scopes) {
                runtime_js_1.defaultRuntime.log(`  Scopes: ${scopes}`);
            }
            if (req.remoteIp) {
                runtime_js_1.defaultRuntime.log(`  IP:     ${req.remoteIp}`);
            }
            runtime_js_1.defaultRuntime.error(`Approve this exact request with: ${approveCommand}`);
            if (authReminder) {
                runtime_js_1.defaultRuntime.error(authReminder);
            }
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        const result = await approvePairingWithFallback(opts, resolvedRequestId);
        if (!result) {
            runtime_js_1.defaultRuntime.error("unknown requestId");
            runtime_js_1.defaultRuntime.exit(1);
            return;
        }
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson(result);
            return;
        }
        const deviceId = result?.device?.deviceId;
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.success("Approved")} ${theme_js_1.theme.command(deviceId ?? "ok")} ${theme_js_1.theme.muted(`(${resolvedRequestId})`)}`);
    }));
    devicesCallOpts(devices
        .command("reject")
        .description("Reject a pending device pairing request")
        .argument("<requestId>", "Pending request id")
        .action(async (requestId, opts) => {
        const result = await callGatewayCli("device.pair.reject", opts, { requestId });
        if (opts.json) {
            runtime_js_1.defaultRuntime.writeJson(result);
            return;
        }
        const deviceId = result?.deviceId;
        runtime_js_1.defaultRuntime.log(`${theme_js_1.theme.warn("Rejected")} ${theme_js_1.theme.command(deviceId ?? "ok")}`);
    }));
    devicesCallOpts(devices
        .command("rotate")
        .description("Rotate a device token for a role")
        .requiredOption("--device <id>", "Device id")
        .requiredOption("--role <role>", "Role name")
        .option("--scope <scope...>", "Scopes to attach to the token (repeatable)")
        .action(async (opts) => {
        const required = resolveRequiredDeviceRole(opts);
        if (!required) {
            return;
        }
        const result = await callGatewayCli("device.token.rotate", opts, {
            deviceId: required.deviceId,
            role: required.role,
            scopes: Array.isArray(opts.scope) ? opts.scope : undefined,
        });
        runtime_js_1.defaultRuntime.writeJson(result);
    }));
    devicesCallOpts(devices
        .command("revoke")
        .description("Revoke a device token for a role")
        .requiredOption("--device <id>", "Device id")
        .requiredOption("--role <role>", "Role name")
        .action(async (opts) => {
        const required = resolveRequiredDeviceRole(opts);
        if (!required) {
            return;
        }
        const result = await callGatewayCli("device.token.revoke", opts, {
            deviceId: required.deviceId,
            role: required.role,
        });
        runtime_js_1.defaultRuntime.writeJson(result);
    }));
}
