"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.installPackageDir = installPackageDir;
exports.installPackageDirWithManifestDeps = installPackageDirWithManifestDeps;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const exec_js_1 = require("../process/exec.js");
const archive_js_1 = require("./archive.js");
const install_safe_path_js_1 = require("./install-safe-path.js");
const INSTALL_BASE_CHANGED_ERROR_MESSAGE = "install base directory changed during install";
const INSTALL_BASE_CHANGED_ABORT_WARNING = "Install base directory changed during install; aborting staged publish.";
const INSTALL_BASE_CHANGED_BACKUP_WARNING = "Install base directory changed before backup cleanup; leaving backup in place.";
const STAGED_NPM_PROJECT_CONFIG_NAME = ".npmrc";
const STAGED_NPM_PROJECT_CONFIG_PREFIX = ".openclaw-install-hidden-npmrc-";
function isObjectRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
async function sanitizeManifestForNpmInstall(targetDir) {
    const manifestPath = node_path_1.default.join(targetDir, "package.json");
    let manifestRaw = "";
    try {
        manifestRaw = await promises_1.default.readFile(manifestPath, "utf-8");
    }
    catch {
        return;
    }
    let manifest;
    try {
        const parsed = JSON.parse(manifestRaw);
        if (!isObjectRecord(parsed)) {
            return;
        }
        manifest = parsed;
    }
    catch {
        return;
    }
    const devDependencies = manifest.devDependencies;
    if (!isObjectRecord(devDependencies)) {
        return;
    }
    const filteredEntries = Object.entries(devDependencies).filter(([, rawSpec]) => {
        const spec = typeof rawSpec === "string" ? rawSpec.trim() : "";
        return !spec.startsWith("workspace:");
    });
    if (filteredEntries.length === Object.keys(devDependencies).length) {
        return;
    }
    if (filteredEntries.length === 0) {
        delete manifest.devDependencies;
    }
    else {
        manifest.devDependencies = Object.fromEntries(filteredEntries);
    }
    await promises_1.default.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
}
async function hideProjectNpmConfigForInstall(targetDir) {
    const originalPath = node_path_1.default.join(targetDir, STAGED_NPM_PROJECT_CONFIG_NAME);
    let hiddenDir = "";
    try {
        hiddenDir = await promises_1.default.mkdtemp(node_path_1.default.join(targetDir, STAGED_NPM_PROJECT_CONFIG_PREFIX));
        const hiddenPath = node_path_1.default.join(hiddenDir, STAGED_NPM_PROJECT_CONFIG_NAME);
        await promises_1.default.rename(originalPath, hiddenPath);
        return { hiddenDir, originalPath, hiddenPath };
    }
    catch (error) {
        if (hiddenDir) {
            await promises_1.default.rm(hiddenDir, { recursive: true, force: true }).catch(() => undefined);
        }
        if (error.code === "ENOENT") {
            return null;
        }
        throw error;
    }
}
async function restoreProjectNpmConfigAfterInstall(hiddenConfig) {
    if (!hiddenConfig) {
        return;
    }
    await promises_1.default.rename(hiddenConfig.hiddenPath, hiddenConfig.originalPath);
    await promises_1.default.rm(hiddenConfig.hiddenDir, { recursive: true, force: true });
}
async function assertInstallBoundaryPaths(params) {
    for (const candidatePath of params.candidatePaths) {
        await (0, install_safe_path_js_1.assertCanonicalPathWithinBase)({
            baseDir: params.installBaseDir,
            candidatePath,
            boundaryLabel: "install directory",
        });
    }
}
function isRelativePathInsideBase(relativePath) {
    return (Boolean(relativePath) && relativePath !== ".." && !relativePath.startsWith(`..${node_path_1.default.sep}`));
}
function isInstallBaseChangedError(error) {
    return error instanceof Error && error.message === INSTALL_BASE_CHANGED_ERROR_MESSAGE;
}
async function assertInstallBaseStable(params) {
    const baseLstat = await promises_1.default.lstat(params.installBaseDir);
    if (!baseLstat.isDirectory() || baseLstat.isSymbolicLink()) {
        throw new Error(INSTALL_BASE_CHANGED_ERROR_MESSAGE);
    }
    const currentRealPath = await promises_1.default.realpath(params.installBaseDir);
    if (currentRealPath !== params.expectedRealPath) {
        throw new Error(INSTALL_BASE_CHANGED_ERROR_MESSAGE);
    }
}
async function cleanupInstallTempDir(dirPath) {
    if (!dirPath) {
        return;
    }
    await promises_1.default.rm(dirPath, { recursive: true, force: true }).catch(() => undefined);
}
async function resolveInstallPublishTarget(params) {
    const installBaseResolved = node_path_1.default.resolve(params.installBaseDir);
    const targetResolved = node_path_1.default.resolve(params.targetDir);
    const targetRelativePath = node_path_1.default.relative(installBaseResolved, targetResolved);
    if (!isRelativePathInsideBase(targetRelativePath)) {
        throw new Error("invalid install target path");
    }
    const installBaseRealPath = await promises_1.default.realpath(params.installBaseDir);
    return {
        installBaseRealPath,
        canonicalTargetDir: node_path_1.default.join(installBaseRealPath, targetRelativePath),
    };
}
async function installPackageDir(params) {
    params.logger?.info?.(`Installing to ${params.targetDir}…`);
    const installBaseDir = node_path_1.default.dirname(params.targetDir);
    await promises_1.default.mkdir(installBaseDir, { recursive: true });
    await assertInstallBoundaryPaths({
        installBaseDir,
        candidatePaths: [params.targetDir],
    });
    let installBaseRealPath;
    let canonicalTargetDir;
    try {
        ({ installBaseRealPath, canonicalTargetDir } = await resolveInstallPublishTarget({
            installBaseDir,
            targetDir: params.targetDir,
        }));
    }
    catch (err) {
        return { ok: false, error: `${params.copyErrorPrefix}: ${String(err)}` };
    }
    let stageDir = null;
    let backupDir = null;
    const fail = async (error, cause) => {
        const installBaseChanged = isInstallBaseChangedError(cause);
        if (installBaseChanged) {
            params.logger?.warn?.(INSTALL_BASE_CHANGED_ABORT_WARNING);
        }
        else {
            await restoreBackup();
            if (stageDir) {
                await cleanupInstallTempDir(stageDir);
                stageDir = null;
            }
        }
        return { ok: false, error };
    };
    const failWithCode = async (params, cause) => {
        const failed = await fail(params.error, cause);
        return params.code ? { ...failed, code: params.code } : failed;
    };
    const restoreBackup = async () => {
        if (!backupDir) {
            return;
        }
        await promises_1.default.rename(backupDir, canonicalTargetDir).catch(() => undefined);
        backupDir = null;
    };
    try {
        await assertInstallBoundaryPaths({
            installBaseDir: installBaseRealPath,
            candidatePaths: [canonicalTargetDir],
        });
        stageDir = await promises_1.default.mkdtemp(node_path_1.default.join(installBaseRealPath, ".openclaw-install-stage-"));
        await promises_1.default.cp(params.sourceDir, stageDir, {
            recursive: true,
            // Keep relative symlinks relative to the staged copy. Node's default
            // rewrites them toward the source tree, which makes valid vendored
            // package links look like install-root escapes during post-copy scans.
            verbatimSymlinks: true,
        });
    }
    catch (err) {
        return await fail(`${params.copyErrorPrefix}: ${String(err)}`, err);
    }
    try {
        await params.afterCopy?.(stageDir);
    }
    catch (err) {
        return await fail(`post-copy validation failed: ${String(err)}`, err);
    }
    if (params.hasDeps) {
        try {
            await sanitizeManifestForNpmInstall(stageDir);
            const hiddenProjectNpmConfig = await hideProjectNpmConfigForInstall(stageDir);
            params.logger?.info?.(params.depsLogMessage);
            const npmRes = await (async () => {
                try {
                    return await (0, exec_js_1.runCommandWithTimeout)(
                    // Plugins install into isolated directories, so omitting peer deps can strip
                    // runtime requirements that npm would otherwise materialize for the package.
                    ["npm", "install", "--omit=dev", "--silent", "--ignore-scripts"], {
                        timeoutMs: Math.max(params.timeoutMs, 300000),
                        cwd: stageDir,
                    });
                }
                finally {
                    await restoreProjectNpmConfigAfterInstall(hiddenProjectNpmConfig);
                }
            })();
            if (npmRes.code !== 0) {
                return await fail(`npm install failed: ${npmRes.stderr.trim() || npmRes.stdout.trim()}`);
            }
        }
        catch (error) {
            return await fail(`npm install failed: ${String(error)}`, error);
        }
    }
    if (params.afterInstall) {
        try {
            const postInstallResult = await params.afterInstall(stageDir);
            if (!postInstallResult.ok) {
                return await failWithCode(postInstallResult);
            }
        }
        catch (err) {
            return await fail(`post-install validation failed: ${String(err)}`, err);
        }
    }
    if (params.mode === "update" && (await (0, archive_js_1.fileExists)(canonicalTargetDir))) {
        const backupRoot = node_path_1.default.join(installBaseRealPath, ".openclaw-install-backups");
        backupDir = node_path_1.default.join(backupRoot, `${node_path_1.default.basename(canonicalTargetDir)}-${Date.now()}`);
        try {
            await promises_1.default.mkdir(backupRoot, { recursive: true });
            await assertInstallBoundaryPaths({
                installBaseDir: installBaseRealPath,
                candidatePaths: [backupDir],
            });
            await assertInstallBaseStable({
                installBaseDir,
                expectedRealPath: installBaseRealPath,
            });
            await promises_1.default.rename(canonicalTargetDir, backupDir);
        }
        catch (err) {
            return await fail(`${params.copyErrorPrefix}: ${String(err)}`, err);
        }
    }
    try {
        await assertInstallBaseStable({
            installBaseDir,
            expectedRealPath: installBaseRealPath,
        });
        await promises_1.default.rename(stageDir, canonicalTargetDir);
        stageDir = null;
    }
    catch (err) {
        return await fail(`${params.copyErrorPrefix}: ${String(err)}`, err);
    }
    if (backupDir) {
        try {
            await assertInstallBaseStable({
                installBaseDir,
                expectedRealPath: installBaseRealPath,
            });
        }
        catch (err) {
            if (isInstallBaseChangedError(err)) {
                params.logger?.warn?.(INSTALL_BASE_CHANGED_BACKUP_WARNING);
            }
            backupDir = null;
        }
    }
    if (backupDir) {
        await promises_1.default.rm(backupDir, { recursive: true, force: true }).catch(() => undefined);
    }
    if (stageDir) {
        await cleanupInstallTempDir(stageDir);
    }
    return { ok: true };
}
async function installPackageDirWithManifestDeps(params) {
    return installPackageDir({
        ...params,
        hasDeps: Object.keys(params.manifestDependencies ?? {}).length > 0,
    });
}
