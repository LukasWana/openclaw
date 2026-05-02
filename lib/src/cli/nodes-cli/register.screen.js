"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesScreenCommands = registerNodesScreenCommands;
const runtime_js_1 = require("../../runtime.js");
const utils_js_1 = require("../../utils.js");
const nodes_screen_js_1 = require("../nodes-screen.js");
const parse_duration_js_1 = require("../parse-duration.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
function registerNodesScreenCommands(nodes) {
    const screen = nodes
        .command("screen")
        .description("Capture screen recordings from a paired node");
    (0, rpc_js_1.nodesCallOpts)(screen
        .command("record")
        .description("Capture a short screen recording from a node (prints MEDIA:<path>)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--screen <index>", "Screen index (0 = primary)", "0")
        .option("--duration <ms|10s>", "Clip duration (ms or 10s)", "10000")
        .option("--fps <fps>", "Frames per second", "10")
        .option("--no-audio", "Disable microphone audio capture")
        .option("--out <path>", "Output path")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 120000)", "120000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("screen record", async () => {
            const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, opts.node ?? "");
            const durationMs = (0, parse_duration_js_1.parseDurationMs)(opts.duration ?? "");
            const screenIndex = Number.parseInt(opts.screen ?? "0", 10);
            const fps = Number.parseFloat(opts.fps ?? "10");
            const timeoutMs = opts.invokeTimeout
                ? Number.parseInt(opts.invokeTimeout, 10)
                : undefined;
            const invokeParams = (0, rpc_js_1.buildNodeInvokeParams)({
                nodeId,
                command: "screen.record",
                params: {
                    durationMs: Number.isFinite(durationMs) ? durationMs : undefined,
                    screenIndex: Number.isFinite(screenIndex) ? screenIndex : undefined,
                    fps: Number.isFinite(fps) ? fps : undefined,
                    format: "mp4",
                    includeAudio: opts.audio !== false,
                },
                timeoutMs,
            });
            const raw = await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, invokeParams);
            const res = typeof raw === "object" && raw !== null ? raw : {};
            const parsed = (0, nodes_screen_js_1.parseScreenRecordPayload)(res.payload);
            const filePath = opts.out ?? (0, nodes_screen_js_1.screenRecordTempPath)({ ext: parsed.format || "mp4" });
            const written = await (0, nodes_screen_js_1.writeScreenRecordToFile)(filePath, parsed.base64);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({
                    file: {
                        path: written.path,
                        durationMs: parsed.durationMs,
                        fps: parsed.fps,
                        screenIndex: parsed.screenIndex,
                        hasAudio: parsed.hasAudio,
                    },
                });
                return;
            }
            runtime_js_1.defaultRuntime.log(`MEDIA:${(0, utils_js_1.shortenHomePath)(written.path)}`);
        });
    }), { timeoutMs: 180000 });
}
