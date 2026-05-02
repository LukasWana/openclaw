"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadJsonFile = loadJsonFile;
exports.saveJsonFile = saveJsonFile;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const JSON_FILE_MODE = 0o600;
const JSON_DIR_MODE = 0o700;
function trySetSecureMode(pathname) {
    try {
        node_fs_1.default.chmodSync(pathname, JSON_FILE_MODE);
    }
    catch {
        // best-effort on platforms without chmod support
    }
}
function trySyncDirectory(pathname) {
    let fd;
    try {
        fd = node_fs_1.default.openSync(node_path_1.default.dirname(pathname), "r");
        node_fs_1.default.fsyncSync(fd);
    }
    catch {
        // best-effort; some platforms/filesystems do not support syncing directories.
    }
    finally {
        if (fd !== undefined) {
            try {
                node_fs_1.default.closeSync(fd);
            }
            catch {
                // best-effort cleanup
            }
        }
    }
}
function readSymlinkTargetPath(linkPath) {
    const target = node_fs_1.default.readlinkSync(linkPath);
    return node_path_1.default.resolve(node_path_1.default.dirname(linkPath), target);
}
function resolveJsonWriteTarget(pathname) {
    let currentPath = pathname;
    const visited = new Set();
    let followsSymlink = false;
    for (;;) {
        let stat;
        try {
            stat = node_fs_1.default.lstatSync(currentPath);
        }
        catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }
            return { targetPath: currentPath, followsSymlink };
        }
        if (!stat.isSymbolicLink()) {
            return { targetPath: currentPath, followsSymlink };
        }
        if (visited.has(currentPath)) {
            const err = new Error(`Too many symlink levels while resolving ${pathname}`);
            err.code = "ELOOP";
            throw err;
        }
        visited.add(currentPath);
        followsSymlink = true;
        currentPath = readSymlinkTargetPath(currentPath);
    }
}
function renameJsonFileWithFallback(tmpPath, pathname) {
    try {
        node_fs_1.default.renameSync(tmpPath, pathname);
        return;
    }
    catch (error) {
        const code = error.code;
        // Windows does not reliably support rename-based overwrite for existing files.
        if (code === "EPERM" || code === "EEXIST") {
            node_fs_1.default.copyFileSync(tmpPath, pathname);
            node_fs_1.default.rmSync(tmpPath, { force: true });
            return;
        }
        throw error;
    }
}
function writeTempJsonFile(pathname, payload) {
    const fd = node_fs_1.default.openSync(pathname, "w", JSON_FILE_MODE);
    try {
        node_fs_1.default.writeFileSync(fd, payload, "utf8");
        node_fs_1.default.fsyncSync(fd);
    }
    finally {
        node_fs_1.default.closeSync(fd);
    }
}
function loadJsonFile(pathname) {
    try {
        const raw = node_fs_1.default.readFileSync(pathname, "utf8");
        return JSON.parse(raw);
    }
    catch {
        return undefined;
    }
}
function saveJsonFile(pathname, data) {
    const { targetPath, followsSymlink } = resolveJsonWriteTarget(pathname);
    const tmpPath = `${targetPath}.${(0, node_crypto_1.randomUUID)()}.tmp`;
    const payload = `${JSON.stringify(data, null, 2)}\n`;
    if (!followsSymlink) {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(targetPath), { recursive: true, mode: JSON_DIR_MODE });
    }
    try {
        writeTempJsonFile(tmpPath, payload);
        trySetSecureMode(tmpPath);
        renameJsonFileWithFallback(tmpPath, targetPath);
        trySetSecureMode(targetPath);
        trySyncDirectory(targetPath);
    }
    finally {
        try {
            node_fs_1.default.rmSync(tmpPath, { force: true });
        }
        catch {
            // best-effort cleanup when rename does not happen
        }
    }
}
