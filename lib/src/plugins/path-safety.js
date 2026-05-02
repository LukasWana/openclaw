"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPathInside = isPathInside;
exports.safeRealpathSync = safeRealpathSync;
exports.safeStatSync = safeStatSync;
exports.formatPosixMode = formatPosixMode;
const node_fs_1 = __importDefault(require("node:fs"));
const path_guards_js_1 = require("../infra/path-guards.js");
function isPathInside(baseDir, targetPath) {
    return (0, path_guards_js_1.isPathInside)(baseDir, targetPath);
}
function safeRealpathSync(targetPath, cache) {
    const cached = cache?.get(targetPath);
    if (cached) {
        return cached;
    }
    try {
        const resolved = node_fs_1.default.realpathSync(targetPath);
        cache?.set(targetPath, resolved);
        return resolved;
    }
    catch {
        return null;
    }
}
function safeStatSync(targetPath) {
    try {
        return node_fs_1.default.statSync(targetPath);
    }
    catch {
        return null;
    }
}
function formatPosixMode(mode) {
    return (mode & 0o777).toString(8).padStart(3, "0");
}
