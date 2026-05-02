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
exports.parseCameraSnapPayload = parseCameraSnapPayload;
exports.parseCameraClipPayload = parseCameraClipPayload;
exports.cameraTempPath = cameraTempPath;
exports.writeUrlToFile = writeUrlToFile;
exports.writeBase64ToFile = writeBase64ToFile;
exports.requireNodeRemoteIp = requireNodeRemoteIp;
exports.writeCameraPayloadToFile = writeCameraPayloadToFile;
exports.writeCameraClipPayloadToFile = writeCameraClipPayloadToFile;
const fs = __importStar(require("node:fs/promises"));
const path = __importStar(require("node:path"));
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const hostname_js_1 = require("../infra/net/hostname.js");
const cli_name_js_1 = require("./cli-name.js");
const nodes_media_utils_js_1 = require("./nodes-media-utils.js");
const MAX_CAMERA_URL_DOWNLOAD_BYTES = 250 * 1024 * 1024;
function parseCameraSnapPayload(value) {
    const obj = (0, nodes_media_utils_js_1.asRecord)(value);
    const format = (0, nodes_media_utils_js_1.asString)(obj.format);
    const base64 = (0, nodes_media_utils_js_1.asString)(obj.base64);
    const url = (0, nodes_media_utils_js_1.asString)(obj.url);
    const width = (0, nodes_media_utils_js_1.asNumber)(obj.width);
    const height = (0, nodes_media_utils_js_1.asNumber)(obj.height);
    if (!format || (!base64 && !url) || width === undefined || height === undefined) {
        throw new Error("invalid camera.snap payload");
    }
    return { format, ...(base64 ? { base64 } : {}), ...(url ? { url } : {}), width, height };
}
function parseCameraClipPayload(value) {
    const obj = (0, nodes_media_utils_js_1.asRecord)(value);
    const format = (0, nodes_media_utils_js_1.asString)(obj.format);
    const base64 = (0, nodes_media_utils_js_1.asString)(obj.base64);
    const url = (0, nodes_media_utils_js_1.asString)(obj.url);
    const durationMs = (0, nodes_media_utils_js_1.asNumber)(obj.durationMs);
    const hasAudio = (0, nodes_media_utils_js_1.asBoolean)(obj.hasAudio);
    if (!format || (!base64 && !url) || durationMs === undefined || hasAudio === undefined) {
        throw new Error("invalid camera.clip payload");
    }
    return { format, ...(base64 ? { base64 } : {}), ...(url ? { url } : {}), durationMs, hasAudio };
}
function cameraTempPath(opts) {
    const { tmpDir, id, ext } = (0, nodes_media_utils_js_1.resolveTempPathParts)({
        tmpDir: opts.tmpDir,
        id: opts.id,
        ext: opts.ext,
    });
    const facingPart = opts.facing ? `-${opts.facing}` : "";
    const cliName = (0, cli_name_js_1.resolveCliName)();
    return path.join(tmpDir, `${cliName}-camera-${opts.kind}${facingPart}-${id}${ext}`);
}
async function writeUrlToFile(filePath, url, opts) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
        throw new Error(`writeUrlToFile: only https URLs are allowed, got ${parsed.protocol}`);
    }
    const expectedHost = (0, hostname_js_1.normalizeHostname)(opts.expectedHost);
    if (!expectedHost) {
        throw new Error("writeUrlToFile: expectedHost is required");
    }
    if ((0, hostname_js_1.normalizeHostname)(parsed.hostname) !== expectedHost) {
        throw new Error(`writeUrlToFile: url host ${parsed.hostname} must match node host ${opts.expectedHost}`);
    }
    const policy = {
        allowPrivateNetwork: true,
        allowedHostnames: [expectedHost],
        hostnameAllowlist: [expectedHost],
    };
    let release = async () => { };
    let bytes = 0;
    try {
        const guarded = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
            url,
            auditContext: "writeUrlToFile",
            policy,
        });
        release = guarded.release;
        const finalUrl = new URL(guarded.finalUrl);
        if (finalUrl.protocol !== "https:") {
            throw new Error(`writeUrlToFile: redirect resolved to non-https URL ${guarded.finalUrl}`);
        }
        if ((0, hostname_js_1.normalizeHostname)(finalUrl.hostname) !== expectedHost) {
            throw new Error(`writeUrlToFile: redirect host ${finalUrl.hostname} must match node host ${opts.expectedHost}`);
        }
        const res = guarded.response;
        if (!res.ok) {
            throw new Error(`failed to download ${url}: ${res.status} ${res.statusText}`);
        }
        const contentLengthRaw = res.headers.get("content-length");
        const contentLength = contentLengthRaw ? Number.parseInt(contentLengthRaw, 10) : undefined;
        if (typeof contentLength === "number" &&
            Number.isFinite(contentLength) &&
            contentLength > MAX_CAMERA_URL_DOWNLOAD_BYTES) {
            throw new Error(`writeUrlToFile: content-length ${contentLength} exceeds max ${MAX_CAMERA_URL_DOWNLOAD_BYTES}`);
        }
        const body = res.body;
        if (!body) {
            throw new Error(`failed to download ${url}: empty response body`);
        }
        const fileHandle = await fs.open(filePath, "w");
        let thrown;
        try {
            const reader = body.getReader();
            while (true) {
                const { done, value } = await reader.read();
                if (done) {
                    break;
                }
                if (!value || value.byteLength === 0) {
                    continue;
                }
                bytes += value.byteLength;
                if (bytes > MAX_CAMERA_URL_DOWNLOAD_BYTES) {
                    throw new Error(`writeUrlToFile: downloaded ${bytes} bytes, exceeds max ${MAX_CAMERA_URL_DOWNLOAD_BYTES}`);
                }
                await fileHandle.write(value);
            }
        }
        catch (err) {
            thrown = err;
        }
        finally {
            await fileHandle.close();
        }
        if (thrown) {
            await fs.unlink(filePath).catch(() => { });
            throw thrown;
        }
    }
    finally {
        await release();
    }
    return { path: filePath, bytes };
}
async function writeBase64ToFile(filePath, base64) {
    const buf = Buffer.from(base64, "base64");
    await fs.writeFile(filePath, buf);
    return { path: filePath, bytes: buf.length };
}
function requireNodeRemoteIp(remoteIp) {
    const normalized = remoteIp?.trim();
    if (!normalized) {
        throw new Error("camera URL payload requires node remoteIp");
    }
    return normalized;
}
async function writeCameraPayloadToFile(params) {
    if (params.payload.url) {
        await writeUrlToFile(params.filePath, params.payload.url, {
            expectedHost: requireNodeRemoteIp(params.expectedHost),
        });
        return;
    }
    if (params.payload.base64) {
        await writeBase64ToFile(params.filePath, params.payload.base64);
        return;
    }
    throw new Error(params.invalidPayloadMessage ?? "invalid camera payload");
}
async function writeCameraClipPayloadToFile(params) {
    const filePath = cameraTempPath({
        kind: "clip",
        facing: params.facing,
        ext: params.payload.format,
        tmpDir: params.tmpDir,
        id: params.id,
    });
    await writeCameraPayloadToFile({
        filePath,
        payload: params.payload,
        expectedHost: params.expectedHost,
        invalidPayloadMessage: "invalid camera.clip payload",
    });
    return filePath;
}
