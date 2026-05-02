"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MAX_ENTRY_BYTES = exports.DEFAULT_MAX_EXTRACTED_BYTES = exports.DEFAULT_MAX_ENTRIES = exports.DEFAULT_MAX_ARCHIVE_BYTES_ZIP = exports.withStagedArchiveDestination = exports.prepareArchiveOutputPath = exports.prepareArchiveDestinationDir = exports.mergeExtractedTreeIntoDestination = exports.ArchiveSecurityError = void 0;
exports.resolveArchiveKind = resolveArchiveKind;
exports.resolvePackedRootDir = resolvePackedRootDir;
exports.withTimeout = withTimeout;
exports.createTarEntryPreflightChecker = createTarEntryPreflightChecker;
exports.extractArchive = extractArchive;
exports.fileExists = fileExists;
exports.readJsonFile = readJsonFile;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_stream_1 = require("node:stream");
const promises_2 = require("node:stream/promises");
const jszip_1 = __importDefault(require("jszip"));
const tar = __importStar(require("tar"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const archive_path_js_1 = require("./archive-path.js");
const archive_staging_js_1 = require("./archive-staging.js");
const file_identity_js_1 = require("./file-identity.js");
const fs_safe_js_1 = require("./fs-safe.js");
const path_guards_js_1 = require("./path-guards.js");
var archive_staging_js_2 = require("./archive-staging.js");
Object.defineProperty(exports, "ArchiveSecurityError", { enumerable: true, get: function () { return archive_staging_js_2.ArchiveSecurityError; } });
var archive_staging_js_3 = require("./archive-staging.js");
Object.defineProperty(exports, "mergeExtractedTreeIntoDestination", { enumerable: true, get: function () { return archive_staging_js_3.mergeExtractedTreeIntoDestination; } });
Object.defineProperty(exports, "prepareArchiveDestinationDir", { enumerable: true, get: function () { return archive_staging_js_3.prepareArchiveDestinationDir; } });
Object.defineProperty(exports, "prepareArchiveOutputPath", { enumerable: true, get: function () { return archive_staging_js_3.prepareArchiveOutputPath; } });
Object.defineProperty(exports, "withStagedArchiveDestination", { enumerable: true, get: function () { return archive_staging_js_3.withStagedArchiveDestination; } });
/** @internal */
exports.DEFAULT_MAX_ARCHIVE_BYTES_ZIP = 256 * 1024 * 1024;
/** @internal */
exports.DEFAULT_MAX_ENTRIES = 50000;
/** @internal */
exports.DEFAULT_MAX_EXTRACTED_BYTES = 512 * 1024 * 1024;
/** @internal */
exports.DEFAULT_MAX_ENTRY_BYTES = 256 * 1024 * 1024;
const ERROR_ARCHIVE_SIZE_EXCEEDS_LIMIT = "archive size exceeds limit";
const ERROR_ARCHIVE_ENTRY_COUNT_EXCEEDS_LIMIT = "archive entry count exceeds limit";
const ERROR_ARCHIVE_ENTRY_EXTRACTED_SIZE_EXCEEDS_LIMIT = "archive entry extracted size exceeds limit";
const ERROR_ARCHIVE_EXTRACTED_SIZE_EXCEEDS_LIMIT = "archive extracted size exceeds limit";
const SUPPORTS_NOFOLLOW = process.platform !== "win32" && "O_NOFOLLOW" in node_fs_1.constants;
const OPEN_WRITE_CREATE_FLAGS = node_fs_1.constants.O_WRONLY |
    node_fs_1.constants.O_CREAT |
    node_fs_1.constants.O_EXCL |
    (SUPPORTS_NOFOLLOW ? node_fs_1.constants.O_NOFOLLOW : 0);
const TAR_SUFFIXES = [".tgz", ".tar.gz", ".tar"];
function resolveArchiveKind(filePath) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(filePath);
    if (lower.endsWith(".zip")) {
        return "zip";
    }
    if (TAR_SUFFIXES.some((suffix) => lower.endsWith(suffix))) {
        return "tar";
    }
    return null;
}
async function hasPackedRootMarker(extractDir, rootMarkers) {
    for (const marker of rootMarkers) {
        const trimmed = marker.trim();
        if (!trimmed) {
            continue;
        }
        try {
            await promises_1.default.stat(node_path_1.default.join(extractDir, trimmed));
            return true;
        }
        catch {
            // ignore
        }
    }
    return false;
}
async function resolvePackedRootDir(extractDir, options) {
    const direct = node_path_1.default.join(extractDir, "package");
    try {
        const stat = await promises_1.default.stat(direct);
        if (stat.isDirectory()) {
            return direct;
        }
    }
    catch {
        // ignore
    }
    if ((options?.rootMarkers?.length ?? 0) > 0) {
        const hasMarker = await hasPackedRootMarker(extractDir, options?.rootMarkers ?? []);
        if (hasMarker) {
            return extractDir;
        }
    }
    const entries = await promises_1.default.readdir(extractDir, { withFileTypes: true });
    const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    if (dirs.length !== 1) {
        throw new Error(`unexpected archive layout (dirs: ${dirs.join(", ")})`);
    }
    const onlyDir = dirs[0];
    if (!onlyDir) {
        throw new Error("unexpected archive layout (no package dir found)");
    }
    return node_path_1.default.join(extractDir, onlyDir);
}
async function withTimeout(promise, timeoutMs, label) {
    let timeoutId;
    try {
        return await Promise.race([
            promise,
            new Promise((_, reject) => {
                timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
            }),
        ]);
    }
    finally {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
    }
}
function clampLimit(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return undefined;
    }
    const v = Math.floor(value);
    return v > 0 ? v : undefined;
}
function resolveExtractLimits(limits) {
    // Defaults: defensive, but should not break normal installs.
    return {
        maxArchiveBytes: clampLimit(limits?.maxArchiveBytes) ?? exports.DEFAULT_MAX_ARCHIVE_BYTES_ZIP,
        maxEntries: clampLimit(limits?.maxEntries) ?? exports.DEFAULT_MAX_ENTRIES,
        maxExtractedBytes: clampLimit(limits?.maxExtractedBytes) ?? exports.DEFAULT_MAX_EXTRACTED_BYTES,
        maxEntryBytes: clampLimit(limits?.maxEntryBytes) ?? exports.DEFAULT_MAX_ENTRY_BYTES,
    };
}
function assertArchiveEntryCountWithinLimit(entryCount, limits) {
    if (entryCount > limits.maxEntries) {
        throw new Error(ERROR_ARCHIVE_ENTRY_COUNT_EXCEEDS_LIMIT);
    }
}
function createByteBudgetTracker(limits) {
    let entryBytes = 0;
    let extractedBytes = 0;
    const addBytes = (bytes) => {
        const b = Math.max(0, Math.floor(bytes));
        if (b === 0) {
            return;
        }
        entryBytes += b;
        if (entryBytes > limits.maxEntryBytes) {
            throw new Error(ERROR_ARCHIVE_ENTRY_EXTRACTED_SIZE_EXCEEDS_LIMIT);
        }
        extractedBytes += b;
        if (extractedBytes > limits.maxExtractedBytes) {
            throw new Error(ERROR_ARCHIVE_EXTRACTED_SIZE_EXCEEDS_LIMIT);
        }
    };
    return {
        startEntry() {
            entryBytes = 0;
        },
        addBytes,
        addEntrySize(size) {
            const s = Math.max(0, Math.floor(size));
            if (s > limits.maxEntryBytes) {
                throw new Error(ERROR_ARCHIVE_ENTRY_EXTRACTED_SIZE_EXCEEDS_LIMIT);
            }
            // Note: tar budgets are based on the header-declared size.
            addBytes(s);
        },
    };
}
function createExtractBudgetTransform(params) {
    return new node_stream_1.Transform({
        transform(chunk, _encoding, callback) {
            try {
                const buf = chunk instanceof Buffer ? chunk : Buffer.from(chunk);
                params.onChunkBytes(buf.byteLength);
                callback(null, buf);
            }
            catch (err) {
                callback(err instanceof Error ? err : new Error(String(err)));
            }
        },
    });
}
function symlinkTraversalError(originalPath) {
    return (0, archive_staging_js_1.createArchiveSymlinkTraversalError)(originalPath);
}
async function openZipOutputFile(params) {
    try {
        return await (0, fs_safe_js_1.openWritableFileWithinRoot)({
            rootDir: params.destinationRealDir,
            relativePath: params.relPath,
            mkdir: false,
            mode: 0o666,
        });
    }
    catch (err) {
        if (err instanceof fs_safe_js_1.SafeOpenError &&
            (err.code === "invalid-path" ||
                err.code === "outside-workspace" ||
                err.code === "path-mismatch")) {
            throw symlinkTraversalError(params.originalPath);
        }
        throw err;
    }
}
async function cleanupPartialRegularFile(filePath) {
    let stat;
    try {
        stat = await promises_1.default.lstat(filePath);
    }
    catch (err) {
        if ((0, path_guards_js_1.isNotFoundPathError)(err)) {
            return;
        }
        throw err;
    }
    if (stat.isFile()) {
        await promises_1.default.unlink(filePath).catch(() => undefined);
    }
}
function buildArchiveAtomicTempPath(targetPath) {
    return node_path_1.default.join(node_path_1.default.dirname(targetPath), `.${node_path_1.default.basename(targetPath)}.${process.pid}.${(0, node_crypto_1.randomUUID)()}.tmp`);
}
async function verifyZipWriteResult(params) {
    const opened = await (0, fs_safe_js_1.openFileWithinRoot)({
        rootDir: params.destinationRealDir,
        relativePath: params.relPath,
        rejectHardlinks: true,
    });
    try {
        if (!(0, file_identity_js_1.sameFileIdentity)(opened.stat, params.expectedStat)) {
            throw new fs_safe_js_1.SafeOpenError("path-mismatch", "path changed during zip extract");
        }
        return opened.realPath;
    }
    finally {
        await opened.handle.close().catch(() => undefined);
    }
}
async function readZipEntryStream(entry) {
    if (typeof entry.nodeStream === "function") {
        return entry.nodeStream();
    }
    // Old JSZip: fall back to buffering, but still extract via a stream.
    const buf = await entry.async("nodebuffer");
    return node_stream_1.Readable.from(buf);
}
function resolveZipOutputPath(params) {
    (0, archive_path_js_1.validateArchiveEntryPath)(params.entryPath);
    const relPath = (0, archive_path_js_1.stripArchivePath)(params.entryPath, params.strip);
    if (!relPath) {
        return null;
    }
    (0, archive_path_js_1.validateArchiveEntryPath)(relPath);
    return {
        relPath,
        outPath: (0, archive_path_js_1.resolveArchiveOutputPath)({
            rootDir: params.destinationDir,
            relPath,
            originalPath: params.entryPath,
        }),
    };
}
async function prepareZipOutputPath(params) {
    await (0, archive_staging_js_1.prepareArchiveOutputPath)(params);
}
async function writeZipFileEntry(params) {
    const opened = await openZipOutputFile({
        relPath: params.relPath,
        originalPath: params.entry.name,
        destinationRealDir: params.destinationRealDir,
    });
    params.budget.startEntry();
    const readable = await readZipEntryStream(params.entry);
    const destinationPath = opened.openedRealPath;
    const targetMode = opened.openedStat.mode & 0o777;
    await opened.handle.close().catch(() => undefined);
    let tempHandle = null;
    let tempPath = null;
    let tempStat = null;
    let handleClosedByStream = false;
    try {
        tempPath = buildArchiveAtomicTempPath(destinationPath);
        tempHandle = await promises_1.default.open(tempPath, OPEN_WRITE_CREATE_FLAGS, targetMode || 0o666);
        const writable = tempHandle.createWriteStream();
        writable.once("close", () => {
            handleClosedByStream = true;
        });
        await (0, promises_2.pipeline)(readable, createExtractBudgetTransform({ onChunkBytes: params.budget.addBytes }), writable);
        tempStat = await promises_1.default.stat(tempPath);
        if (!tempStat) {
            throw new Error("zip temp write did not produce file metadata");
        }
        if (!handleClosedByStream) {
            await tempHandle.close().catch(() => undefined);
            handleClosedByStream = true;
        }
        tempHandle = null;
        await promises_1.default.rename(tempPath, destinationPath);
        tempPath = null;
        const verifiedPath = await verifyZipWriteResult({
            destinationRealDir: params.destinationRealDir,
            relPath: params.relPath,
            expectedStat: tempStat,
        });
        // Best-effort permission restore for zip entries created on unix.
        if (typeof params.entry.unixPermissions === "number") {
            const mode = params.entry.unixPermissions & 0o777;
            if (mode !== 0) {
                await promises_1.default.chmod(verifiedPath, mode).catch(() => undefined);
            }
        }
    }
    catch (err) {
        if (tempPath) {
            await promises_1.default.rm(tempPath, { force: true }).catch(() => undefined);
        }
        else {
            await cleanupPartialRegularFile(destinationPath).catch(() => undefined);
        }
        if (err instanceof fs_safe_js_1.SafeOpenError) {
            throw symlinkTraversalError(params.entry.name);
        }
        throw err;
    }
    finally {
        if (tempHandle && !handleClosedByStream) {
            await tempHandle.close().catch(() => undefined);
        }
    }
}
async function extractZip(params) {
    const limits = resolveExtractLimits(params.limits);
    const destinationRealDir = await (0, archive_staging_js_1.prepareArchiveDestinationDir)(params.destDir);
    const stat = await promises_1.default.stat(params.archivePath);
    if (stat.size > limits.maxArchiveBytes) {
        throw new Error(ERROR_ARCHIVE_SIZE_EXCEEDS_LIMIT);
    }
    const buffer = await promises_1.default.readFile(params.archivePath);
    const zip = await jszip_1.default.loadAsync(buffer);
    const entries = Object.values(zip.files);
    const strip = Math.max(0, Math.floor(params.stripComponents ?? 0));
    assertArchiveEntryCountWithinLimit(entries.length, limits);
    const budget = createByteBudgetTracker(limits);
    for (const entry of entries) {
        const output = resolveZipOutputPath({
            entryPath: entry.name,
            strip,
            destinationDir: params.destDir,
        });
        if (!output) {
            continue;
        }
        await prepareZipOutputPath({
            destinationDir: params.destDir,
            destinationRealDir,
            relPath: output.relPath,
            outPath: output.outPath,
            originalPath: entry.name,
            isDirectory: entry.dir,
        });
        if (entry.dir) {
            continue;
        }
        await writeZipFileEntry({
            entry,
            relPath: output.relPath,
            destinationRealDir,
            budget,
        });
    }
}
const BLOCKED_TAR_ENTRY_TYPES = new Set([
    "SymbolicLink",
    "Link",
    "BlockDevice",
    "CharacterDevice",
    "FIFO",
    "Socket",
]);
function readTarEntryInfo(entry) {
    const p = typeof entry === "object" && entry !== null && "path" in entry
        ? String(entry.path)
        : "";
    const t = typeof entry === "object" && entry !== null && "type" in entry
        ? String(entry.type)
        : "";
    const s = typeof entry === "object" &&
        entry !== null &&
        "size" in entry &&
        typeof entry.size === "number" &&
        Number.isFinite(entry.size)
        ? Math.max(0, Math.floor(entry.size))
        : 0;
    return { path: p, type: t, size: s };
}
function createTarEntryPreflightChecker(params) {
    const strip = Math.max(0, Math.floor(params.stripComponents ?? 0));
    const limits = resolveExtractLimits(params.limits);
    let entryCount = 0;
    const budget = createByteBudgetTracker(limits);
    return (entry) => {
        (0, archive_path_js_1.validateArchiveEntryPath)(entry.path, { escapeLabel: params.escapeLabel });
        const relPath = (0, archive_path_js_1.stripArchivePath)(entry.path, strip);
        if (!relPath) {
            return;
        }
        (0, archive_path_js_1.validateArchiveEntryPath)(relPath, { escapeLabel: params.escapeLabel });
        (0, archive_path_js_1.resolveArchiveOutputPath)({
            rootDir: params.rootDir,
            relPath,
            originalPath: entry.path,
            escapeLabel: params.escapeLabel,
        });
        if (BLOCKED_TAR_ENTRY_TYPES.has(entry.type)) {
            throw new Error(`tar entry is a link: ${entry.path}`);
        }
        entryCount += 1;
        assertArchiveEntryCountWithinLimit(entryCount, limits);
        budget.addEntrySize(entry.size);
    };
}
async function extractArchive(params) {
    const kind = params.kind ?? resolveArchiveKind(params.archivePath);
    if (!kind) {
        throw new Error(`unsupported archive: ${params.archivePath}`);
    }
    const label = kind === "zip" ? "extract zip" : "extract tar";
    if (kind === "tar") {
        await withTimeout((async () => {
            const limits = resolveExtractLimits(params.limits);
            const stat = await promises_1.default.stat(params.archivePath);
            if (stat.size > limits.maxArchiveBytes) {
                throw new Error(ERROR_ARCHIVE_SIZE_EXCEEDS_LIMIT);
            }
            const destinationRealDir = await (0, archive_staging_js_1.prepareArchiveDestinationDir)(params.destDir);
            await (0, archive_staging_js_1.withStagedArchiveDestination)({
                destinationRealDir,
                run: async (stagingDir) => {
                    const checkTarEntrySafety = createTarEntryPreflightChecker({
                        rootDir: destinationRealDir,
                        stripComponents: params.stripComponents,
                        limits,
                    });
                    // A canonical cwd is not enough here: tar can still follow
                    // pre-existing child symlinks in the live destination tree.
                    // Extract into a private staging dir first, then merge through
                    // the same safe-open boundary checks used by direct file writes.
                    await tar.x({
                        file: params.archivePath,
                        cwd: stagingDir,
                        strip: Math.max(0, Math.floor(params.stripComponents ?? 0)),
                        gzip: params.tarGzip,
                        preservePaths: false,
                        strict: true,
                        onReadEntry(entry) {
                            try {
                                checkTarEntrySafety(readTarEntryInfo(entry));
                            }
                            catch (err) {
                                const error = err instanceof Error ? err : new Error(String(err));
                                // Node's EventEmitter calls listeners with `this` bound to the
                                // emitter (tar.Unpack), which exposes Parser.abort().
                                const emitter = this;
                                emitter.abort?.(error);
                            }
                        },
                    });
                    await (0, archive_staging_js_1.mergeExtractedTreeIntoDestination)({
                        sourceDir: stagingDir,
                        destinationDir: destinationRealDir,
                        destinationRealDir,
                    });
                },
            });
        })(), params.timeoutMs, label);
        return;
    }
    await withTimeout(extractZip({
        archivePath: params.archivePath,
        destDir: params.destDir,
        stripComponents: params.stripComponents,
        limits: params.limits,
    }), params.timeoutMs, label);
}
async function fileExists(filePath) {
    try {
        await promises_1.default.stat(filePath);
        return true;
    }
    catch {
        return false;
    }
}
async function readJsonFile(filePath) {
    const raw = await promises_1.default.readFile(filePath, "utf-8");
    return JSON.parse(raw);
}
