"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.optimizeImageToPng = exports.LocalMediaAccessError = exports.getDefaultLocalRoots = void 0;
exports.loadWebMedia = loadWebMedia;
exports.loadWebMediaRaw = loadWebMediaRaw;
exports.optimizeImageToJpeg = optimizeImageToJpeg;
const node_path_1 = __importDefault(require("node:path"));
const canvas_documents_js_1 = require("../gateway/canvas-documents.js");
const globals_js_1 = require("../globals.js");
const fs_safe_js_1 = require("../infra/fs-safe.js");
const local_file_access_js_1 = require("../infra/local-file-access.js");
const utils_js_1 = require("../utils.js");
const constants_js_1 = require("./constants.js");
const fetch_js_1 = require("./fetch.js");
const image_ops_js_1 = require("./image-ops.js");
Object.defineProperty(exports, "optimizeImageToPng", { enumerable: true, get: function () { return image_ops_js_1.optimizeImageToPng; } });
const local_media_access_js_1 = require("./local-media-access.js");
Object.defineProperty(exports, "getDefaultLocalRoots", { enumerable: true, get: function () { return local_media_access_js_1.getDefaultLocalRoots; } });
Object.defineProperty(exports, "LocalMediaAccessError", { enumerable: true, get: function () { return local_media_access_js_1.LocalMediaAccessError; } });
const mime_js_1 = require("./mime.js");
function resolveWebMediaOptions(params) {
    if (typeof params.maxBytesOrOptions === "number" || params.maxBytesOrOptions === undefined) {
        return {
            maxBytes: params.maxBytesOrOptions,
            optimizeImages: params.optimizeImages,
            ssrfPolicy: params.options?.ssrfPolicy,
            localRoots: params.options?.localRoots,
        };
    }
    return {
        ...params.maxBytesOrOptions,
        optimizeImages: params.optimizeImages
            ? (params.maxBytesOrOptions.optimizeImages ?? true)
            : false,
    };
}
const HEIC_MIME_RE = /^image\/hei[cf]$/i;
const HEIC_EXT_RE = /\.(heic|heif)$/i;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:[\\/]/;
const HOST_READ_ALLOWED_DOCUMENT_MIMES = new Set([
    "application/msword",
    "application/pdf",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/csv",
    "text/markdown",
]);
// file-type returns undefined (no magic bytes) for plain-text formats like CSV and
// Markdown, so host-read needs an explicit "this really decodes as text" fallback.
const HOST_READ_TEXT_PLAIN_ALIASES = new Set(["text/csv", "text/markdown"]);
const MB = 1024 * 1024;
function getTextStats(text) {
    if (!text) {
        return { printableRatio: 0 };
    }
    let printable = 0;
    let control = 0;
    for (const char of text) {
        const code = char.codePointAt(0) ?? 0;
        if (code === 9 || code === 10 || code === 13 || code === 32) {
            printable += 1;
            continue;
        }
        if (code < 32 || (code >= 0x7f && code <= 0x9f)) {
            control += 1;
            continue;
        }
        printable += 1;
    }
    const total = printable + control;
    if (total === 0) {
        return { printableRatio: 0 };
    }
    return { printableRatio: printable / total };
}
function hasSingleByteTextShape(buffer) {
    if (buffer.length === 0) {
        return true;
    }
    let asciiText = 0;
    let control = 0;
    for (const byte of buffer) {
        if (byte === 9 || byte === 10 || byte === 13 || (byte >= 0x20 && byte <= 0x7e)) {
            asciiText += 1;
            continue;
        }
        if (byte < 0x20 || byte === 0x7f) {
            control += 1;
        }
    }
    const total = buffer.length;
    const highBytes = total - asciiText - control;
    return control === 0 && asciiText / total >= 0.7 && highBytes / total <= 0.3;
}
function decodeHostReadText(buffer) {
    if (buffer.length === 0) {
        return "";
    }
    // UTF-16 decoding is intentionally omitted: TextDecoder("utf-16le/be") never throws on
    // arbitrary byte pairs, so every byte pair is a valid (if meaningless) Unicode scalar —
    // an attacker can prepend a BOM and pass getTextStats with printableRatio≈1.0 on pure
    // binary garbage. The Latin-1 path below already covers the most common non-UTF-8
    // real-world case (Excel CSV exports with accented chars like é, ñ) while remaining
    // safe because hasSingleByteTextShape gates on byte shape *before* any decode.
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    }
    catch {
        if (!hasSingleByteTextShape(buffer)) {
            return undefined;
        }
        // WHATWG latin1 decodes common Excel-style single-byte exports via Windows-1252 mapping.
        return new TextDecoder("latin1").decode(buffer);
    }
}
function isValidatedHostReadText(buffer) {
    if (!buffer) {
        return false;
    }
    if (buffer.length === 0) {
        return true;
    }
    const text = decodeHostReadText(buffer);
    if (text === undefined) {
        return false;
    }
    const { printableRatio } = getTextStats(text);
    return printableRatio > 0.95;
}
function formatMb(bytes, digits = 2) {
    return (bytes / MB).toFixed(digits);
}
function formatCapLimit(label, cap, size) {
    return `${label} exceeds ${formatMb(cap, 0)}MB limit (got ${formatMb(size)}MB)`;
}
function formatCapReduce(label, cap, size) {
    return `${label} could not be reduced below ${formatMb(cap, 0)}MB (got ${formatMb(size)}MB)`;
}
function isHeicSource(opts) {
    if (opts.contentType && HEIC_MIME_RE.test(opts.contentType.trim())) {
        return true;
    }
    if (opts.fileName && HEIC_EXT_RE.test(opts.fileName.trim())) {
        return true;
    }
    return false;
}
function assertHostReadMediaAllowed(params) {
    const declaredMime = (0, mime_js_1.normalizeMimeType)((0, mime_js_1.mimeTypeFromFilePath)(params.filePath));
    const normalizedMime = (0, mime_js_1.normalizeMimeType)(params.contentType);
    // For extension-declared plain-text aliases such as .csv/.md, trust only the
    // text validator path. Some opaque blobs can still produce bogus binary MIME
    // hits (for example BOM-prefixed 0xFF data sniffing as audio/mpeg), and
    // host-read should reject those instead of returning early on the sniff.
    if (declaredMime && HOST_READ_TEXT_PLAIN_ALIASES.has(declaredMime)) {
        if (!params.sniffedContentType && params.buffer && isValidatedHostReadText(params.buffer)) {
            return;
        }
        throw new local_media_access_js_1.LocalMediaAccessError("path-not-allowed", "hostReadCapability permits only validated plain-text CSV/Markdown documents for local reads");
    }
    const sniffedKind = (0, mime_js_1.kindFromMime)(params.sniffedContentType);
    if (sniffedKind === "image" || sniffedKind === "audio" || sniffedKind === "video") {
        return;
    }
    const sniffedMime = (0, mime_js_1.normalizeMimeType)(params.sniffedContentType);
    if (sniffedKind === "document" &&
        sniffedMime &&
        HOST_READ_ALLOWED_DOCUMENT_MIMES.has(sniffedMime)) {
        return;
    }
    if (sniffedMime === "application/x-cfb" &&
        [".doc", ".ppt", ".xls"].includes((0, mime_js_1.getFileExtension)(params.filePath) ?? "")) {
        return;
    }
    // CSV / Markdown exception: file-type v22 returns undefined (not "text/plain") for
    // plain-text buffers that have no binary magic bytes. Allow these formats when:
    // - sniffedMime is undefined (no binary signature detected by file-type)
    // - The extension-derived MIME is text/csv or text/markdown (operator intent)
    // - The buffer decodes as actual text instead of opaque binary bytes
    if (!sniffedMime &&
        normalizedMime &&
        HOST_READ_TEXT_PLAIN_ALIASES.has(normalizedMime) &&
        params.buffer &&
        isValidatedHostReadText(params.buffer)) {
        return;
    }
    if (params.kind === "document" &&
        normalizedMime &&
        HOST_READ_ALLOWED_DOCUMENT_MIMES.has(normalizedMime)) {
        throw new local_media_access_js_1.LocalMediaAccessError("path-not-allowed", `Host-local media sends require buffer-verified media/document types (got fallback ${normalizedMime}).`);
    }
    throw new local_media_access_js_1.LocalMediaAccessError("path-not-allowed", `Host-local media sends only allow buffer-verified images, audio, video, PDF, and Office documents (got ${sniffedMime ?? normalizedMime ?? "unknown"}).`);
}
function toJpegFileName(fileName) {
    if (!fileName) {
        return undefined;
    }
    const trimmed = fileName.trim();
    if (!trimmed) {
        return fileName;
    }
    const parsed = node_path_1.default.parse(trimmed);
    if (!parsed.ext || HEIC_EXT_RE.test(parsed.ext)) {
        return node_path_1.default.format({ dir: parsed.dir, name: parsed.name || trimmed, ext: ".jpg" });
    }
    return node_path_1.default.format({ dir: parsed.dir, name: parsed.name, ext: ".jpg" });
}
function logOptimizedImage(params) {
    if (!(0, globals_js_1.shouldLogVerbose)()) {
        return;
    }
    if (params.optimized.optimizedSize >= params.originalSize) {
        return;
    }
    if (params.optimized.format === "png") {
        (0, globals_js_1.logVerbose)(`Optimized PNG (preserving alpha) from ${formatMb(params.originalSize)}MB to ${formatMb(params.optimized.optimizedSize)}MB (side<=${params.optimized.resizeSide}px)`);
        return;
    }
    (0, globals_js_1.logVerbose)(`Optimized media from ${formatMb(params.originalSize)}MB to ${formatMb(params.optimized.optimizedSize)}MB (side<=${params.optimized.resizeSide}px, q=${params.optimized.quality})`);
}
async function optimizeImageWithFallback(params) {
    const { buffer, cap, meta } = params;
    const isPng = meta?.contentType === "image/png" || meta?.fileName?.toLowerCase().endsWith(".png");
    const hasAlpha = isPng && (await (0, image_ops_js_1.hasAlphaChannel)(buffer));
    if (hasAlpha) {
        const optimized = await (0, image_ops_js_1.optimizeImageToPng)(buffer, cap);
        if (optimized.buffer.length <= cap) {
            return { ...optimized, format: "png" };
        }
        if ((0, globals_js_1.shouldLogVerbose)()) {
            (0, globals_js_1.logVerbose)(`PNG with alpha still exceeds ${formatMb(cap, 0)}MB after optimization; falling back to JPEG`);
        }
    }
    const optimized = await optimizeImageToJpeg(buffer, cap, meta);
    return { ...optimized, format: "jpeg" };
}
async function loadWebMediaInternal(mediaUrl, options = {}) {
    const { maxBytes, optimizeImages = true, ssrfPolicy, workspaceDir, localRoots, sandboxValidated = false, readFile: readFileOverride, hostReadCapability = false, } = options;
    // Strip MEDIA: prefix used by agent tools (e.g. TTS) to tag media paths.
    // Be lenient: LLM output may add extra whitespace (e.g. "  MEDIA :  /tmp/x.png").
    mediaUrl = mediaUrl.replace(/^\s*MEDIA\s*:\s*/i, "");
    // Use fileURLToPath for proper handling of file:// URLs (handles file://localhost/path, etc.)
    if (mediaUrl.startsWith("file://")) {
        try {
            mediaUrl = (0, local_file_access_js_1.safeFileURLToPath)(mediaUrl);
        }
        catch (err) {
            throw new local_media_access_js_1.LocalMediaAccessError("invalid-file-url", err.message, { cause: err });
        }
    }
    mediaUrl = (0, canvas_documents_js_1.resolveCanvasHttpPathToLocalPath)(mediaUrl) ?? mediaUrl;
    const optimizeAndClampImage = async (buffer, cap, meta) => {
        const originalSize = buffer.length;
        const optimized = await optimizeImageWithFallback({ buffer, cap, meta });
        logOptimizedImage({ originalSize, optimized });
        if (optimized.buffer.length > cap) {
            throw new Error(formatCapReduce("Media", cap, optimized.buffer.length));
        }
        const contentType = optimized.format === "png" ? "image/png" : "image/jpeg";
        const fileName = optimized.format === "jpeg" && meta && isHeicSource(meta)
            ? toJpegFileName(meta.fileName)
            : meta?.fileName;
        return {
            buffer: optimized.buffer,
            contentType,
            kind: "image",
            fileName,
        };
    };
    const clampAndFinalize = async (params) => {
        // If caller explicitly provides maxBytes, trust it (for channels that handle large files).
        // Otherwise fall back to per-kind defaults.
        const cap = maxBytes !== undefined ? maxBytes : (0, constants_js_1.maxBytesForKind)(params.kind ?? "document");
        if (params.kind === "image") {
            const isGif = params.contentType === "image/gif";
            if (isGif || !optimizeImages) {
                if (params.buffer.length > cap) {
                    throw new Error(formatCapLimit(isGif ? "GIF" : "Media", cap, params.buffer.length));
                }
                return {
                    buffer: params.buffer,
                    contentType: params.contentType,
                    kind: params.kind,
                    fileName: params.fileName,
                };
            }
            return {
                ...(await optimizeAndClampImage(params.buffer, cap, {
                    contentType: params.contentType,
                    fileName: params.fileName,
                })),
            };
        }
        if (params.buffer.length > cap) {
            throw new Error(formatCapLimit("Media", cap, params.buffer.length));
        }
        return {
            buffer: params.buffer,
            contentType: params.contentType ?? undefined,
            kind: params.kind,
            fileName: params.fileName,
        };
    };
    if (/^https?:\/\//i.test(mediaUrl)) {
        // Enforce a download cap during fetch to avoid unbounded memory usage.
        // For optimized images, allow fetching larger payloads before compression.
        const defaultFetchCap = (0, constants_js_1.maxBytesForKind)("document");
        const fetchCap = maxBytes === undefined
            ? defaultFetchCap
            : optimizeImages
                ? Math.max(maxBytes, defaultFetchCap)
                : maxBytes;
        const fetched = await (0, fetch_js_1.fetchRemoteMedia)({ url: mediaUrl, maxBytes: fetchCap, ssrfPolicy });
        const { buffer, contentType, fileName } = fetched;
        const kind = (0, mime_js_1.kindFromMime)(contentType);
        return await clampAndFinalize({ buffer, contentType, kind, fileName });
    }
    // Expand tilde paths to absolute paths (e.g., ~/Downloads/photo.jpg)
    if (mediaUrl.startsWith("~")) {
        mediaUrl = (0, utils_js_1.resolveUserPath)(mediaUrl);
    }
    if (workspaceDir && !node_path_1.default.isAbsolute(mediaUrl) && !WINDOWS_DRIVE_RE.test(mediaUrl)) {
        mediaUrl = node_path_1.default.resolve(workspaceDir, mediaUrl);
    }
    try {
        (0, local_file_access_js_1.assertNoWindowsNetworkPath)(mediaUrl, "Local media path");
    }
    catch (err) {
        throw new local_media_access_js_1.LocalMediaAccessError("network-path-not-allowed", err.message, {
            cause: err,
        });
    }
    if ((sandboxValidated || localRoots === "any") && !readFileOverride) {
        throw new local_media_access_js_1.LocalMediaAccessError("unsafe-bypass", "Refusing localRoots bypass without readFile override. Use sandboxValidated with readFile, or pass explicit localRoots.");
    }
    // Guard local reads against allowed directory roots to prevent file exfiltration.
    if (!(sandboxValidated || localRoots === "any")) {
        await (0, local_media_access_js_1.assertLocalMediaAllowed)(mediaUrl, localRoots);
    }
    // Local path
    let data;
    if (readFileOverride) {
        data = await readFileOverride(mediaUrl);
    }
    else {
        try {
            data = (await (0, fs_safe_js_1.readLocalFileSafely)({ filePath: mediaUrl })).buffer;
        }
        catch (err) {
            if (err instanceof fs_safe_js_1.SafeOpenError) {
                if (err.code === "not-found") {
                    throw new local_media_access_js_1.LocalMediaAccessError("not-found", `Local media file not found: ${mediaUrl}`, {
                        cause: err,
                    });
                }
                if (err.code === "not-file") {
                    throw new local_media_access_js_1.LocalMediaAccessError("not-file", `Local media path is not a file: ${mediaUrl}`, { cause: err });
                }
                throw new local_media_access_js_1.LocalMediaAccessError("invalid-path", `Local media path is not safe to read: ${mediaUrl}`, { cause: err });
            }
            throw err;
        }
    }
    const sniffedMime = await (0, mime_js_1.detectMime)({ buffer: data });
    const mime = await (0, mime_js_1.detectMime)({ buffer: data, filePath: mediaUrl });
    const kind = (0, mime_js_1.kindFromMime)(mime);
    if (hostReadCapability) {
        assertHostReadMediaAllowed({
            sniffedContentType: sniffedMime,
            contentType: mime,
            filePath: mediaUrl,
            kind,
            buffer: data,
        });
    }
    let fileName = node_path_1.default.basename(mediaUrl) || undefined;
    if (fileName && !node_path_1.default.extname(fileName) && mime) {
        const ext = (0, mime_js_1.extensionForMime)(mime);
        if (ext) {
            fileName = `${fileName}${ext}`;
        }
    }
    return await clampAndFinalize({
        buffer: data,
        contentType: mime,
        kind,
        fileName,
    });
}
async function loadWebMedia(mediaUrl, maxBytesOrOptions, options) {
    return await loadWebMediaInternal(mediaUrl, resolveWebMediaOptions({ maxBytesOrOptions, options, optimizeImages: true }));
}
async function loadWebMediaRaw(mediaUrl, maxBytesOrOptions, options) {
    return await loadWebMediaInternal(mediaUrl, resolveWebMediaOptions({ maxBytesOrOptions, options, optimizeImages: false }));
}
async function optimizeImageToJpeg(buffer, maxBytes, opts = {}) {
    // Try a grid of sizes/qualities until under the limit.
    let source = buffer;
    if (isHeicSource(opts)) {
        try {
            source = await (0, image_ops_js_1.convertHeicToJpeg)(buffer);
        }
        catch (err) {
            throw new Error(`HEIC image conversion failed: ${String(err)}`, { cause: err });
        }
    }
    const sides = [2048, 1536, 1280, 1024, 800];
    const qualities = [80, 70, 60, 50, 40];
    let smallest = null;
    for (const side of sides) {
        for (const quality of qualities) {
            try {
                const out = await (0, image_ops_js_1.resizeToJpeg)({
                    buffer: source,
                    maxSide: side,
                    quality,
                    withoutEnlargement: true,
                });
                const size = out.length;
                if (!smallest || size < smallest.size) {
                    smallest = { buffer: out, size, resizeSide: side, quality };
                }
                if (size <= maxBytes) {
                    return {
                        buffer: out,
                        optimizedSize: size,
                        resizeSide: side,
                        quality,
                    };
                }
            }
            catch {
                // Continue trying other size/quality combinations
            }
        }
    }
    if (smallest) {
        return {
            buffer: smallest.buffer,
            optimizedSize: smallest.size,
            resizeSide: smallest.resizeSide,
            quality: smallest.quality,
        };
    }
    throw new Error("Failed to optimize image");
}
