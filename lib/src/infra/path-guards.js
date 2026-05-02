"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeWindowsPathForComparison = normalizeWindowsPathForComparison;
exports.isNodeError = isNodeError;
exports.hasNodeErrorCode = hasNodeErrorCode;
exports.isNotFoundPathError = isNotFoundPathError;
exports.isSymlinkOpenError = isSymlinkOpenError;
exports.isPathInside = isPathInside;
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const NOT_FOUND_CODES = new Set(["ENOENT", "ENOTDIR"]);
const SYMLINK_OPEN_CODES = new Set(["ELOOP", "EINVAL", "ENOTSUP"]);
const PARENT_SEGMENT_PREFIX = /^\.\.(?:[\\/]|$)/u;
function normalizeWindowsPathForComparison(input) {
    let normalized = node_path_1.default.win32.normalize(input);
    if (normalized.startsWith("\\\\?\\")) {
        normalized = normalized.slice(4);
        if (normalized.toUpperCase().startsWith("UNC\\")) {
            normalized = `\\\\${normalized.slice(4)}`;
        }
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized.replaceAll("/", "\\"));
}
function isNodeError(value) {
    return Boolean(value && typeof value === "object" && "code" in value);
}
function hasNodeErrorCode(value, code) {
    return isNodeError(value) && value.code === code;
}
function isNotFoundPathError(value) {
    return isNodeError(value) && typeof value.code === "string" && NOT_FOUND_CODES.has(value.code);
}
function isSymlinkOpenError(value) {
    return isNodeError(value) && typeof value.code === "string" && SYMLINK_OPEN_CODES.has(value.code);
}
function isPathInside(root, target) {
    if (process.platform === "win32") {
        const rootForCompare = normalizeWindowsPathForComparison(node_path_1.default.win32.resolve(root));
        const targetForCompare = normalizeWindowsPathForComparison(node_path_1.default.win32.resolve(target));
        const relative = node_path_1.default.win32.relative(rootForCompare, targetForCompare);
        return (relative === "" || (!PARENT_SEGMENT_PREFIX.test(relative) && !node_path_1.default.win32.isAbsolute(relative)));
    }
    const resolvedRoot = node_path_1.default.resolve(root);
    const resolvedTarget = node_path_1.default.resolve(target);
    const relative = node_path_1.default.relative(resolvedRoot, resolvedTarget);
    return relative === "" || (!PARENT_SEGMENT_PREFIX.test(relative) && !node_path_1.default.isAbsolute(relative));
}
