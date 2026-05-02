"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseScreenRecordPayload = parseScreenRecordPayload;
exports.screenRecordTempPath = screenRecordTempPath;
exports.writeScreenRecordToFile = writeScreenRecordToFile;
const path = __importStar(require("node:path"));
const nodes_camera_js_1 = require("./nodes-camera.js");
const nodes_media_utils_js_1 = require("./nodes-media-utils.js");
function parseScreenRecordPayload(value) {
    const obj = (0, nodes_media_utils_js_1.asRecord)(value);
    const format = (0, nodes_media_utils_js_1.asString)(obj.format);
    const base64 = (0, nodes_media_utils_js_1.asString)(obj.base64);
    if (!format || !base64) {
        throw new Error("invalid screen.record payload");
    }
    return {
        format,
        base64,
        durationMs: typeof obj.durationMs === "number" ? obj.durationMs : undefined,
        fps: typeof obj.fps === "number" ? obj.fps : undefined,
        screenIndex: typeof obj.screenIndex === "number" ? obj.screenIndex : undefined,
        hasAudio: typeof obj.hasAudio === "boolean" ? obj.hasAudio : undefined,
    };
}
function screenRecordTempPath(opts) {
    const { tmpDir, id, ext } = (0, nodes_media_utils_js_1.resolveTempPathParts)(opts);
    return path.join(tmpDir, `openclaw-screen-record-${id}${ext}`);
}
async function writeScreenRecordToFile(filePath, base64) {
    return (0, nodes_camera_js_1.writeBase64ToFile)(filePath, base64);
}
