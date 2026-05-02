"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WINDOWS_ABS_RE = exports.AVATAR_SCHEME_RE = exports.AVATAR_HTTP_RE = exports.AVATAR_IMAGE_DATA_RE = exports.AVATAR_DATA_RE = exports.AVATAR_MAX_BYTES = void 0;
exports.resolveAvatarMime = resolveAvatarMime;
exports.isAvatarDataUrl = isAvatarDataUrl;
exports.isAvatarImageDataUrl = isAvatarImageDataUrl;
exports.isAvatarHttpUrl = isAvatarHttpUrl;
exports.hasAvatarUriScheme = hasAvatarUriScheme;
exports.isWindowsAbsolutePath = isWindowsAbsolutePath;
exports.isWorkspaceRelativeAvatarPath = isWorkspaceRelativeAvatarPath;
exports.isPathWithinRoot = isPathWithinRoot;
exports.looksLikeAvatarPath = looksLikeAvatarPath;
exports.isSupportedLocalAvatarExtension = isSupportedLocalAvatarExtension;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("./string-coerce.js");
exports.AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const LOCAL_AVATAR_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]);
const AVATAR_MIME_BY_EXT = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".bmp": "image/bmp",
    ".tif": "image/tiff",
    ".tiff": "image/tiff",
};
exports.AVATAR_DATA_RE = /^data:/i;
exports.AVATAR_IMAGE_DATA_RE = /^data:image\//i;
exports.AVATAR_HTTP_RE = /^https?:\/\//i;
exports.AVATAR_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
exports.WINDOWS_ABS_RE = /^[a-zA-Z]:[\\/]/;
const AVATAR_PATH_EXT_RE = /\.(png|jpe?g|gif|webp|svg|ico)$/i;
function resolveAvatarMime(filePath) {
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(filePath));
    return AVATAR_MIME_BY_EXT[ext] ?? "application/octet-stream";
}
function isAvatarDataUrl(value) {
    return exports.AVATAR_DATA_RE.test(value);
}
function isAvatarImageDataUrl(value) {
    return exports.AVATAR_IMAGE_DATA_RE.test(value);
}
function isAvatarHttpUrl(value) {
    return exports.AVATAR_HTTP_RE.test(value);
}
function hasAvatarUriScheme(value) {
    return exports.AVATAR_SCHEME_RE.test(value);
}
function isWindowsAbsolutePath(value) {
    return exports.WINDOWS_ABS_RE.test(value);
}
function isWorkspaceRelativeAvatarPath(value) {
    if (!value) {
        return false;
    }
    if (value.startsWith("~")) {
        return false;
    }
    if (hasAvatarUriScheme(value) && !isWindowsAbsolutePath(value)) {
        return false;
    }
    return true;
}
function isPathWithinRoot(rootDir, targetPath) {
    const relative = node_path_1.default.relative(rootDir, targetPath);
    if (relative === "") {
        return true;
    }
    return !relative.startsWith("..") && !node_path_1.default.isAbsolute(relative);
}
function looksLikeAvatarPath(value) {
    if (/[\\/]/.test(value)) {
        return true;
    }
    return AVATAR_PATH_EXT_RE.test(value);
}
function isSupportedLocalAvatarExtension(filePath) {
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(filePath));
    return LOCAL_AVATAR_EXTENSIONS.has(ext);
}
