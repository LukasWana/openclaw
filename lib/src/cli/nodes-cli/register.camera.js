"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesCameraCommands = registerNodesCameraCommands;
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const table_js_1 = require("../../terminal/table.js");
const utils_js_1 = require("../../utils.js");
const nodes_camera_js_1 = require("../nodes-camera.js");
const parse_duration_js_1 = require("../parse-duration.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
const parseFacing = (value) => {
    const v = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(value) ?? "");
    if (v === "front" || v === "back") {
        return v;
    }
    throw new Error(`invalid facing: ${value} (expected front|back)`);
};
function getGatewayInvokePayload(raw) {
    return typeof raw === "object" && raw !== null
        ? raw.payload
        : undefined;
}
function registerNodesCameraCommands(nodes) {
    const camera = nodes.command("camera").description("Capture camera media from a paired node");
    (0, rpc_js_1.nodesCallOpts)(camera
        .command("list")
        .description("List available cameras on a node")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("camera list", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, opts.node ?? "");
            const raw = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, (0, rpc_js_1.buildNodeInvokeParams)({
                nodeId,
                command: "camera.list",
                params: {},
            }));
            const res = typeof raw === "object" && raw !== null ? raw : {};
            const payload = typeof res.payload === "object" && res.payload !== null
                ? res.payload
                : {};
            const devices = Array.isArray(payload.devices) ? payload.devices : [];
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(devices);
                return;
            }
            if (devices.length === 0) {
                const { muted } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(muted("No cameras reported."));
                return;
            }
            const { heading, muted } = (0, cli_utils_js_1.getNodesTheme)();
            const tableWidth = (0, table_js_1.getTerminalTableWidth)();
            const rows = devices.map((device) => ({
                Name: typeof device.name === "string" ? device.name : "Unknown Camera",
                Position: typeof device.position === "string" ? device.position : muted("unspecified"),
                ID: typeof device.id === "string" ? device.id : "",
            }));
            runtime_js_1.defaultRuntime.log(heading("Cameras"));
            runtime_js_1.defaultRuntime.log((0, table_js_1.renderTable)({
                width: tableWidth,
                columns: [
                    { key: "Name", header: "Name", minWidth: 14, flex: true },
                    { key: "Position", header: "Position", minWidth: 10 },
                    { key: "ID", header: "ID", minWidth: 10, flex: true },
                ],
                rows,
            }).trimEnd());
        });
    }), { timeoutMs: 60000 });
    (0, rpc_js_1.nodesCallOpts)(camera
        .command("snap")
        .description("Capture a photo from a node camera (prints MEDIA:<path>)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--facing <front|back|both>", "Camera facing", "both")
        .option("--device-id <id>", "Camera device id (from nodes camera list)")
        .option("--max-width <px>", "Max width in px (optional)")
        .option("--quality <0-1>", "JPEG quality (default 0.9)")
        .option("--delay-ms <ms>", "Delay before capture in ms (macOS default 2000)")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 20000)", "20000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("camera snap", async () => {
            const node = await (0, rpc_js_1.resolveNode)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const nodeId = node.nodeId;
            const facingOpt = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(opts.facing) ?? "both");
            const facings = facingOpt === "both"
                ? ["front", "back"]
                : facingOpt === "front" || facingOpt === "back"
                    ? [facingOpt]
                    : (() => {
                        throw new Error(`invalid facing: ${String(opts.facing)} (expected front|back|both)`);
                    })();
            const maxWidth = opts.maxWidth ? Number.parseInt(opts.maxWidth, 10) : undefined;
            const quality = opts.quality ? Number.parseFloat(opts.quality) : undefined;
            const delayMs = opts.delayMs ? Number.parseInt(opts.delayMs, 10) : undefined;
            const deviceId = (0, string_coerce_js_1.normalizeOptionalString)(opts.deviceId);
            if (deviceId && facings.length > 1) {
                throw new Error("facing=both is not allowed when --device-id is set");
            }
            const timeoutMs = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const results = [];
            for (const facing of facings) {
                const invokeParams = (0, rpc_js_1.buildNodeInvokeParams)({
                    nodeId,
                    command: "camera.snap",
                    params: {
                        facing,
                        maxWidth: Number.isFinite(maxWidth) ? maxWidth : undefined,
                        quality: Number.isFinite(quality) ? quality : undefined,
                        format: "jpg",
                        delayMs: Number.isFinite(delayMs) ? delayMs : undefined,
                        deviceId: deviceId || undefined,
                    },
                    timeoutMs,
                });
                const raw = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
                const payload = (0, nodes_camera_js_1.parseCameraSnapPayload)(getGatewayInvokePayload(raw));
                const filePath = (0, nodes_camera_js_1.cameraTempPath)({
                    kind: "snap",
                    facing,
                    ext: payload.format === "jpeg" ? "jpg" : payload.format,
                });
                await (0, nodes_camera_js_1.writeCameraPayloadToFile)({
                    filePath,
                    payload,
                    expectedHost: node.remoteIp,
                    invalidPayloadMessage: "invalid camera.snap payload",
                });
                results.push({
                    facing,
                    path: filePath,
                    width: payload.width,
                    height: payload.height,
                });
            }
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ files: results });
                return;
            }
            runtime_js_1.defaultRuntime.log(results.map((r) => `MEDIA:${(0, utils_js_1.shortenHomePath)(r.path)}`).join("\n"));
        });
    }), { timeoutMs: 60000 });
    (0, rpc_js_1.nodesCallOpts)(camera
        .command("clip")
        .description("Capture a short video clip from a node camera (prints MEDIA:<path>)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--facing <front|back>", "Camera facing", "front")
        .option("--device-id <id>", "Camera device id (from nodes camera list)")
        .option("--duration <ms|10s|1m>", "Duration (default 3000ms; supports ms/s/m, e.g. 10s)", "3000")
        .option("--no-audio", "Disable audio capture")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 90000)", "90000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("camera clip", async () => {
            const node = await (0, rpc_js_1.resolveNode)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
            const nodeId = node.nodeId;
            const facing = parseFacing(opts.facing ?? "front");
            const durationMs = (0, parse_duration_js_1.parseDurationMs)(opts.duration ?? "3000");
            const includeAudio = opts.audio !== false;
            const timeoutMs = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const deviceId = (0, string_coerce_js_1.normalizeOptionalString)(opts.deviceId);
            const invokeParams = (0, rpc_js_1.buildNodeInvokeParams)({
                nodeId,
                command: "camera.clip",
                params: {
                    facing,
                    durationMs: Number.isFinite(durationMs) ? durationMs : undefined,
                    includeAudio,
                    format: "mp4",
                    deviceId: deviceId || undefined,
                },
                timeoutMs,
            });
            const raw = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
            const payload = (0, nodes_camera_js_1.parseCameraClipPayload)(getGatewayInvokePayload(raw));
            const filePath = await (0, nodes_camera_js_1.writeCameraClipPayloadToFile)({
                payload,
                facing,
                expectedHost: node.remoteIp,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({
                    file: {
                        facing,
                        path: filePath,
                        durationMs: payload.durationMs,
                        hasAudio: payload.hasAudio,
                    },
                });
                return;
            }
            runtime_js_1.defaultRuntime.log(`MEDIA:${(0, utils_js_1.shortenHomePath)(filePath)}`);
        });
    }), { timeoutMs: 90000 });
}
