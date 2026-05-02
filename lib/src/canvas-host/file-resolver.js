"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeUrlPath = normalizeUrlPath;
exports.resolveFileWithinRoot = resolveFileWithinRoot;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const fs_safe_js_1 = require("../infra/fs-safe.js");
function normalizeUrlPath(rawPath) {
    const decoded = decodeURIComponent(rawPath || "/");
    const normalized = node_path_1.default.posix.normalize(decoded);
    return normalized.startsWith("/") ? normalized : `/${normalized}`;
}
async function resolveFileWithinRoot(rootReal, urlPath) {
    const normalized = normalizeUrlPath(urlPath);
    const rel = normalized.replace(/^\/+/, "");
    if (rel.split("/").some((p) => p === "..")) {
        return null;
    }
    const tryOpen = async (relative) => {
        try {
            return await (0, fs_safe_js_1.openFileWithinRoot)({ rootDir: rootReal, relativePath: relative });
        }
        catch (err) {
            if (err instanceof fs_safe_js_1.SafeOpenError) {
                return null;
            }
            throw err;
        }
    };
    if (normalized.endsWith("/")) {
        return await tryOpen(node_path_1.default.posix.join(rel, "index.html"));
    }
    const candidate = node_path_1.default.join(rootReal, rel);
    try {
        const st = await promises_1.default.lstat(candidate);
        if (st.isSymbolicLink()) {
            return null;
        }
        if (st.isDirectory()) {
            return await tryOpen(node_path_1.default.posix.join(rel, "index.html"));
        }
    }
    catch {
        // ignore
    }
    return await tryOpen(rel);
}
