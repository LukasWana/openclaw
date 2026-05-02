"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWindowsDrivePath = isWindowsDrivePath;
exports.normalizeArchiveEntryPath = normalizeArchiveEntryPath;
exports.validateArchiveEntryPath = validateArchiveEntryPath;
exports.stripArchivePath = stripArchivePath;
exports.resolveArchiveOutputPath = resolveArchiveOutputPath;
const node_path_1 = __importDefault(require("node:path"));
const path_safety_js_1 = require("./path-safety.js");
function isWindowsDrivePath(value) {
    return /^[a-zA-Z]:[\\/]/.test(value);
}
function normalizeArchiveEntryPath(raw) {
    return raw.replaceAll("\\", "/");
}
function validateArchiveEntryPath(entryPath, params) {
    if (!entryPath || entryPath === "." || entryPath === "./") {
        return;
    }
    if (isWindowsDrivePath(entryPath)) {
        throw new Error(`archive entry uses a drive path: ${entryPath}`);
    }
    const normalized = node_path_1.default.posix.normalize(normalizeArchiveEntryPath(entryPath));
    const escapeLabel = params?.escapeLabel ?? "destination";
    if (normalized === ".." || normalized.startsWith("../")) {
        throw new Error(`archive entry escapes ${escapeLabel}: ${entryPath}`);
    }
    if (node_path_1.default.posix.isAbsolute(normalized) || normalized.startsWith("//")) {
        throw new Error(`archive entry is absolute: ${entryPath}`);
    }
}
function stripArchivePath(entryPath, stripComponents) {
    const raw = normalizeArchiveEntryPath(entryPath);
    if (!raw || raw === "." || raw === "./") {
        return null;
    }
    // Mimic tar --strip-components semantics (raw segments before normalization)
    // so strip-induced escapes like "a/../b" are visible to validators.
    const parts = raw.split("/").filter((part) => part.length > 0 && part !== ".");
    const strip = Math.max(0, Math.floor(stripComponents));
    const stripped = strip === 0 ? parts.join("/") : parts.slice(strip).join("/");
    const result = node_path_1.default.posix.normalize(stripped);
    if (!result || result === "." || result === "./") {
        return null;
    }
    return result;
}
function resolveArchiveOutputPath(params) {
    const safeBase = (0, path_safety_js_1.resolveSafeBaseDir)(params.rootDir);
    const outPath = node_path_1.default.resolve(params.rootDir, params.relPath);
    const escapeLabel = params.escapeLabel ?? "destination";
    if (!outPath.startsWith(safeBase)) {
        throw new Error(`archive entry escapes ${escapeLabel}: ${params.originalPath}`);
    }
    return outPath;
}
