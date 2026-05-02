"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWebchatAudioContentBlocksFromReplyPayloads = buildWebchatAudioContentBlocksFromReplyPayloads;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const local_file_access_js_1 = require("../../infra/local-file-access.js");
const local_media_access_js_1 = require("../../media/local-media-access.js");
const mime_js_1 = require("../../media/mime.js");
const reply_payload_js_1 = require("../../plugin-sdk/reply-payload.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
/** Cap embedded audio size to avoid multi‑MB payloads on the chat WebSocket. */
const MAX_WEBCHAT_AUDIO_BYTES = 15 * 1024 * 1024;
const MIME_BY_EXT = {
    ".aac": "audio/aac",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".oga": "audio/ogg",
    ".ogg": "audio/ogg",
    ".opus": "audio/opus",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
};
/** Map `mediaUrl` strings to an absolute filesystem path for local embedding (plain paths or `file:` URLs). */
function resolveLocalMediaPathForEmbedding(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    if (/^data:/i.test(trimmed)) {
        return null;
    }
    if (/^https?:/i.test(trimmed)) {
        return null;
    }
    if (trimmed.startsWith("file:")) {
        try {
            const p = (0, local_file_access_js_1.safeFileURLToPath)(trimmed);
            if (!node_path_1.default.isAbsolute(p)) {
                return null;
            }
            return p;
        }
        catch {
            return null;
        }
    }
    if (!node_path_1.default.isAbsolute(trimmed)) {
        return null;
    }
    try {
        (0, local_file_access_js_1.assertNoWindowsNetworkPath)(trimmed, "Local media path");
    }
    catch {
        return null;
    }
    return trimmed;
}
/** Returns a readable local file path when it is a regular file and within the size cap (single stat before read). */
async function resolveLocalAudioFileForEmbedding(raw, options) {
    const resolved = resolveLocalMediaPathForEmbedding(raw);
    if (!resolved) {
        return null;
    }
    if (!(0, mime_js_1.isAudioFileName)(resolved)) {
        return null;
    }
    try {
        await (0, local_media_access_js_1.assertLocalMediaAllowed)(resolved, options?.localRoots);
        const st = node_fs_1.default.statSync(resolved);
        if (!st.isFile() || st.size > MAX_WEBCHAT_AUDIO_BYTES) {
            return null;
        }
        return resolved;
    }
    catch (err) {
        if (err instanceof local_media_access_js_1.LocalMediaAccessError) {
            options?.onLocalAudioAccessDenied?.(err);
        }
        return null;
    }
}
function mimeTypeForPath(filePath) {
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(filePath));
    return MIME_BY_EXT[ext] ?? "audio/mpeg";
}
/**
 * Build Control UI / transcript `content` blocks for local TTS (or other) audio files
 * referenced by slash-command / agent replies when the webchat path only had text aggregation.
 */
async function buildWebchatAudioContentBlocksFromReplyPayloads(payloads, options) {
    const seen = new Set();
    const blocks = [];
    for (const payload of payloads) {
        const parts = (0, reply_payload_js_1.resolveSendableOutboundReplyParts)(payload);
        for (const raw of parts.mediaUrls) {
            const url = raw.trim();
            if (!url) {
                continue;
            }
            const resolved = await resolveLocalAudioFileForEmbedding(url, options);
            if (!resolved || seen.has(resolved)) {
                continue;
            }
            seen.add(resolved);
            const block = tryReadLocalAudioContentBlock(resolved);
            if (block) {
                blocks.push(block);
            }
        }
    }
    return blocks;
}
function tryReadLocalAudioContentBlock(filePath) {
    try {
        const buf = node_fs_1.default.readFileSync(filePath);
        if (buf.length > MAX_WEBCHAT_AUDIO_BYTES) {
            return null;
        }
        const mediaType = mimeTypeForPath(filePath);
        const base64Data = buf.toString("base64");
        return {
            type: "audio",
            source: { type: "base64", media_type: mediaType, data: base64Data },
        };
    }
    catch {
        return null;
    }
}
