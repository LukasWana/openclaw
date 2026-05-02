"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAttachmentPath = normalizeAttachmentPath;
exports.normalizeAttachments = normalizeAttachments;
exports.resolveAttachmentKind = resolveAttachmentKind;
exports.isVideoAttachment = isVideoAttachment;
exports.isAudioAttachment = isAudioAttachment;
exports.isImageAttachment = isImageAttachment;
const local_file_access_js_1 = require("../infra/local-file-access.js");
const mime_js_1 = require("../media/mime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeAttachmentPath(raw) {
    const value = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!value) {
        return undefined;
    }
    if (value.startsWith("file://")) {
        try {
            return (0, local_file_access_js_1.safeFileURLToPath)(value);
        }
        catch {
            return undefined;
        }
    }
    try {
        (0, local_file_access_js_1.assertNoWindowsNetworkPath)(value, "Attachment path");
    }
    catch {
        return undefined;
    }
    return value;
}
function normalizeAttachments(ctx) {
    const pathsFromArray = Array.isArray(ctx.MediaPaths) ? ctx.MediaPaths : undefined;
    const urlsFromArray = Array.isArray(ctx.MediaUrls) ? ctx.MediaUrls : undefined;
    const typesFromArray = Array.isArray(ctx.MediaTypes) ? ctx.MediaTypes : undefined;
    const resolveMime = (count, index) => {
        const typeHint = (0, string_coerce_js_1.normalizeOptionalString)(typesFromArray?.[index]);
        if (typeHint) {
            return typeHint;
        }
        return count === 1 ? ctx.MediaType : undefined;
    };
    if (pathsFromArray && pathsFromArray.length > 0) {
        const count = pathsFromArray.length;
        const urls = urlsFromArray && urlsFromArray.length > 0 ? urlsFromArray : undefined;
        return pathsFromArray
            .map((value, index) => ({
            path: (0, string_coerce_js_1.normalizeOptionalString)(value),
            url: urls?.[index] ?? ctx.MediaUrl,
            mime: resolveMime(count, index),
            index,
        }))
            .filter((entry) => Boolean(entry.path ?? (0, string_coerce_js_1.normalizeOptionalString)(entry.url)));
    }
    if (urlsFromArray && urlsFromArray.length > 0) {
        const count = urlsFromArray.length;
        return urlsFromArray
            .map((value, index) => ({
            path: undefined,
            url: (0, string_coerce_js_1.normalizeOptionalString)(value),
            mime: resolveMime(count, index),
            index,
        }))
            .filter((entry) => Boolean(entry.url));
    }
    const pathValue = (0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaPath);
    const url = (0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaUrl);
    if (!pathValue && !url) {
        return [];
    }
    return [
        {
            path: pathValue || undefined,
            url: url || undefined,
            mime: ctx.MediaType,
            index: 0,
        },
    ];
}
function resolveAttachmentKind(attachment) {
    const kind = (0, mime_js_1.kindFromMime)(attachment.mime);
    if (kind === "image" || kind === "audio" || kind === "video") {
        return kind;
    }
    const ext = (0, mime_js_1.getFileExtension)(attachment.path ?? attachment.url);
    if (!ext) {
        return "unknown";
    }
    if ([".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"].includes(ext)) {
        return "video";
    }
    if ((0, mime_js_1.isAudioFileName)(attachment.path ?? attachment.url)) {
        return "audio";
    }
    if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff", ".tif"].includes(ext)) {
        return "image";
    }
    return "unknown";
}
function isVideoAttachment(attachment) {
    return resolveAttachmentKind(attachment) === "video";
}
function isAudioAttachment(attachment) {
    return resolveAttachmentKind(attachment) === "audio";
}
function isImageAttachment(attachment) {
    return resolveAttachmentKind(attachment) === "image";
}
