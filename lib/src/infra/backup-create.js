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
exports.formatBackupCreateSummary = formatBackupCreateSummary;
exports.createBackupArchive = createBackupArchive;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const backup_shared_js_1 = require("../commands/backup-shared.js");
const cleanup_utils_js_1 = require("../commands/cleanup-utils.js");
const utils_js_1 = require("../utils.js");
const version_js_1 = require("../version.js");
let tarRuntimePromise;
function loadTarRuntime() {
    tarRuntimePromise ?? (tarRuntimePromise = Promise.resolve().then(() => __importStar(require("tar"))));
    return tarRuntimePromise;
}
async function resolveOutputPath(params) {
    const basename = (0, backup_shared_js_1.buildBackupArchiveBasename)(params.nowMs);
    const rawOutput = params.output?.trim();
    if (!rawOutput) {
        const cwd = node_path_1.default.resolve(process.cwd());
        const canonicalCwd = await promises_1.default.realpath(cwd).catch(() => cwd);
        const cwdInsideSource = params.includedAssets.some((asset) => (0, cleanup_utils_js_1.isPathWithin)(canonicalCwd, asset.sourcePath));
        const defaultDir = cwdInsideSource ? ((0, utils_js_1.resolveHomeDir)() ?? node_path_1.default.dirname(params.stateDir)) : cwd;
        return node_path_1.default.resolve(defaultDir, basename);
    }
    const resolved = (0, utils_js_1.resolveUserPath)(rawOutput);
    if (rawOutput.endsWith("/") || rawOutput.endsWith("\\")) {
        return node_path_1.default.join(resolved, basename);
    }
    try {
        const stat = await promises_1.default.stat(resolved);
        if (stat.isDirectory()) {
            return node_path_1.default.join(resolved, basename);
        }
    }
    catch {
        // Treat as a file path when the target does not exist yet.
    }
    return resolved;
}
async function assertOutputPathReady(outputPath) {
    try {
        await promises_1.default.access(outputPath);
        throw new Error(`Refusing to overwrite existing backup archive: ${outputPath}`);
    }
    catch (err) {
        const code = err?.code;
        if (code === "ENOENT") {
            return;
        }
        throw err;
    }
}
function buildTempArchivePath(outputPath) {
    return `${outputPath}.${(0, node_crypto_1.randomUUID)()}.tmp`;
}
function isLinkUnsupportedError(code) {
    return code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "EPERM";
}
async function publishTempArchive(params) {
    try {
        await promises_1.default.link(params.tempArchivePath, params.outputPath);
    }
    catch (err) {
        const code = err?.code;
        if (code === "EEXIST") {
            throw new Error(`Refusing to overwrite existing backup archive: ${params.outputPath}`, {
                cause: err,
            });
        }
        if (!isLinkUnsupportedError(code)) {
            throw err;
        }
        try {
            // Some backup targets support ordinary files but not hard links.
            await promises_1.default.copyFile(params.tempArchivePath, params.outputPath, node_fs_1.constants.COPYFILE_EXCL);
        }
        catch (copyErr) {
            const copyCode = copyErr?.code;
            if (copyCode !== "EEXIST") {
                await promises_1.default.rm(params.outputPath, { force: true }).catch(() => undefined);
            }
            if (copyCode === "EEXIST") {
                throw new Error(`Refusing to overwrite existing backup archive: ${params.outputPath}`, {
                    cause: copyErr,
                });
            }
            throw copyErr;
        }
    }
    await promises_1.default.rm(params.tempArchivePath, { force: true });
}
async function canonicalizePathForContainment(targetPath) {
    const resolved = node_path_1.default.resolve(targetPath);
    const suffix = [];
    let probe = resolved;
    while (true) {
        try {
            const realProbe = await promises_1.default.realpath(probe);
            return suffix.length === 0 ? realProbe : node_path_1.default.join(realProbe, ...suffix.toReversed());
        }
        catch {
            const parent = node_path_1.default.dirname(probe);
            if (parent === probe) {
                return resolved;
            }
            suffix.push(node_path_1.default.basename(probe));
            probe = parent;
        }
    }
}
function buildManifest(params) {
    return {
        schemaVersion: 1,
        createdAt: params.createdAt,
        archiveRoot: params.archiveRoot,
        runtimeVersion: (0, version_js_1.resolveRuntimeServiceVersion)(),
        platform: process.platform,
        nodeVersion: process.version,
        options: {
            includeWorkspace: params.includeWorkspace,
            onlyConfig: params.onlyConfig,
        },
        paths: {
            stateDir: params.stateDir,
            configPath: params.configPath,
            oauthDir: params.oauthDir,
            workspaceDirs: params.workspaceDirs,
        },
        assets: params.assets.map((asset) => ({
            kind: asset.kind,
            sourcePath: asset.sourcePath,
            archivePath: asset.archivePath,
        })),
        skipped: params.skipped.map((entry) => ({
            kind: entry.kind,
            sourcePath: entry.sourcePath,
            reason: entry.reason,
            coveredBy: entry.coveredBy,
        })),
    };
}
function formatBackupCreateSummary(result) {
    const lines = [`Backup archive: ${result.archivePath}`];
    lines.push(`Included ${result.assets.length} path${result.assets.length === 1 ? "" : "s"}:`);
    for (const asset of result.assets) {
        lines.push(`- ${asset.kind}: ${asset.displayPath}`);
    }
    if (result.skipped.length > 0) {
        lines.push(`Skipped ${result.skipped.length} path${result.skipped.length === 1 ? "" : "s"}:`);
        for (const entry of result.skipped) {
            if (entry.reason === "covered" && entry.coveredBy) {
                lines.push(`- ${entry.kind}: ${entry.displayPath} (${entry.reason} by ${entry.coveredBy})`);
            }
            else {
                lines.push(`- ${entry.kind}: ${entry.displayPath} (${entry.reason})`);
            }
        }
    }
    if (result.dryRun) {
        lines.push("Dry run only; archive was not written.");
    }
    else {
        lines.push(`Created ${result.archivePath}`);
        if (result.verified) {
            lines.push("Archive verification: passed");
        }
    }
    return lines;
}
function remapArchiveEntryPath(params) {
    const normalizedEntry = node_path_1.default.resolve(params.entryPath);
    if (normalizedEntry === params.manifestPath) {
        return node_path_1.default.posix.join(params.archiveRoot, "manifest.json");
    }
    return (0, backup_shared_js_1.buildBackupArchivePath)(params.archiveRoot, normalizedEntry);
}
async function createBackupArchive(opts = {}) {
    const nowMs = opts.nowMs ?? Date.now();
    const archiveRoot = (0, backup_shared_js_1.buildBackupArchiveRoot)(nowMs);
    const onlyConfig = Boolean(opts.onlyConfig);
    const includeWorkspace = onlyConfig ? false : (opts.includeWorkspace ?? true);
    const plan = await (0, backup_shared_js_1.resolveBackupPlanFromDisk)({ includeWorkspace, onlyConfig, nowMs });
    const outputPath = await resolveOutputPath({
        output: opts.output,
        nowMs,
        includedAssets: plan.included,
        stateDir: plan.stateDir,
    });
    if (plan.included.length === 0) {
        throw new Error(onlyConfig
            ? "No OpenClaw config file was found to back up."
            : "No local OpenClaw state was found to back up.");
    }
    const canonicalOutputPath = await canonicalizePathForContainment(outputPath);
    const overlappingAsset = plan.included.find((asset) => (0, cleanup_utils_js_1.isPathWithin)(canonicalOutputPath, asset.sourcePath));
    if (overlappingAsset) {
        throw new Error(`Backup output must not be written inside a source path: ${outputPath} is inside ${overlappingAsset.sourcePath}`);
    }
    if (!opts.dryRun) {
        await assertOutputPathReady(outputPath);
    }
    const createdAt = new Date(nowMs).toISOString();
    const result = {
        createdAt,
        archiveRoot,
        archivePath: outputPath,
        dryRun: Boolean(opts.dryRun),
        includeWorkspace,
        onlyConfig,
        verified: false,
        assets: plan.included,
        skipped: plan.skipped,
    };
    if (opts.dryRun) {
        return result;
    }
    await promises_1.default.mkdir(node_path_1.default.dirname(outputPath), { recursive: true });
    const tempDir = await promises_1.default.mkdtemp(node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-backup-"));
    const manifestPath = node_path_1.default.join(tempDir, "manifest.json");
    const tempArchivePath = buildTempArchivePath(outputPath);
    try {
        const manifest = buildManifest({
            createdAt,
            archiveRoot,
            includeWorkspace,
            onlyConfig,
            assets: result.assets,
            skipped: result.skipped,
            stateDir: plan.stateDir,
            configPath: plan.configPath,
            oauthDir: plan.oauthDir,
            workspaceDirs: plan.workspaceDirs,
        });
        await promises_1.default.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
        const tar = await loadTarRuntime();
        await tar.c({
            file: tempArchivePath,
            gzip: true,
            portable: true,
            preservePaths: true,
            onWriteEntry: (entry) => {
                entry.path = remapArchiveEntryPath({
                    entryPath: entry.path,
                    manifestPath,
                    archiveRoot,
                });
            },
        }, [manifestPath, ...result.assets.map((asset) => asset.sourcePath)]);
        await publishTempArchive({ tempArchivePath, outputPath });
    }
    finally {
        await promises_1.default.rm(tempArchivePath, { force: true }).catch(() => undefined);
        await promises_1.default.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
    return result;
}
