"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetFileLockStateForTest = resetFileLockStateForTest;
exports.drainFileLockStateForTest = drainFileLockStateForTest;
exports.acquireFileLock = acquireFileLock;
exports.withFileLock = withFileLock;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const pid_alive_js_1 = require("../shared/pid-alive.js");
const process_scoped_map_js_1 = require("../shared/process-scoped-map.js");
const HELD_LOCKS_KEY = Symbol.for("openclaw.fileLockHeldLocks");
const HELD_LOCKS = (0, process_scoped_map_js_1.resolveProcessScopedMap)(HELD_LOCKS_KEY);
const CLEANUP_REGISTERED_KEY = Symbol.for("openclaw.fileLockCleanupRegistered");
function releaseAllLocksSync() {
    for (const [normalizedFile, held] of HELD_LOCKS) {
        // Kick off best-effort async closes before dropping references so tests
        // don't leave FileHandle objects for GC to close later.
        void held.handle.close().catch(() => undefined);
        rmLockPathSync(held.lockPath);
        HELD_LOCKS.delete(normalizedFile);
    }
}
async function drainAllLocks() {
    for (const [normalizedFile, held] of Array.from(HELD_LOCKS.entries())) {
        HELD_LOCKS.delete(normalizedFile);
        await held.handle.close().catch(() => undefined);
        await promises_1.default.rm(held.lockPath, { force: true }).catch(() => undefined);
    }
}
function rmLockPathSync(lockPath) {
    try {
        node_fs_1.default.rmSync(lockPath, { force: true });
    }
    catch {
        // Best-effort exit cleanup only.
    }
}
function ensureExitCleanupRegistered() {
    const proc = process;
    if (proc[CLEANUP_REGISTERED_KEY]) {
        return;
    }
    proc[CLEANUP_REGISTERED_KEY] = true;
    process.on("exit", releaseAllLocksSync);
}
function computeDelayMs(retries, attempt) {
    const base = Math.min(retries.maxTimeout, Math.max(retries.minTimeout, retries.minTimeout * retries.factor ** attempt));
    const jitter = retries.randomize ? 1 + Math.random() : 1;
    return Math.min(retries.maxTimeout, Math.round(base * jitter));
}
async function readLockPayload(lockPath) {
    try {
        const raw = await promises_1.default.readFile(lockPath, "utf8");
        const parsed = JSON.parse(raw);
        if (typeof parsed.pid !== "number" || typeof parsed.createdAt !== "string") {
            return null;
        }
        return { pid: parsed.pid, createdAt: parsed.createdAt };
    }
    catch {
        return null;
    }
}
async function resolveNormalizedFilePath(filePath) {
    const resolved = node_path_1.default.resolve(filePath);
    const dir = node_path_1.default.dirname(resolved);
    await promises_1.default.mkdir(dir, { recursive: true });
    try {
        const realDir = await promises_1.default.realpath(dir);
        return node_path_1.default.join(realDir, node_path_1.default.basename(resolved));
    }
    catch {
        return resolved;
    }
}
async function isStaleLock(lockPath, staleMs) {
    const payload = await readLockPayload(lockPath);
    if (payload?.pid && !(0, pid_alive_js_1.isPidAlive)(payload.pid)) {
        return true;
    }
    if (payload?.createdAt) {
        const createdAt = Date.parse(payload.createdAt);
        if (!Number.isFinite(createdAt) || Date.now() - createdAt > staleMs) {
            return true;
        }
    }
    try {
        const stat = await promises_1.default.stat(lockPath);
        return Date.now() - stat.mtimeMs > staleMs;
    }
    catch {
        return true;
    }
}
async function releaseHeldLock(normalizedFile) {
    const current = HELD_LOCKS.get(normalizedFile);
    if (!current) {
        return;
    }
    current.count -= 1;
    if (current.count > 0) {
        return;
    }
    HELD_LOCKS.delete(normalizedFile);
    await current.handle.close().catch(() => undefined);
    await promises_1.default.rm(current.lockPath, { force: true }).catch(() => undefined);
}
function resetFileLockStateForTest() {
    releaseAllLocksSync();
}
async function drainFileLockStateForTest() {
    await drainAllLocks();
}
/** Acquire a re-entrant process-local file lock backed by a `.lock` sidecar file. */
async function acquireFileLock(filePath, options) {
    ensureExitCleanupRegistered();
    const normalizedFile = await resolveNormalizedFilePath(filePath);
    const lockPath = `${normalizedFile}.lock`;
    const held = HELD_LOCKS.get(normalizedFile);
    if (held) {
        held.count += 1;
        return {
            lockPath,
            release: () => releaseHeldLock(normalizedFile),
        };
    }
    const attempts = Math.max(1, options.retries.retries + 1);
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        try {
            const handle = await promises_1.default.open(lockPath, "wx");
            await handle.writeFile(JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }, null, 2), "utf8");
            HELD_LOCKS.set(normalizedFile, { count: 1, handle, lockPath });
            return {
                lockPath,
                release: () => releaseHeldLock(normalizedFile),
            };
        }
        catch (err) {
            const code = err.code;
            if (code !== "EEXIST") {
                throw err;
            }
            if (await isStaleLock(lockPath, options.stale)) {
                await promises_1.default.rm(lockPath, { force: true }).catch(() => undefined);
                continue;
            }
            if (attempt >= attempts - 1) {
                break;
            }
            await new Promise((resolve) => setTimeout(resolve, computeDelayMs(options.retries, attempt)));
        }
    }
    throw new Error(`file lock timeout for ${normalizedFile}`);
}
/** Run an async callback while holding a file lock, always releasing the lock afterward. */
async function withFileLock(filePath, options, fn) {
    const lock = await acquireFileLock(filePath, options);
    try {
        return await fn();
    }
    finally {
        await lock.release();
    }
}
