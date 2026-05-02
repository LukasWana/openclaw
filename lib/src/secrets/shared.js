"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRecord = void 0;
exports.isNonEmptyString = isNonEmptyString;
exports.parseEnvValue = parseEnvValue;
exports.normalizePositiveInt = normalizePositiveInt;
exports.parseDotPath = parseDotPath;
exports.toDotPath = toDotPath;
exports.ensureDirForFile = ensureDirForFile;
exports.writeJsonFileSecure = writeJsonFileSecure;
exports.readTextFileIfExists = readTextFileIfExists;
exports.writeTextFileAtomic = writeTextFileAtomic;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
var utils_js_1 = require("../utils.js");
Object.defineProperty(exports, "isRecord", { enumerable: true, get: function () { return utils_js_1.isRecord; } });
function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}
function parseEnvValue(raw) {
    const trimmed = raw.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }
    return trimmed;
}
function normalizePositiveInt(value, fallback) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return Math.max(1, Math.floor(value));
    }
    return Math.max(1, Math.floor(fallback));
}
function parseDotPath(pathname) {
    return pathname
        .split(".")
        .map((segment) => segment.trim())
        .filter((segment) => segment.length > 0);
}
function toDotPath(segments) {
    return segments.join(".");
}
function ensureDirForFile(filePath) {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(filePath), { recursive: true, mode: 0o700 });
}
function writeJsonFileSecure(pathname, value) {
    ensureDirForFile(pathname);
    node_fs_1.default.writeFileSync(pathname, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    node_fs_1.default.chmodSync(pathname, 0o600);
}
function readTextFileIfExists(pathname) {
    if (!node_fs_1.default.existsSync(pathname)) {
        return null;
    }
    return node_fs_1.default.readFileSync(pathname, "utf8");
}
function writeTextFileAtomic(pathname, value, mode = 0o600) {
    ensureDirForFile(pathname);
    const tempPath = `${pathname}.tmp-${process.pid}-${Date.now()}`;
    node_fs_1.default.writeFileSync(tempPath, value, "utf8");
    node_fs_1.default.chmodSync(tempPath, mode);
    node_fs_1.default.renameSync(tempPath, pathname);
}
