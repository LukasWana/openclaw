"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.POSIX_OPENCLAW_TMP_DIR = void 0;
exports.resolvePreferredOpenClawTmpDir = resolvePreferredOpenClawTmpDir;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = require("node:os");
const node_path_1 = __importDefault(require("node:path"));
exports.POSIX_OPENCLAW_TMP_DIR = "/tmp/openclaw";
const TMP_DIR_ACCESS_MODE = node_fs_1.default.constants.W_OK | node_fs_1.default.constants.X_OK;
function isNodeErrorWithCode(err, code) {
    return (typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === code);
}
function resolvePreferredOpenClawTmpDir(options = {}) {
    const accessSync = options.accessSync ?? node_fs_1.default.accessSync;
    const chmodSync = options.chmodSync ?? node_fs_1.default.chmodSync;
    const lstatSync = options.lstatSync ?? node_fs_1.default.lstatSync;
    const mkdirSync = options.mkdirSync ?? node_fs_1.default.mkdirSync;
    const warn = options.warn ?? ((message) => console.warn(message));
    const getuid = options.getuid ??
        (() => {
            try {
                return typeof process.getuid === "function" ? process.getuid() : undefined;
            }
            catch {
                return undefined;
            }
        });
    const tmpdir = typeof options.tmpdir === "function" ? options.tmpdir : node_os_1.tmpdir;
    const uid = getuid();
    const isSecureDirForUser = (st) => {
        if (uid === undefined) {
            return true;
        }
        if (typeof st.uid === "number" && st.uid !== uid) {
            return false;
        }
        // Avoid group/other writable dirs when running on multi-user hosts.
        if (typeof st.mode === "number" && (st.mode & 0o022) !== 0) {
            return false;
        }
        return true;
    };
    const fallback = () => {
        const base = tmpdir();
        const suffix = uid === undefined ? "openclaw" : `openclaw-${uid}`;
        return node_path_1.default.join(base, suffix);
    };
    const isTrustedTmpDir = (st) => {
        return st.isDirectory() && !st.isSymbolicLink() && isSecureDirForUser(st);
    };
    const resolveDirState = (candidatePath) => {
        try {
            const candidate = lstatSync(candidatePath);
            if (!isTrustedTmpDir(candidate)) {
                return "invalid";
            }
            accessSync(candidatePath, TMP_DIR_ACCESS_MODE);
            return "available";
        }
        catch (err) {
            if (isNodeErrorWithCode(err, "ENOENT")) {
                return "missing";
            }
            return "invalid";
        }
    };
    const tryRepairWritableBits = (candidatePath) => {
        try {
            const st = lstatSync(candidatePath);
            if (!st.isDirectory() || st.isSymbolicLink()) {
                return false;
            }
            if (uid !== undefined && typeof st.uid === "number" && st.uid !== uid) {
                return false;
            }
            if (typeof st.mode !== "number" || (st.mode & 0o022) === 0) {
                return false;
            }
            chmodSync(candidatePath, 0o700);
            warn(`[openclaw] tightened permissions on temp dir: ${candidatePath}`);
            return resolveDirState(candidatePath) === "available";
        }
        catch {
            return false;
        }
    };
    const ensureTrustedFallbackDir = () => {
        const fallbackPath = fallback();
        const state = resolveDirState(fallbackPath);
        if (state === "available") {
            return fallbackPath;
        }
        if (state === "invalid") {
            if (tryRepairWritableBits(fallbackPath)) {
                return fallbackPath;
            }
            throw new Error(`Unsafe fallback OpenClaw temp dir: ${fallbackPath}`);
        }
        try {
            mkdirSync(fallbackPath, { recursive: true, mode: 0o700 });
            chmodSync(fallbackPath, 0o700);
        }
        catch {
            throw new Error(`Unable to create fallback OpenClaw temp dir: ${fallbackPath}`);
        }
        if (resolveDirState(fallbackPath) !== "available" && !tryRepairWritableBits(fallbackPath)) {
            throw new Error(`Unsafe fallback OpenClaw temp dir: ${fallbackPath}`);
        }
        return fallbackPath;
    };
    const existingPreferredState = resolveDirState(exports.POSIX_OPENCLAW_TMP_DIR);
    if (existingPreferredState === "available") {
        return exports.POSIX_OPENCLAW_TMP_DIR;
    }
    if (existingPreferredState === "invalid") {
        if (tryRepairWritableBits(exports.POSIX_OPENCLAW_TMP_DIR)) {
            return exports.POSIX_OPENCLAW_TMP_DIR;
        }
        return ensureTrustedFallbackDir();
    }
    try {
        accessSync("/tmp", TMP_DIR_ACCESS_MODE);
        // Create with a safe default; subsequent callers expect it exists.
        mkdirSync(exports.POSIX_OPENCLAW_TMP_DIR, { recursive: true, mode: 0o700 });
        chmodSync(exports.POSIX_OPENCLAW_TMP_DIR, 0o700);
        if (resolveDirState(exports.POSIX_OPENCLAW_TMP_DIR) !== "available" &&
            !tryRepairWritableBits(exports.POSIX_OPENCLAW_TMP_DIR)) {
            return ensureTrustedFallbackDir();
        }
        return exports.POSIX_OPENCLAW_TMP_DIR;
    }
    catch {
        return ensureTrustedFallbackDir();
    }
}
