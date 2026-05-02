"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasEncodedFileUrlSeparator = hasEncodedFileUrlSeparator;
exports.isWindowsNetworkPath = isWindowsNetworkPath;
exports.assertNoWindowsNetworkPath = assertNoWindowsNetworkPath;
exports.safeFileURLToPath = safeFileURLToPath;
exports.trySafeFileURLToPath = trySafeFileURLToPath;
exports.basenameFromMediaSource = basenameFromMediaSource;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ENCODED_FILE_URL_SEPARATOR_RE = /%(?:2f|5c)/i;
function isLocalFileUrlHost(hostname) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(hostname);
    return normalized === "" || normalized === "localhost";
}
function hasEncodedFileUrlSeparator(pathname) {
    return ENCODED_FILE_URL_SEPARATOR_RE.test(pathname);
}
function isWindowsNetworkPath(filePath) {
    if (process.platform !== "win32") {
        return false;
    }
    const normalized = filePath.replace(/\//g, "\\");
    return normalized.startsWith("\\\\?\\UNC\\") || normalized.startsWith("\\\\");
}
function assertNoWindowsNetworkPath(filePath, label = "Path") {
    if (isWindowsNetworkPath(filePath)) {
        throw new Error(`${label} cannot use Windows network paths: ${filePath}`);
    }
}
function safeFileURLToPath(fileUrl) {
    let parsed;
    try {
        parsed = new node_url_1.URL(fileUrl);
    }
    catch {
        throw new Error(`Invalid file:// URL: ${fileUrl}`);
    }
    if (parsed.protocol !== "file:") {
        throw new Error(`Invalid file:// URL: ${fileUrl}`);
    }
    if (!isLocalFileUrlHost(parsed.hostname)) {
        throw new Error(`file:// URLs with remote hosts are not allowed: ${fileUrl}`);
    }
    if (hasEncodedFileUrlSeparator(parsed.pathname)) {
        throw new Error(`file:// URLs cannot encode path separators: ${fileUrl}`);
    }
    const filePath = (0, node_url_1.fileURLToPath)(parsed);
    assertNoWindowsNetworkPath(filePath, "Local file URL");
    return filePath;
}
function trySafeFileURLToPath(fileUrl) {
    try {
        return safeFileURLToPath(fileUrl);
    }
    catch {
        return undefined;
    }
}
function basenameFromMediaSource(source) {
    if (!source) {
        return undefined;
    }
    if (source.startsWith("file://")) {
        const filePath = trySafeFileURLToPath(source);
        return filePath ? node_path_1.default.basename(filePath) || undefined : undefined;
    }
    if (/^https?:\/\//i.test(source)) {
        try {
            return node_path_1.default.basename(new node_url_1.URL(source).pathname) || undefined;
        }
        catch {
            return undefined;
        }
    }
    return node_path_1.default.basename(source) || undefined;
}
