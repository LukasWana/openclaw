"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMimeType = normalizeMimeType;
exports.getFileExtension = getFileExtension;
exports.mimeTypeFromFilePath = mimeTypeFromFilePath;
exports.isAudioFileName = isAudioFileName;
exports.detectMime = detectMime;
exports.extensionForMime = extensionForMime;
exports.isGifMedia = isGifMedia;
exports.imageMimeFromFormat = imageMimeFromFormat;
exports.kindFromMime = kindFromMime;
const node_path_1 = __importDefault(require("node:path"));
const file_type_1 = require("file-type");
const constants_js_1 = require("./constants.js");
// Map common mimes to preferred file extensions.
const EXT_BY_MIME = {
    "image/heic": ".heic",
    "image/heif": ".heif",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "audio/ogg": ".ogg",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/flac": ".flac",
    "audio/aac": ".aac",
    "audio/opus": ".opus",
    "audio/x-m4a": ".m4a",
    "audio/mp4": ".m4a",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "application/pdf": ".pdf",
    "application/json": ".json",
    "application/zip": ".zip",
    "application/gzip": ".gz",
    "application/x-tar": ".tar",
    "application/x-7z-compressed": ".7z",
    "application/vnd.rar": ".rar",
    "application/msword": ".doc",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.ms-powerpoint": ".ppt",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    "text/csv": ".csv",
    "text/plain": ".txt",
    "text/markdown": ".md",
    "text/html": ".html",
    "text/xml": ".xml",
    "text/css": ".css",
    "application/xml": ".xml",
};
const MIME_BY_EXT = {
    ...Object.fromEntries(Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])),
    // Additional extension aliases
    ".jpeg": "image/jpeg",
    ".js": "text/javascript",
    ".htm": "text/html",
    ".xml": "text/xml",
};
const AUDIO_FILE_EXTENSIONS = new Set([
    ".aac",
    ".caf",
    ".flac",
    ".m4a",
    ".mp3",
    ".oga",
    ".ogg",
    ".opus",
    ".wav",
]);
function normalizeMimeType(mime) {
    if (!mime) {
        return undefined;
    }
    const cleaned = mime.split(";")[0]?.trim().toLowerCase();
    return cleaned || undefined;
}
async function sniffMime(buffer) {
    if (!buffer) {
        return undefined;
    }
    try {
        const type = await (0, file_type_1.fileTypeFromBuffer)(buffer);
        return type?.mime ?? undefined;
    }
    catch {
        return undefined;
    }
}
function getFileExtension(filePath) {
    if (!filePath) {
        return undefined;
    }
    try {
        if (/^https?:\/\//i.test(filePath)) {
            const url = new URL(filePath);
            return node_path_1.default.extname(url.pathname).toLowerCase() || undefined;
        }
    }
    catch {
        // fall back to plain path parsing
    }
    const ext = node_path_1.default.extname(filePath).toLowerCase();
    return ext || undefined;
}
function mimeTypeFromFilePath(filePath) {
    const ext = getFileExtension(filePath);
    if (!ext) {
        return undefined;
    }
    return MIME_BY_EXT[ext];
}
function isAudioFileName(fileName) {
    const ext = getFileExtension(fileName);
    if (!ext) {
        return false;
    }
    return AUDIO_FILE_EXTENSIONS.has(ext);
}
function detectMime(opts) {
    return detectMimeImpl(opts);
}
function isGenericMime(mime) {
    if (!mime) {
        return true;
    }
    const m = mime.toLowerCase();
    return m === "application/octet-stream" || m === "application/zip";
}
async function detectMimeImpl(opts) {
    const ext = getFileExtension(opts.filePath);
    const extMime = ext ? MIME_BY_EXT[ext] : undefined;
    const headerMime = normalizeMimeType(opts.headerMime);
    const sniffed = await sniffMime(opts.buffer);
    // Prefer sniffed types, but don't let generic container types override a more
    // specific extension mapping (e.g. XLSX vs ZIP).
    if (sniffed && (!isGenericMime(sniffed) || !extMime)) {
        return sniffed;
    }
    if (extMime) {
        return extMime;
    }
    if (headerMime && !isGenericMime(headerMime)) {
        return headerMime;
    }
    if (sniffed) {
        return sniffed;
    }
    if (headerMime) {
        return headerMime;
    }
    return undefined;
}
function extensionForMime(mime) {
    const normalized = normalizeMimeType(mime);
    if (!normalized) {
        return undefined;
    }
    return EXT_BY_MIME[normalized];
}
function isGifMedia(opts) {
    if (opts.contentType?.toLowerCase() === "image/gif") {
        return true;
    }
    const ext = getFileExtension(opts.fileName);
    return ext === ".gif";
}
function imageMimeFromFormat(format) {
    if (!format) {
        return undefined;
    }
    switch (format.toLowerCase()) {
        case "jpg":
        case "jpeg":
            return "image/jpeg";
        case "heic":
            return "image/heic";
        case "heif":
            return "image/heif";
        case "png":
            return "image/png";
        case "webp":
            return "image/webp";
        case "gif":
            return "image/gif";
        default:
            return undefined;
    }
}
function kindFromMime(mime) {
    return (0, constants_js_1.mediaKindFromMime)(normalizeMimeType(mime));
}
