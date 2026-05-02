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
exports.resolveHookInstallDir = resolveHookInstallDir;
exports.installHooksFromArchive = installHooksFromArchive;
exports.installHooksFromNpmSpec = installHooksFromNpmSpec;
exports.installHooksFromPath = installHooksFromPath;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const legacy_names_js_1 = require("../compat/legacy-names.js");
const install_safe_path_js_1 = require("../infra/install-safe-path.js");
const utils_js_1 = require("../utils.js");
const frontmatter_js_1 = require("./frontmatter.js");
let hookInstallRuntimePromise;
async function loadHookInstallRuntime() {
    hookInstallRuntimePromise ?? (hookInstallRuntimePromise = Promise.resolve().then(() => __importStar(require("./install.runtime.js"))));
    return hookInstallRuntimePromise;
}
const defaultLogger = {};
function buildHookInstallForwardParams(params) {
    return {
        dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
        hooksDir: params.hooksDir,
        timeoutMs: params.timeoutMs,
        logger: params.logger,
        mode: params.mode,
        dryRun: params.dryRun,
        expectedHookPackId: params.expectedHookPackId,
    };
}
function validateHookId(hookId) {
    if (!hookId) {
        return "invalid hook name: missing";
    }
    if (hookId === "." || hookId === "..") {
        return "invalid hook name: reserved path segment";
    }
    if (hookId.includes("/") || hookId.includes("\\")) {
        return "invalid hook name: path separators not allowed";
    }
    return null;
}
function resolveHookInstallDir(hookId, hooksDir) {
    const hooksBase = hooksDir ? (0, utils_js_1.resolveUserPath)(hooksDir) : node_path_1.default.join(utils_js_1.CONFIG_DIR, "hooks");
    const hookIdError = validateHookId(hookId);
    if (hookIdError) {
        throw new Error(hookIdError);
    }
    const targetDirResult = (0, install_safe_path_js_1.resolveSafeInstallDir)({
        baseDir: hooksBase,
        id: hookId,
        invalidNameMessage: "invalid hook name: path traversal detected",
    });
    if (!targetDirResult.ok) {
        throw new Error(targetDirResult.error);
    }
    return targetDirResult.path;
}
async function ensureOpenClawHooks(manifest) {
    const hooks = manifest[legacy_names_js_1.MANIFEST_KEY]?.hooks;
    if (!Array.isArray(hooks)) {
        throw new Error("package.json missing openclaw.hooks");
    }
    const list = hooks.map((e) => (typeof e === "string" ? e.trim() : "")).filter(Boolean);
    if (list.length === 0) {
        throw new Error("package.json openclaw.hooks is empty");
    }
    return list;
}
async function resolveInstallTargetDir(id, hooksDir) {
    const runtime = await loadHookInstallRuntime();
    const baseHooksDir = hooksDir ? (0, utils_js_1.resolveUserPath)(hooksDir) : node_path_1.default.join(utils_js_1.CONFIG_DIR, "hooks");
    return await runtime.resolveCanonicalInstallTarget({
        baseDir: baseHooksDir,
        id,
        invalidNameMessage: "invalid hook name: path traversal detected",
        boundaryLabel: "hooks directory",
    });
}
async function resolveAvailableHookInstallTarget(params) {
    const runtime = await loadHookInstallRuntime();
    const targetDirResult = await resolveInstallTargetDir(params.id, params.hooksDir);
    if (!targetDirResult.ok) {
        return targetDirResult;
    }
    const targetDir = targetDirResult.targetDir;
    const availability = await runtime.ensureInstallTargetAvailable({
        mode: params.mode,
        targetDir,
        alreadyExistsError: params.alreadyExistsError(targetDir),
    });
    if (!availability.ok) {
        return availability;
    }
    return { ok: true, targetDir };
}
async function installFromResolvedHookDir(resolvedDir, params) {
    const runtime = await loadHookInstallRuntime();
    const manifestPath = node_path_1.default.join(resolvedDir, "package.json");
    if (await runtime.fileExists(manifestPath)) {
        return await installHookPackageFromDir({
            packageDir: resolvedDir,
            hooksDir: params.hooksDir,
            timeoutMs: params.timeoutMs,
            logger: params.logger,
            mode: params.mode,
            dryRun: params.dryRun,
            expectedHookPackId: params.expectedHookPackId,
        });
    }
    return await installHookFromDir({
        hookDir: resolvedDir,
        hooksDir: params.hooksDir,
        logger: params.logger,
        mode: params.mode,
        dryRun: params.dryRun,
        expectedHookPackId: params.expectedHookPackId,
    });
}
async function resolveHookNameFromDir(hookDir) {
    const runtime = await loadHookInstallRuntime();
    const hookMdPath = node_path_1.default.join(hookDir, "HOOK.md");
    if (!(await runtime.fileExists(hookMdPath))) {
        throw new Error(`HOOK.md missing in ${hookDir}`);
    }
    const raw = await promises_1.default.readFile(hookMdPath, "utf-8");
    const frontmatter = (0, frontmatter_js_1.parseFrontmatter)(raw);
    return frontmatter.name || node_path_1.default.basename(hookDir);
}
async function validateHookDir(hookDir) {
    const runtime = await loadHookInstallRuntime();
    const hookMdPath = node_path_1.default.join(hookDir, "HOOK.md");
    if (!(await runtime.fileExists(hookMdPath))) {
        throw new Error(`HOOK.md missing in ${hookDir}`);
    }
    const handlerCandidates = ["handler.ts", "handler.js", "index.ts", "index.js"];
    const hasHandler = await Promise.all(handlerCandidates.map(async (candidate) => runtime.fileExists(node_path_1.default.join(hookDir, candidate)))).then((results) => results.some(Boolean));
    if (!hasHandler) {
        throw new Error(`handler.ts/handler.js/index.ts/index.js missing in ${hookDir}`);
    }
}
async function installHookPackageFromDir(params) {
    const runtime = await loadHookInstallRuntime();
    const { logger, timeoutMs, mode, dryRun } = runtime.resolveTimedInstallModeOptions(params, defaultLogger);
    const manifestPath = node_path_1.default.join(params.packageDir, "package.json");
    if (!(await runtime.fileExists(manifestPath))) {
        return { ok: false, error: "package.json missing" };
    }
    let manifest;
    try {
        manifest = await runtime.readJsonFile(manifestPath);
    }
    catch (err) {
        return { ok: false, error: `invalid package.json: ${String(err)}` };
    }
    let hookEntries;
    try {
        hookEntries = await ensureOpenClawHooks(manifest);
    }
    catch (err) {
        return { ok: false, error: String(err) };
    }
    const pkgName = typeof manifest.name === "string" ? manifest.name : "";
    const hookPackId = pkgName ? (0, install_safe_path_js_1.unscopedPackageName)(pkgName) : node_path_1.default.basename(params.packageDir);
    const hookIdError = validateHookId(hookPackId);
    if (hookIdError) {
        return { ok: false, error: hookIdError };
    }
    if (params.expectedHookPackId && params.expectedHookPackId !== hookPackId) {
        return {
            ok: false,
            error: `hook pack id mismatch: expected ${params.expectedHookPackId}, got ${hookPackId}`,
        };
    }
    const target = await resolveAvailableHookInstallTarget({
        id: hookPackId,
        hooksDir: params.hooksDir,
        mode,
        alreadyExistsError: (targetDir) => `hook pack already exists: ${targetDir} (delete it first)`,
    });
    if (!target.ok) {
        return target;
    }
    const targetDir = target.targetDir;
    const resolvedHooks = [];
    for (const entry of hookEntries) {
        const hookDir = node_path_1.default.resolve(params.packageDir, entry);
        if (!runtime.isPathInside(params.packageDir, hookDir)) {
            return {
                ok: false,
                error: `openclaw.hooks entry escapes package directory: ${entry}`,
            };
        }
        await validateHookDir(hookDir);
        if (!runtime.isPathInsideWithRealpath(params.packageDir, hookDir, {
            requireRealpath: true,
        })) {
            return {
                ok: false,
                error: `openclaw.hooks entry resolves outside package directory: ${entry}`,
            };
        }
        const hookName = await resolveHookNameFromDir(hookDir);
        resolvedHooks.push(hookName);
    }
    if (dryRun) {
        return {
            ok: true,
            hookPackId,
            hooks: resolvedHooks,
            targetDir,
            version: typeof manifest.version === "string" ? manifest.version : undefined,
        };
    }
    const installRes = await runtime.installPackageDirWithManifestDeps({
        sourceDir: params.packageDir,
        targetDir,
        mode,
        timeoutMs,
        logger,
        copyErrorPrefix: "failed to copy hook pack",
        depsLogMessage: "Installing hook pack dependencies…",
        manifestDependencies: manifest.dependencies,
    });
    if (!installRes.ok) {
        return installRes;
    }
    return {
        ok: true,
        hookPackId,
        hooks: resolvedHooks,
        targetDir,
        version: typeof manifest.version === "string" ? manifest.version : undefined,
    };
}
async function installHookFromDir(params) {
    const runtime = await loadHookInstallRuntime();
    const { logger, mode, dryRun } = runtime.resolveInstallModeOptions(params, defaultLogger);
    await validateHookDir(params.hookDir);
    const hookName = await resolveHookNameFromDir(params.hookDir);
    const hookIdError = validateHookId(hookName);
    if (hookIdError) {
        return { ok: false, error: hookIdError };
    }
    if (params.expectedHookPackId && params.expectedHookPackId !== hookName) {
        return {
            ok: false,
            error: `hook id mismatch: expected ${params.expectedHookPackId}, got ${hookName}`,
        };
    }
    const target = await resolveAvailableHookInstallTarget({
        id: hookName,
        hooksDir: params.hooksDir,
        mode,
        alreadyExistsError: (targetDir) => `hook already exists: ${targetDir} (delete it first)`,
    });
    if (!target.ok) {
        return target;
    }
    const targetDir = target.targetDir;
    if (dryRun) {
        return { ok: true, hookPackId: hookName, hooks: [hookName], targetDir };
    }
    const installRes = await runtime.installPackageDir({
        sourceDir: params.hookDir,
        targetDir,
        mode,
        timeoutMs: 120000,
        logger,
        copyErrorPrefix: "failed to copy hook",
        hasDeps: false,
        depsLogMessage: "Installing hook dependencies…",
    });
    if (!installRes.ok) {
        return installRes;
    }
    return { ok: true, hookPackId: hookName, hooks: [hookName], targetDir };
}
async function installHooksFromArchive(params) {
    const runtime = await loadHookInstallRuntime();
    const logger = params.logger ?? defaultLogger;
    const timeoutMs = params.timeoutMs ?? 120000;
    const archivePathResult = await runtime.resolveArchiveSourcePath(params.archivePath);
    if (!archivePathResult.ok) {
        return archivePathResult;
    }
    const archivePath = archivePathResult.path;
    return await runtime.withExtractedArchiveRoot({
        archivePath,
        tempDirPrefix: "openclaw-hook-",
        timeoutMs,
        logger,
        onExtracted: async (rootDir) => await installFromResolvedHookDir(rootDir, buildHookInstallForwardParams({
            hooksDir: params.hooksDir,
            timeoutMs,
            logger,
            mode: params.mode,
            dryRun: params.dryRun,
            expectedHookPackId: params.expectedHookPackId,
        })),
    });
}
async function installHooksFromNpmSpec(params) {
    const runtime = await loadHookInstallRuntime();
    const { logger, timeoutMs, mode, dryRun } = runtime.resolveTimedInstallModeOptions(params, defaultLogger);
    const expectedHookPackId = params.expectedHookPackId;
    const spec = params.spec;
    logger.info?.(`Downloading ${spec.trim()}…`);
    return await runtime.installFromValidatedNpmSpecArchive({
        tempDirPrefix: "openclaw-hook-pack-",
        spec,
        timeoutMs,
        expectedIntegrity: params.expectedIntegrity,
        onIntegrityDrift: params.onIntegrityDrift,
        warn: (message) => {
            logger.warn?.(message);
        },
        installFromArchive: installHooksFromArchive,
        archiveInstallParams: buildHookInstallForwardParams({
            hooksDir: params.hooksDir,
            timeoutMs,
            logger,
            mode,
            dryRun,
            expectedHookPackId,
        }),
    });
}
async function installHooksFromPath(params) {
    const runtime = await loadHookInstallRuntime();
    const pathResult = await runtime.resolveExistingInstallPath(params.path);
    if (!pathResult.ok) {
        return pathResult;
    }
    const { resolvedPath: resolved, stat } = pathResult;
    const forwardParams = buildHookInstallForwardParams({
        dangerouslyForceUnsafeInstall: params.dangerouslyForceUnsafeInstall,
        hooksDir: params.hooksDir,
        timeoutMs: params.timeoutMs,
        logger: params.logger,
        mode: params.mode,
        dryRun: params.dryRun,
        expectedHookPackId: params.expectedHookPackId,
    });
    if (stat.isDirectory()) {
        return await installFromResolvedHookDir(resolved, forwardParams);
    }
    if (!runtime.resolveArchiveKind(resolved)) {
        return { ok: false, error: `unsupported hook file: ${resolved}` };
    }
    return await installHooksFromArchive({
        archivePath: resolved,
        ...forwardParams,
    });
}
