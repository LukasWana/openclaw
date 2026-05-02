"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SECRET_FILE_MAX_BYTES = void 0;
exports.loadSecretFileSync = loadSecretFileSync;
exports.readSecretFileSync = readSecretFileSync;
exports.tryReadSecretFileSync = tryReadSecretFileSync;
const node_fs_1 = __importDefault(require("node:fs"));
const utils_js_1 = require("../utils.js");
const safe_open_sync_js_1 = require("./safe-open-sync.js");
exports.DEFAULT_SECRET_FILE_MAX_BYTES = 16 * 1024;
function normalizeSecretReadError(error) {
    return error instanceof Error ? error : new Error(String(error));
}
function loadSecretFileSync(filePath, label, options = {}) {
    const trimmedPath = filePath.trim();
    const resolvedPath = (0, utils_js_1.resolveUserPath)(trimmedPath);
    if (!resolvedPath) {
        return { ok: false, message: `${label} file path is empty.` };
    }
    const maxBytes = options.maxBytes ?? exports.DEFAULT_SECRET_FILE_MAX_BYTES;
    let previewStat;
    try {
        previewStat = node_fs_1.default.lstatSync(resolvedPath);
    }
    catch (error) {
        const normalized = normalizeSecretReadError(error);
        return {
            ok: false,
            resolvedPath,
            error: normalized,
            message: `Failed to inspect ${label} file at ${resolvedPath}: ${String(normalized)}`,
        };
    }
    if (options.rejectSymlink && previewStat.isSymbolicLink()) {
        return {
            ok: false,
            resolvedPath,
            message: `${label} file at ${resolvedPath} must not be a symlink.`,
        };
    }
    if (!previewStat.isFile()) {
        return {
            ok: false,
            resolvedPath,
            message: `${label} file at ${resolvedPath} must be a regular file.`,
        };
    }
    if (previewStat.size > maxBytes) {
        return {
            ok: false,
            resolvedPath,
            message: `${label} file at ${resolvedPath} exceeds ${maxBytes} bytes.`,
        };
    }
    const opened = (0, safe_open_sync_js_1.openVerifiedFileSync)({
        filePath: resolvedPath,
        rejectPathSymlink: options.rejectSymlink,
        maxBytes,
    });
    if (!opened.ok) {
        const error = normalizeSecretReadError(opened.reason === "validation" ? new Error("security validation failed") : opened.error);
        return {
            ok: false,
            resolvedPath,
            error,
            message: `Failed to read ${label} file at ${resolvedPath}: ${String(error)}`,
        };
    }
    try {
        const raw = node_fs_1.default.readFileSync(opened.fd, "utf8");
        const secret = raw.trim();
        if (!secret) {
            return {
                ok: false,
                resolvedPath,
                message: `${label} file at ${resolvedPath} is empty.`,
            };
        }
        return { ok: true, secret, resolvedPath };
    }
    catch (error) {
        const normalized = normalizeSecretReadError(error);
        return {
            ok: false,
            resolvedPath,
            error: normalized,
            message: `Failed to read ${label} file at ${resolvedPath}: ${String(normalized)}`,
        };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function readSecretFileSync(filePath, label, options = {}) {
    const result = loadSecretFileSync(filePath, label, options);
    if (result.ok) {
        return result.secret;
    }
    throw new Error(result.message, result.error ? { cause: result.error } : undefined);
}
function tryReadSecretFileSync(filePath, label, options = {}) {
    if (!filePath?.trim()) {
        return undefined;
    }
    const result = loadSecretFileSync(filePath, label, options);
    return result.ok ? result.secret : undefined;
}
