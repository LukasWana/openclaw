"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPathInside = isPathInside;
exports.isPathInsideWithRealpath = isPathInsideWithRealpath;
exports.extensionUsesSkippedScannerPath = extensionUsesSkippedScannerPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function isPathInside(basePath, candidatePath) {
    const base = node_path_1.default.resolve(basePath);
    const candidate = node_path_1.default.resolve(candidatePath);
    const rel = node_path_1.default.relative(base, candidate);
    return rel === "" || (!rel.startsWith(`..${node_path_1.default.sep}`) && rel !== ".." && !node_path_1.default.isAbsolute(rel));
}
function safeRealpathSync(filePath) {
    try {
        return node_fs_1.default.realpathSync(filePath);
    }
    catch {
        return null;
    }
}
function isPathInsideWithRealpath(basePath, candidatePath, opts) {
    if (!isPathInside(basePath, candidatePath)) {
        return false;
    }
    const baseReal = safeRealpathSync(basePath);
    const candidateReal = safeRealpathSync(candidatePath);
    if (!baseReal || !candidateReal) {
        // Default to false (safe): only bypass the realpath check when the caller
        // explicitly opts out with requireRealpath: false. All production callers
        // already pass requireRealpath: true; this change makes the default secure.
        return opts?.requireRealpath === false;
    }
    return isPathInside(baseReal, candidateReal);
}
function extensionUsesSkippedScannerPath(entry) {
    const segments = entry.split(/[\\/]+/).filter(Boolean);
    return segments.some((segment) => segment === "node_modules" ||
        (segment.startsWith(".") && segment !== "." && segment !== ".."));
}
