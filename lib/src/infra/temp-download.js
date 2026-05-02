"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePreferredOpenClawTmpDir = void 0;
exports.sanitizeTempFileName = sanitizeTempFileName;
exports.buildRandomTempFilePath = buildRandomTempFilePath;
exports.createTempDownloadTarget = createTempDownloadTarget;
exports.withTempDownloadPath = withTempDownloadPath;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const tmp_openclaw_dir_js_1 = require("./tmp-openclaw-dir.js");
var tmp_openclaw_dir_js_2 = require("./tmp-openclaw-dir.js");
Object.defineProperty(exports, "resolvePreferredOpenClawTmpDir", { enumerable: true, get: function () { return tmp_openclaw_dir_js_2.resolvePreferredOpenClawTmpDir; } });
function sanitizePrefix(prefix) {
    const normalized = prefix.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
    return normalized || "tmp";
}
function sanitizeExtension(extension) {
    if (!extension) {
        return "";
    }
    const normalized = extension.startsWith(".") ? extension : `.${extension}`;
    const suffix = normalized.match(/[a-zA-Z0-9._-]+$/)?.[0] ?? "";
    const token = suffix.replace(/^[._-]+/, "");
    return token ? `.${token}` : "";
}
function sanitizeTempFileName(fileName) {
    const base = node_path_1.default.basename(fileName).replace(/[^a-zA-Z0-9._-]+/g, "-");
    const normalized = base.replace(/^-+|-+$/g, "");
    return normalized || "download.bin";
}
function resolveTempRoot(tmpDir) {
    return tmpDir ?? (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)();
}
function isNodeErrorWithCode(err, code) {
    return (typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === code);
}
async function cleanupTempDir(dir) {
    try {
        await (0, promises_1.rm)(dir, { recursive: true, force: true });
    }
    catch (err) {
        if (!isNodeErrorWithCode(err, "ENOENT")) {
            console.warn(`temp-path cleanup failed for ${dir}: ${String(err)}`);
        }
    }
}
function buildRandomTempFilePath(params) {
    const prefix = sanitizePrefix(params.prefix);
    const extension = sanitizeExtension(params.extension);
    const nowCandidate = params.now;
    const now = typeof nowCandidate === "number" && Number.isFinite(nowCandidate)
        ? Math.trunc(nowCandidate)
        : Date.now();
    const uuid = params.uuid?.trim() || node_crypto_1.default.randomUUID();
    return node_path_1.default.join(resolveTempRoot(params.tmpDir), `${prefix}-${now}-${uuid}${extension}`);
}
async function createTempDownloadTarget(params) {
    const tempRoot = resolveTempRoot(params.tmpDir);
    const prefix = `${sanitizePrefix(params.prefix)}-`;
    const dir = await (0, promises_1.mkdtemp)(node_path_1.default.join(tempRoot, prefix));
    return {
        dir,
        path: node_path_1.default.join(dir, sanitizeTempFileName(params.fileName ?? "download.bin")),
        cleanup: async () => {
            await cleanupTempDir(dir);
        },
    };
}
async function withTempDownloadPath(params, fn) {
    const target = await createTempDownloadTarget(params);
    try {
        return await fn(target.path);
    }
    finally {
        await target.cleanup();
    }
}
