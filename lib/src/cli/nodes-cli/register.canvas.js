"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNodesCanvasCommands = registerNodesCanvasCommands;
const promises_1 = __importDefault(require("node:fs/promises"));
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const nodes_camera_js_1 = require("../nodes-camera.js");
const nodes_canvas_js_1 = require("../nodes-canvas.js");
const parse_timeout_js_1 = require("../parse-timeout.js");
const a2ui_jsonl_js_1 = require("./a2ui-jsonl.js");
const cli_utils_js_1 = require("./cli-utils.js");
const rpc_js_1 = require("./rpc.js");
async function invokeCanvas(opts, command, params) {
    const nodeId = await (0, rpc_js_1.resolveNodeId)(opts, (0, string_coerce_js_1.normalizeOptionalString)(opts.node) ?? "");
    const timeoutMs = (0, parse_timeout_js_1.parseTimeoutMs)(opts.invokeTimeout);
    return await (0, rpc_js_1.callGatewayCli)("node.invoke", opts, (0, rpc_js_1.buildNodeInvokeParams)({
        nodeId,
        command,
        params,
        timeoutMs: typeof timeoutMs === "number" ? timeoutMs : undefined,
    }));
}
function registerNodesCanvasCommands(nodes) {
    const canvas = nodes
        .command("canvas")
        .description("Capture or render canvas content from a paired node");
    (0, rpc_js_1.nodesCallOpts)(canvas
        .command("snapshot")
        .description("Capture a canvas snapshot (prints MEDIA:<path>)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--format <png|jpg|jpeg>", "Image format", "jpg")
        .option("--max-width <px>", "Max width in px (optional)")
        .option("--quality <0-1>", "JPEG quality (optional)")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms (default 20000)", "20000")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas snapshot", async () => {
            const formatOpt = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(opts.format) ?? "jpg");
            const formatForParams = formatOpt === "jpg" ? "jpeg" : formatOpt === "jpeg" ? "jpeg" : "png";
            if (formatForParams !== "png" && formatForParams !== "jpeg") {
                throw new Error(`invalid format: ${String(opts.format)} (expected png|jpg|jpeg)`);
            }
            const maxWidth = opts.maxWidth ? Number.parseInt(opts.maxWidth, 10) : undefined;
            const quality = opts.quality ? Number.parseFloat(opts.quality) : undefined;
            const raw = await invokeCanvas(opts, "canvas.snapshot", {
                format: formatForParams,
                maxWidth: Number.isFinite(maxWidth) ? maxWidth : undefined,
                quality: Number.isFinite(quality) ? quality : undefined,
            });
            const res = typeof raw === "object" && raw !== null ? raw : {};
            const payload = (0, nodes_canvas_js_1.parseCanvasSnapshotPayload)(res.payload);
            const filePath = (0, nodes_canvas_js_1.canvasSnapshotTempPath)({
                ext: payload.format === "jpeg" ? "jpg" : payload.format,
            });
            await (0, nodes_camera_js_1.writeBase64ToFile)(filePath, payload.base64);
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson({ file: { path: filePath, format: payload.format } });
                return;
            }
            runtime_js_1.defaultRuntime.log(`MEDIA:${(0, utils_js_1.shortenHomePath)(filePath)}`);
        });
    }), { timeoutMs: 60000 });
    (0, rpc_js_1.nodesCallOpts)(canvas
        .command("present")
        .description("Show the canvas (optionally with a target URL/path)")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--target <urlOrPath>", "Target URL/path (optional)")
        .option("--x <px>", "Placement x coordinate")
        .option("--y <px>", "Placement y coordinate")
        .option("--width <px>", "Placement width")
        .option("--height <px>", "Placement height")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas present", async () => {
            const placement = {
                x: opts.x ? Number.parseFloat(opts.x) : undefined,
                y: opts.y ? Number.parseFloat(opts.y) : undefined,
                width: opts.width ? Number.parseFloat(opts.width) : undefined,
                height: opts.height ? Number.parseFloat(opts.height) : undefined,
            };
            const params = {};
            if (opts.target) {
                params.url = opts.target;
            }
            if (Number.isFinite(placement.x) ||
                Number.isFinite(placement.y) ||
                Number.isFinite(placement.width) ||
                Number.isFinite(placement.height)) {
                params.placement = placement;
            }
            await invokeCanvas(opts, "canvas.present", params);
            if (!opts.json) {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok("canvas present ok"));
            }
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(canvas
        .command("hide")
        .description("Hide the canvas")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas hide", async () => {
            await invokeCanvas(opts, "canvas.hide", undefined);
            if (!opts.json) {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok("canvas hide ok"));
            }
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(canvas
        .command("navigate")
        .description("Navigate the canvas to a URL")
        .argument("<url>", "Target URL/path")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (url, opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas navigate", async () => {
            await invokeCanvas(opts, "canvas.navigate", { url });
            if (!opts.json) {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok("canvas navigate ok"));
            }
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(canvas
        .command("eval")
        .description("Evaluate JavaScript in the canvas")
        .argument("[js]", "JavaScript to evaluate")
        .option("--js <code>", "JavaScript to evaluate")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (jsArg, opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas eval", async () => {
            const js = opts.js ?? jsArg;
            if (!js) {
                throw new Error("missing --js or <js>");
            }
            const raw = await invokeCanvas(opts, "canvas.eval", {
                javaScript: js,
            });
            if (opts.json) {
                runtime_js_1.defaultRuntime.writeJson(raw);
                return;
            }
            const payload = typeof raw === "object" && raw !== null
                ? raw.payload
                : undefined;
            if (payload?.result) {
                runtime_js_1.defaultRuntime.log(payload.result);
            }
            else {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok("canvas eval ok"));
            }
        });
    }));
    const a2ui = canvas.command("a2ui").description("Render A2UI content on the canvas");
    (0, rpc_js_1.nodesCallOpts)(a2ui
        .command("push")
        .description("Push A2UI JSONL to the canvas")
        .option("--jsonl <path>", "Path to JSONL payload")
        .option("--text <text>", "Render a quick A2UI text payload")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas a2ui push", async () => {
            const hasJsonl = Boolean(opts.jsonl);
            const hasText = typeof opts.text === "string";
            if (hasJsonl === hasText) {
                throw new Error("provide exactly one of --jsonl or --text");
            }
            const jsonl = hasText
                ? (0, a2ui_jsonl_js_1.buildA2UITextJsonl)(opts.text ?? "")
                : await promises_1.default.readFile(String(opts.jsonl), "utf8");
            const { version, messageCount } = (0, a2ui_jsonl_js_1.validateA2UIJsonl)(jsonl);
            if (version === "v0.9") {
                throw new Error("Detected A2UI v0.9 JSONL (createSurface). OpenClaw currently supports v0.8 only.");
            }
            await invokeCanvas(opts, "canvas.a2ui.pushJSONL", { jsonl });
            if (!opts.json) {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok(`canvas a2ui push ok (v0.8, ${messageCount} message${messageCount === 1 ? "" : "s"})`));
            }
        });
    }));
    (0, rpc_js_1.nodesCallOpts)(a2ui
        .command("reset")
        .description("Reset A2UI renderer state")
        .requiredOption("--node <idOrNameOrIp>", "Node id, name, or IP")
        .option("--invoke-timeout <ms>", "Node invoke timeout in ms")
        .action(async (opts) => {
        await (0, cli_utils_js_1.runNodesCommand)("canvas a2ui reset", async () => {
            await invokeCanvas(opts, "canvas.a2ui.reset", undefined);
            if (!opts.json) {
                const { ok } = (0, cli_utils_js_1.getNodesTheme)();
                runtime_js_1.defaultRuntime.log(ok("canvas a2ui reset ok"));
            }
        });
    }));
}
