"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MEDIA_INVOKE_ACTIONS = void 0;
exports.executeNodeMediaAction = executeNodeMediaAction;
const node_crypto_1 = __importDefault(require("node:crypto"));
const nodes_camera_js_1 = require("../../cli/nodes-camera.js");
const nodes_screen_js_1 = require("../../cli/nodes-screen.js");
const parse_duration_js_1 = require("../../cli/parse-duration.js");
const mime_js_1 = require("../../media/mime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const tool_images_js_1 = require("../tool-images.js");
const gateway_js_1 = require("./gateway.js");
const nodes_utils_js_1 = require("./nodes-utils.js");
exports.MEDIA_INVOKE_ACTIONS = {
    "camera.snap": "camera_snap",
    "camera.clip": "camera_clip",
    "photos.latest": "photos_latest",
    "screen.record": "screen_record",
};
async function executeNodeMediaAction(input) {
    switch (input.action) {
        case "camera_snap":
            return await executeCameraSnap(input);
        case "photos_latest":
            return await executePhotosLatest(input);
        case "camera_clip":
            return await executeCameraClip(input);
        case "screen_record":
            return await executeScreenRecord(input);
    }
    throw new Error("Unsupported node media action");
}
async function executeCameraSnap({ params, gatewayOpts, modelHasVision, imageSanitization, }) {
    const node = requireString(params, "node");
    const resolvedNode = await (0, nodes_utils_js_1.resolveNode)(gatewayOpts, node);
    const nodeId = resolvedNode.nodeId;
    const facingRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.facing) || "front";
    const facings = facingRaw === "both"
        ? ["front", "back"]
        : facingRaw === "front" || facingRaw === "back"
            ? [facingRaw]
            : (() => {
                throw new Error("invalid facing (front|back|both)");
            })();
    const maxWidth = typeof params.maxWidth === "number" && Number.isFinite(params.maxWidth)
        ? params.maxWidth
        : 1600;
    const quality = typeof params.quality === "number" && Number.isFinite(params.quality) ? params.quality : 0.95;
    const delayMs = typeof params.delayMs === "number" && Number.isFinite(params.delayMs)
        ? params.delayMs
        : undefined;
    const deviceId = typeof params.deviceId === "string" && params.deviceId.trim()
        ? params.deviceId.trim()
        : undefined;
    if (deviceId && facings.length > 1) {
        throw new Error("facing=both is not allowed when deviceId is set");
    }
    const content = [];
    const details = [];
    for (const facing of facings) {
        const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
            nodeId,
            command: "camera.snap",
            params: {
                facing,
                maxWidth,
                quality,
                format: "jpg",
                delayMs,
                deviceId,
            },
            idempotencyKey: node_crypto_1.default.randomUUID(),
        });
        const payload = (0, nodes_camera_js_1.parseCameraSnapPayload)(raw?.payload);
        const normalizedFormat = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(payload.format);
        if (normalizedFormat !== "jpg" && normalizedFormat !== "jpeg" && normalizedFormat !== "png") {
            throw new Error(`unsupported camera.snap format: ${payload.format}`);
        }
        const isJpeg = normalizedFormat === "jpg" || normalizedFormat === "jpeg";
        const filePath = (0, nodes_camera_js_1.cameraTempPath)({
            kind: "snap",
            facing,
            ext: isJpeg ? "jpg" : "png",
        });
        await (0, nodes_camera_js_1.writeCameraPayloadToFile)({
            filePath,
            payload,
            expectedHost: resolvedNode.remoteIp,
            invalidPayloadMessage: "invalid camera.snap payload",
        });
        if (modelHasVision && payload.base64) {
            content.push({
                type: "image",
                data: payload.base64,
                mimeType: (0, mime_js_1.imageMimeFromFormat)(payload.format) ?? (isJpeg ? "image/jpeg" : "image/png"),
            });
        }
        details.push({
            facing,
            path: filePath,
            width: payload.width,
            height: payload.height,
        });
    }
    return await (0, tool_images_js_1.sanitizeToolResultImages)({
        content,
        details: {
            snaps: details,
            media: {
                mediaUrls: details
                    .map((entry) => entry.path)
                    .filter((path) => typeof path === "string"),
            },
        },
    }, "nodes:camera_snap", imageSanitization);
}
async function executePhotosLatest({ params, gatewayOpts, modelHasVision, imageSanitization, }) {
    const node = requireString(params, "node");
    const resolvedNode = await (0, nodes_utils_js_1.resolveNode)(gatewayOpts, node);
    const nodeId = resolvedNode.nodeId;
    const limitRaw = typeof params.limit === "number" && Number.isFinite(params.limit)
        ? Math.floor(params.limit)
        : DEFAULT_PHOTOS_LIMIT;
    const limit = Math.max(1, Math.min(limitRaw, MAX_PHOTOS_LIMIT));
    const maxWidth = typeof params.maxWidth === "number" && Number.isFinite(params.maxWidth)
        ? params.maxWidth
        : DEFAULT_PHOTOS_MAX_WIDTH;
    const quality = typeof params.quality === "number" && Number.isFinite(params.quality)
        ? params.quality
        : DEFAULT_PHOTOS_QUALITY;
    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
        nodeId,
        command: "photos.latest",
        params: {
            limit,
            maxWidth,
            quality,
        },
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    const payload = raw?.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)
        ? raw.payload
        : {};
    const photos = Array.isArray(payload.photos) ? payload.photos : [];
    if (photos.length === 0) {
        return await (0, tool_images_js_1.sanitizeToolResultImages)({
            content: [],
            details: [],
        }, "nodes:photos_latest", imageSanitization);
    }
    const content = [];
    const details = [];
    for (const [index, photoRaw] of photos.entries()) {
        const photo = (0, nodes_camera_js_1.parseCameraSnapPayload)(photoRaw);
        const normalizedFormat = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(photo.format);
        if (normalizedFormat !== "jpg" && normalizedFormat !== "jpeg" && normalizedFormat !== "png") {
            throw new Error(`unsupported photos.latest format: ${photo.format}`);
        }
        const isJpeg = normalizedFormat === "jpg" || normalizedFormat === "jpeg";
        const filePath = (0, nodes_camera_js_1.cameraTempPath)({
            kind: "snap",
            ext: isJpeg ? "jpg" : "png",
            id: node_crypto_1.default.randomUUID(),
        });
        await (0, nodes_camera_js_1.writeCameraPayloadToFile)({
            filePath,
            payload: photo,
            expectedHost: resolvedNode.remoteIp,
            invalidPayloadMessage: "invalid photos.latest payload",
        });
        if (modelHasVision && photo.base64) {
            content.push({
                type: "image",
                data: photo.base64,
                mimeType: (0, mime_js_1.imageMimeFromFormat)(photo.format) ?? (isJpeg ? "image/jpeg" : "image/png"),
            });
        }
        const createdAt = photoRaw && typeof photoRaw === "object" && !Array.isArray(photoRaw)
            ? photoRaw.createdAt
            : undefined;
        details.push({
            index,
            path: filePath,
            width: photo.width,
            height: photo.height,
            ...(typeof createdAt === "string" ? { createdAt } : {}),
        });
    }
    return await (0, tool_images_js_1.sanitizeToolResultImages)({
        content,
        details: {
            photos: details,
            media: {
                mediaUrls: details
                    .map((entry) => entry.path)
                    .filter((path) => typeof path === "string"),
            },
        },
    }, "nodes:photos_latest", imageSanitization);
}
async function executeCameraClip({ params, gatewayOpts, }) {
    const node = requireString(params, "node");
    const resolvedNode = await (0, nodes_utils_js_1.resolveNode)(gatewayOpts, node);
    const nodeId = resolvedNode.nodeId;
    const facing = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.facing) || "front";
    if (facing !== "front" && facing !== "back") {
        throw new Error("invalid facing (front|back)");
    }
    const durationMs = typeof params.durationMs === "number" && Number.isFinite(params.durationMs)
        ? params.durationMs
        : typeof params.duration === "string"
            ? (0, parse_duration_js_1.parseDurationMs)(params.duration)
            : 3000;
    const includeAudio = typeof params.includeAudio === "boolean" ? params.includeAudio : true;
    const deviceId = typeof params.deviceId === "string" && params.deviceId.trim()
        ? params.deviceId.trim()
        : undefined;
    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
        nodeId,
        command: "camera.clip",
        params: {
            facing,
            durationMs,
            includeAudio,
            format: "mp4",
            deviceId,
        },
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    const payload = (0, nodes_camera_js_1.parseCameraClipPayload)(raw?.payload);
    const filePath = await (0, nodes_camera_js_1.writeCameraClipPayloadToFile)({
        payload,
        facing,
        expectedHost: resolvedNode.remoteIp,
    });
    return {
        content: [{ type: "text", text: `FILE:${filePath}` }],
        details: {
            facing,
            path: filePath,
            durationMs: payload.durationMs,
            hasAudio: payload.hasAudio,
        },
    };
}
async function executeScreenRecord({ params, gatewayOpts, }) {
    const node = requireString(params, "node");
    const nodeId = await (0, nodes_utils_js_1.resolveNodeId)(gatewayOpts, node);
    const durationMs = Math.min(typeof params.durationMs === "number" && Number.isFinite(params.durationMs)
        ? params.durationMs
        : typeof params.duration === "string"
            ? (0, parse_duration_js_1.parseDurationMs)(params.duration)
            : 10000, 300000);
    const fps = typeof params.fps === "number" && Number.isFinite(params.fps) ? params.fps : 10;
    const screenIndex = typeof params.screenIndex === "number" && Number.isFinite(params.screenIndex)
        ? params.screenIndex
        : 0;
    const includeAudio = typeof params.includeAudio === "boolean" ? params.includeAudio : true;
    const raw = await (0, gateway_js_1.callGatewayTool)("node.invoke", gatewayOpts, {
        nodeId,
        command: "screen.record",
        params: {
            durationMs,
            screenIndex,
            fps,
            format: "mp4",
            includeAudio,
        },
        idempotencyKey: node_crypto_1.default.randomUUID(),
    });
    const payload = (0, nodes_screen_js_1.parseScreenRecordPayload)(raw?.payload);
    const filePath = typeof params.outPath === "string" && params.outPath.trim()
        ? params.outPath.trim()
        : (0, nodes_screen_js_1.screenRecordTempPath)({ ext: payload.format || "mp4" });
    const written = await (0, nodes_screen_js_1.writeScreenRecordToFile)(filePath, payload.base64);
    return {
        content: [{ type: "text", text: `FILE:${written.path}` }],
        details: {
            path: written.path,
            durationMs: payload.durationMs,
            fps: payload.fps,
            screenIndex: payload.screenIndex,
            hasAudio: payload.hasAudio,
        },
    };
}
function requireString(params, key) {
    const raw = params[key];
    if (typeof raw !== "string" || raw.trim().length === 0) {
        throw new Error(`${key} required`);
    }
    return raw.trim();
}
const DEFAULT_PHOTOS_LIMIT = 1;
const MAX_PHOTOS_LIMIT = 20;
const DEFAULT_PHOTOS_MAX_WIDTH = 1600;
const DEFAULT_PHOTOS_QUALITY = 0.85;
