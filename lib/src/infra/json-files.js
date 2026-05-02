"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readJsonFile = readJsonFile;
exports.writeJsonAtomic = writeJsonAtomic;
exports.writeTextAtomic = writeTextAtomic;
exports.createAsyncLock = createAsyncLock;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
function getErrorCode(err) {
    return err instanceof Error ? err.code : undefined;
}
async function replaceFileWithWindowsFallback(tempPath, filePath, mode) {
    try {
        await promises_1.default.rename(tempPath, filePath);
        return;
    }
    catch (err) {
        const code = getErrorCode(err);
        if (process.platform !== "win32" || (code !== "EPERM" && code !== "EEXIST")) {
            throw err;
        }
    }
    await promises_1.default.copyFile(tempPath, filePath);
    try {
        await promises_1.default.chmod(filePath, mode);
    }
    catch {
        // best-effort; ignore on platforms without chmod
    }
    await promises_1.default.rm(tempPath, { force: true }).catch(() => undefined);
}
async function readJsonFile(filePath) {
    try {
        const raw = await promises_1.default.readFile(filePath, "utf8");
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
async function writeJsonAtomic(filePath, value, options) {
    const text = JSON.stringify(value, null, 2);
    await writeTextAtomic(filePath, text, {
        mode: options?.mode,
        ensureDirMode: options?.ensureDirMode,
        appendTrailingNewline: options?.trailingNewline,
    });
}
async function writeTextAtomic(filePath, content, options) {
    const mode = options?.mode ?? 0o600;
    const payload = options?.appendTrailingNewline && !content.endsWith("\n") ? `${content}\n` : content;
    const mkdirOptions = { recursive: true };
    if (typeof options?.ensureDirMode === "number") {
        mkdirOptions.mode = options.ensureDirMode;
    }
    await promises_1.default.mkdir(node_path_1.default.dirname(filePath), mkdirOptions);
    const parentDir = node_path_1.default.dirname(filePath);
    const tmp = `${filePath}.${(0, node_crypto_1.randomUUID)()}.tmp`;
    try {
        const tmpHandle = await promises_1.default.open(tmp, "w", mode);
        try {
            await tmpHandle.writeFile(payload, { encoding: "utf8" });
            await tmpHandle.sync();
        }
        finally {
            await tmpHandle.close().catch(() => undefined);
        }
        try {
            await promises_1.default.chmod(tmp, mode);
        }
        catch {
            // best-effort; ignore on platforms without chmod
        }
        await replaceFileWithWindowsFallback(tmp, filePath, mode);
        try {
            const dirHandle = await promises_1.default.open(parentDir, "r");
            try {
                await dirHandle.sync();
            }
            finally {
                await dirHandle.close().catch(() => undefined);
            }
        }
        catch {
            // best-effort; some platforms/filesystems do not support syncing directories.
        }
        try {
            await promises_1.default.chmod(filePath, mode);
        }
        catch {
            // best-effort; ignore on platforms without chmod
        }
    }
    finally {
        await promises_1.default.rm(tmp, { force: true }).catch(() => undefined);
    }
}
function createAsyncLock() {
    let lock = Promise.resolve();
    return async function withLock(fn) {
        const prev = lock;
        let release;
        lock = new Promise((resolve) => {
            release = resolve;
        });
        await prev;
        try {
            return await fn();
        }
        finally {
            release?.();
        }
    };
}
