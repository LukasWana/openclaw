"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCanvasTool = createCanvasTool;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const typebox_1 = require("@sinclair/typebox");
const nodes_camera_js_1 = require("../../cli/nodes-camera.js");
const nodes_canvas_js_1 = require("../../cli/nodes-canvas.js");
const globals_js_1 = require("../../globals.js");
const inbound_path_policy_js_1 = require("../../media/inbound-path-policy.js");
const local_roots_js_1 = require("../../media/local-roots.js");
const mime_js_1 = require("../../media/mime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const image_sanitization_js_1 = require("../image-sanitization.js");
const typebox_js_1 = require("../schema/typebox.js");
const common_js_1 = require("./common.js");
const gateway_js_1 = require("./gateway.js");
const nodes_utils_js_1 = require("./nodes-utils.js");
const CANVAS_ACTIONS = [
    "present",
    "hide",
    "navigate",
    "eval",
    "snapshot",
    "a2ui_push",
    "a2ui_reset",
];
const CANVAS_SNAPSHOT_FORMATS = ["png", "jpg", "jpeg"];
async function readJsonlFromPath(jsonlPath) {
    const trimmed = jsonlPath.trim();
    if (!trimmed) {
        return "";
    }
    const resolved = node_path_1.default.resolve(trimmed);
    const roots = (0, local_roots_js_1.getDefaultMediaLocalRoots)();
    if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({ filePath: resolved, roots })) {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`Blocked canvas jsonlPath outside allowed roots: ${resolved}`);
        }
        throw new Error("jsonlPath outside allowed roots");
    }
    const canonical = await promises_1.default.realpath(resolved).catch(() => resolved);
    if (!(0, inbound_path_policy_js_1.isInboundPathAllowed)({ filePath: canonical, roots })) {
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`Blocked canvas jsonlPath outside allowed roots: ${canonical}`);
        }
        throw new Error("jsonlPath outside allowed roots");
    }
    return await promises_1.default.readFile(canonical, "utf8");
}
// Flattened schema: runtime validates per-action requirements.
const CanvasToolSchema = typebox_1.Type.Object({
    action: (0, typebox_js_1.stringEnum)(CANVAS_ACTIONS),
    gatewayUrl: typebox_1.Type.Optional(typebox_1.Type.String()),
    gatewayToken: typebox_1.Type.Optional(typebox_1.Type.String()),
    timeoutMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    node: typebox_1.Type.Optional(typebox_1.Type.String()),
    // present
    target: typebox_1.Type.Optional(typebox_1.Type.String()),
    x: typebox_1.Type.Optional(typebox_1.Type.Number()),
    y: typebox_1.Type.Optional(typebox_1.Type.Number()),
    width: typebox_1.Type.Optional(typebox_1.Type.Number()),
    height: typebox_1.Type.Optional(typebox_1.Type.Number()),
    // navigate
    url: typebox_1.Type.Optional(typebox_1.Type.String()),
    // eval
    javaScript: typebox_1.Type.Optional(typebox_1.Type.String()),
    // snapshot
    outputFormat: (0, typebox_js_1.optionalStringEnum)(CANVAS_SNAPSHOT_FORMATS),
    maxWidth: typebox_1.Type.Optional(typebox_1.Type.Number()),
    quality: typebox_1.Type.Optional(typebox_1.Type.Number()),
    delayMs: typebox_1.Type.Optional(typebox_1.Type.Number()),
    // a2ui_push
    jsonl: typebox_1.Type.Optional(typebox_1.Type.String()),
    jsonlPath: typebox_1.Type.Optional(typebox_1.Type.String()),
});
function createCanvasTool(options) {
    const imageSanitization = (0, image_sanitization_js_1.resolveImageSanitizationLimits)(options?.config);
    return {
        label: "Canvas",
        name: "canvas",
        description: "Control node canvases (present/hide/navigate/eval/snapshot/A2UI). Use snapshot to capture the rendered UI.",
        parameters: CanvasToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const action = (0, common_js_1.readStringParam)(params, "action", { required: true });
            const gatewayOpts = (0, gateway_js_1.readGatewayCallOptions)(params);
            const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(gatewayOpts, (0, common_js_1.readStringParam)(params, "node", { trim: true }), true);
            const invoke = async (command, invokeParams) => await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
                nodeId,
                command,
                params: invokeParams,
                idempotencyKey: node_crypto_1.default.randomUUID(),
            });
            switch (action) {
                case "present": {
                    const placement = {
                        x: typeof params.x === "number" ? params.x : undefined,
                        y: typeof params.y === "number" ? params.y : undefined,
                        width: typeof params.width === "number" ? params.width : undefined,
                        height: typeof params.height === "number" ? params.height : undefined,
                    };
                    const invokeParams = {};
                    // Accept both `target` and `url` for present to match common caller expectations.
                    // `target` remains the canonical field for CLI compatibility.
                    const presentTarget = (0, common_js_1.readStringParam)(params, "target", { trim: true }) ??
                        (0, common_js_1.readStringParam)(params, "url", { trim: true });
                    if (presentTarget) {
                        invokeParams.url = presentTarget;
                    }
                    if (Number.isFinite(placement.x) ||
                        Number.isFinite(placement.y) ||
                        Number.isFinite(placement.width) ||
                        Number.isFinite(placement.height)) {
                        invokeParams.placement = placement;
                    }
                    await invoke("canvas.present", invokeParams);
                    return (0, common_js_1.jsonResult)({ ok: true });
                }
                case "hide":
                    await invoke("canvas.hide", undefined);
                    return (0, common_js_1.jsonResult)({ ok: true });
                case "navigate": {
                    // Support `target` as an alias so callers can reuse the same field across present/navigate.
                    const url = (0, common_js_1.readStringParam)(params, "url", { trim: true }) ??
                        (0, common_js_1.readStringParam)(params, "target", { required: true, trim: true, label: "url" });
                    await invoke("canvas.navigate", { url });
                    return (0, common_js_1.jsonResult)({ ok: true });
                }
                case "eval": {
                    const javaScript = (0, common_js_1.readStringParam)(params, "javaScript", {
                        required: true,
                    });
                    const raw = (await invoke("canvas.eval", { javaScript }));
                    const result = raw?.payload?.result;
                    if (result) {
                        return {
                            content: [{ type: "text", text: result }],
                            details: { result },
                        };
                    }
                    return (0, common_js_1.jsonResult)({ ok: true });
                }
                case "snapshot": {
                    const formatRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.outputFormat) || "png";
                    const format = formatRaw === "jpg" || formatRaw === "jpeg" ? "jpeg" : "png";
                    const maxWidth = typeof params.maxWidth === "number" && Number.isFinite(params.maxWidth)
                        ? params.maxWidth
                        : undefined;
                    const quality = typeof params.quality === "number" && Number.isFinite(params.quality)
                        ? params.quality
                        : undefined;
                    const raw = (await invoke("canvas.snapshot", {
                        format,
                        maxWidth,
                        quality,
                    }));
                    const payload = (0, nodes_canvas_js_1.parseCanvasSnapshotPayload)(raw?.payload);
                    const filePath = (0, nodes_canvas_js_1.canvasSnapshotTempPath)({
                        ext: payload.format === "jpeg" ? "jpg" : payload.format,
                    });
                    await (0, nodes_camera_js_1.writeBase64ToFile)(filePath, payload.base64);
                    const mimeType = (0, mime_js_1.imageMimeFromFormat)(payload.format) ?? "image/png";
                    return await (0, common_js_1.imageResult)({
                        label: "canvas:snapshot",
                        path: filePath,
                        base64: payload.base64,
                        mimeType,
                        details: { format: payload.format },
                        imageSanitization,
                    });
                }
                case "a2ui_push": {
                    const jsonl = typeof params.jsonl === "string" && params.jsonl.trim()
                        ? params.jsonl
                        : typeof params.jsonlPath === "string" && params.jsonlPath.trim()
                            ? await readJsonlFromPath(params.jsonlPath)
                            : "";
                    if (!jsonl.trim()) {
                        throw new Error("jsonl or jsonlPath required");
                    }
                    await invoke("canvas.a2ui.pushJSONL", { jsonl });
                    return (0, common_js_1.jsonResult)({ ok: true });
                }
                case "a2ui_reset":
                    await invoke("canvas.a2ui.reset", undefined);
                    return (0, common_js_1.jsonResult)({ ok: true });
                default:
                    throw new Error(`Unknown action: ${action}`);
            }
        },
    };
}
