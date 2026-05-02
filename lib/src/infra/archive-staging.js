"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArchiveSecurityError = void 0;
exports.prepareArchiveDestinationDir = prepareArchiveDestinationDir;
exports.prepareArchiveOutputPath = prepareArchiveOutputPath;
exports.withStagedArchiveDestination = withStagedArchiveDestination;
exports.mergeExtractedTreeIntoDestination = mergeExtractedTreeIntoDestination;
exports.createArchiveSymlinkTraversalError = createArchiveSymlinkTraversalError;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const fs_safe_js_1 = require("./fs-safe.js");
const path_guards_js_1 = require("./path-guards.js");
const ERROR_ARCHIVE_ENTRY_TRAVERSES_SYMLINK = "archive entry traverses symlink in destination";
class ArchiveSecurityError extends Error {
    constructor(code, message, options) {
        super(message, options);
        this.code = code;
        this.name = "ArchiveSecurityError";
    }
}
exports.ArchiveSecurityError = ArchiveSecurityError;
function symlinkTraversalError(originalPath) {
    return new ArchiveSecurityError("destination-symlink-traversal", `${ERROR_ARCHIVE_ENTRY_TRAVERSES_SYMLINK}: ${originalPath}`);
}
async function prepareArchiveDestinationDir(destDir) {
    const stat = await promises_1.default.lstat(destDir);
    if (stat.isSymbolicLink()) {
        throw new ArchiveSecurityError("destination-symlink", "archive destination is a symlink");
    }
    if (!stat.isDirectory()) {
        throw new ArchiveSecurityError("destination-not-directory", "archive destination is not a directory");
    }
    return await promises_1.default.realpath(destDir);
}
async function assertNoSymlinkTraversal(params) {
    const parts = params.relPath.split(/[\\/]+/).filter(Boolean);
    let current = node_path_1.default.resolve(params.rootDir);
    for (const part of parts) {
        current = node_path_1.default.join(current, part);
        let stat;
        try {
            stat = await promises_1.default.lstat(current);
        }
        catch (err) {
            if ((0, path_guards_js_1.isNotFoundPathError)(err)) {
                continue;
            }
            throw err;
        }
        if (stat.isSymbolicLink()) {
            throw symlinkTraversalError(params.originalPath);
        }
    }
}
async function assertResolvedInsideDestination(params) {
    let resolved;
    try {
        resolved = await promises_1.default.realpath(params.targetPath);
    }
    catch (err) {
        if ((0, path_guards_js_1.isNotFoundPathError)(err)) {
            return;
        }
        throw err;
    }
    if (!(0, path_guards_js_1.isPathInside)(params.destinationRealDir, resolved)) {
        throw symlinkTraversalError(params.originalPath);
    }
}
async function prepareArchiveOutputPath(params) {
    await assertNoSymlinkTraversal({
        rootDir: params.destinationDir,
        relPath: params.relPath,
        originalPath: params.originalPath,
    });
    if (params.isDirectory) {
        await promises_1.default.mkdir(params.outPath, { recursive: true });
        await assertResolvedInsideDestination({
            destinationRealDir: params.destinationRealDir,
            targetPath: params.outPath,
            originalPath: params.originalPath,
        });
        return;
    }
    const parentDir = node_path_1.default.dirname(params.outPath);
    await promises_1.default.mkdir(parentDir, { recursive: true });
    await assertResolvedInsideDestination({
        destinationRealDir: params.destinationRealDir,
        targetPath: parentDir,
        originalPath: params.originalPath,
    });
}
async function applyStagedEntryMode(params) {
    const destinationPath = node_path_1.default.join(params.destinationRealDir, params.relPath);
    await assertResolvedInsideDestination({
        destinationRealDir: params.destinationRealDir,
        targetPath: destinationPath,
        originalPath: params.originalPath,
    });
    if (params.mode !== 0) {
        await promises_1.default.chmod(destinationPath, params.mode).catch(() => undefined);
    }
}
async function withStagedArchiveDestination(params) {
    const stagingDir = await promises_1.default.mkdtemp(node_path_1.default.join(params.destinationRealDir, ".openclaw-archive-"));
    try {
        return await params.run(stagingDir);
    }
    finally {
        await promises_1.default.rm(stagingDir, { recursive: true, force: true }).catch(() => undefined);
    }
}
async function mergeExtractedTreeIntoDestination(params) {
    const walk = async (currentSourceDir) => {
        const entries = await promises_1.default.readdir(currentSourceDir, { withFileTypes: true });
        for (const entry of entries) {
            const sourcePath = node_path_1.default.join(currentSourceDir, entry.name);
            const relPath = node_path_1.default.relative(params.sourceDir, sourcePath);
            const originalPath = relPath.split(node_path_1.default.sep).join("/");
            const destinationPath = node_path_1.default.join(params.destinationDir, relPath);
            const sourceStat = await promises_1.default.lstat(sourcePath);
            if (sourceStat.isSymbolicLink()) {
                throw symlinkTraversalError(originalPath);
            }
            if (sourceStat.isDirectory()) {
                await prepareArchiveOutputPath({
                    destinationDir: params.destinationDir,
                    destinationRealDir: params.destinationRealDir,
                    relPath,
                    outPath: destinationPath,
                    originalPath,
                    isDirectory: true,
                });
                await walk(sourcePath);
                await applyStagedEntryMode({
                    destinationRealDir: params.destinationRealDir,
                    relPath,
                    mode: sourceStat.mode & 0o777,
                    originalPath,
                });
                continue;
            }
            if (!sourceStat.isFile()) {
                throw new Error(`archive staging contains unsupported entry: ${originalPath}`);
            }
            await prepareArchiveOutputPath({
                destinationDir: params.destinationDir,
                destinationRealDir: params.destinationRealDir,
                relPath,
                outPath: destinationPath,
                originalPath,
                isDirectory: false,
            });
            await (0, fs_safe_js_1.copyFileWithinRoot)({
                sourcePath,
                rootDir: params.destinationRealDir,
                relativePath: relPath,
                mkdir: true,
            });
            await applyStagedEntryMode({
                destinationRealDir: params.destinationRealDir,
                relPath,
                mode: sourceStat.mode & 0o777,
                originalPath,
            });
        }
    };
    await walk(params.sourceDir);
}
function createArchiveSymlinkTraversalError(originalPath) {
    return symlinkTraversalError(originalPath);
}
