"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearPluginDiscoveryCache = clearPluginDiscoveryCache;
exports.discoverOpenClawPlugins = discoverOpenClawPlugins;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const bundle_manifest_js_1 = require("./bundle-manifest.js");
const manifest_js_1 = require("./manifest.js");
const path_safety_js_1 = require("./path-safety.js");
const roots_js_1 = require("./roots.js");
const EXTENSION_EXTS = new Set([".ts", ".js", ".mts", ".cts", ".mjs", ".cjs"]);
const SCANNED_DIRECTORY_IGNORE_NAMES = new Set([
    ".git",
    ".hg",
    ".svn",
    ".turbo",
    ".yarn",
    ".yarn-cache",
    "build",
    "coverage",
    "dist",
    "node_modules",
]);
const discoveryCache = new Map();
// Keep a short cache window to collapse bursty reloads during startup flows.
const DEFAULT_DISCOVERY_CACHE_MS = 1000;
function clearPluginDiscoveryCache() {
    discoveryCache.clear();
}
function resolveDiscoveryCacheMs(env) {
    const raw = env.OPENCLAW_PLUGIN_DISCOVERY_CACHE_MS?.trim();
    if (raw === "" || raw === "0") {
        return 0;
    }
    if (!raw) {
        return DEFAULT_DISCOVERY_CACHE_MS;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
        return DEFAULT_DISCOVERY_CACHE_MS;
    }
    return Math.max(0, parsed);
}
function shouldUseDiscoveryCache(env) {
    const disabled = env.OPENCLAW_DISABLE_PLUGIN_DISCOVERY_CACHE?.trim();
    if (disabled) {
        return false;
    }
    return resolveDiscoveryCacheMs(env) > 0;
}
function buildScopedDiscoveryCacheKey(params) {
    const { roots, loadPaths } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        loadPaths: params.extraPaths,
        env: params.env,
    });
    const workspaceKey = roots.workspace ?? "";
    const bundledRoot = roots.stock ?? "";
    const ownershipUid = params.ownershipUid ?? currentUid();
    return `scoped::${workspaceKey}::${bundledRoot}::${ownershipUid ?? "none"}::${JSON.stringify(loadPaths)}`;
}
function buildSharedDiscoveryCacheKey(params) {
    const roots = (0, roots_js_1.resolvePluginSourceRoots)({ env: params.env });
    const configExtensionsRoot = roots.global ?? "";
    const bundledRoot = roots.stock ?? "";
    const ownershipUid = params.ownershipUid ?? currentUid();
    return `shared::${ownershipUid ?? "none"}::${configExtensionsRoot}::${bundledRoot}`;
}
function currentUid(overrideUid) {
    if (overrideUid !== undefined) {
        return overrideUid;
    }
    if (process.platform === "win32") {
        return null;
    }
    if (typeof process.getuid !== "function") {
        return null;
    }
    return process.getuid();
}
function checkSourceEscapesRoot(params) {
    const sourceRealPath = (0, path_safety_js_1.safeRealpathSync)(params.source);
    const rootRealPath = (0, path_safety_js_1.safeRealpathSync)(params.rootDir);
    if (!sourceRealPath || !rootRealPath) {
        return null;
    }
    if ((0, path_safety_js_1.isPathInside)(rootRealPath, sourceRealPath)) {
        return null;
    }
    return {
        reason: "source_escapes_root",
        sourcePath: params.source,
        rootPath: params.rootDir,
        targetPath: params.source,
        sourceRealPath,
        rootRealPath,
    };
}
function checkPathStatAndPermissions(params) {
    if (process.platform === "win32") {
        return null;
    }
    const pathsToCheck = [params.rootDir, params.source];
    const seen = new Set();
    for (const targetPath of pathsToCheck) {
        const normalized = node_path_1.default.resolve(targetPath);
        if (seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        let stat = (0, path_safety_js_1.safeStatSync)(targetPath);
        if (!stat) {
            return {
                reason: "path_stat_failed",
                sourcePath: params.source,
                rootPath: params.rootDir,
                targetPath,
            };
        }
        let modeBits = stat.mode & 0o777;
        if ((modeBits & 0o002) !== 0 && params.origin === "bundled") {
            // npm/global installs can create package-managed extension dirs without
            // directory entries in the tarball, which may widen them to 0777.
            // Tighten bundled dirs in place before applying the normal safety gate.
            try {
                node_fs_1.default.chmodSync(targetPath, modeBits & ~0o022);
                const repairedStat = (0, path_safety_js_1.safeStatSync)(targetPath);
                if (!repairedStat) {
                    return {
                        reason: "path_stat_failed",
                        sourcePath: params.source,
                        rootPath: params.rootDir,
                        targetPath,
                    };
                }
                stat = repairedStat;
                modeBits = repairedStat.mode & 0o777;
            }
            catch {
                // Fall through to the normal block path below when repair is not possible.
            }
        }
        if ((modeBits & 0o002) !== 0) {
            return {
                reason: "path_world_writable",
                sourcePath: params.source,
                rootPath: params.rootDir,
                targetPath,
                modeBits,
            };
        }
        if (params.origin !== "bundled" &&
            params.uid !== null &&
            typeof stat.uid === "number" &&
            stat.uid !== params.uid &&
            stat.uid !== 0) {
            return {
                reason: "path_suspicious_ownership",
                sourcePath: params.source,
                rootPath: params.rootDir,
                targetPath,
                foundUid: stat.uid,
                expectedUid: params.uid,
            };
        }
    }
    return null;
}
function findCandidateBlockIssue(params) {
    const escaped = checkSourceEscapesRoot({
        source: params.source,
        rootDir: params.rootDir,
    });
    if (escaped) {
        return escaped;
    }
    return checkPathStatAndPermissions({
        source: params.source,
        rootDir: params.rootDir,
        origin: params.origin,
        uid: currentUid(params.ownershipUid),
    });
}
function formatCandidateBlockMessage(issue) {
    if (issue.reason === "source_escapes_root") {
        return `blocked plugin candidate: source escapes plugin root (${issue.sourcePath} -> ${issue.sourceRealPath}; root=${issue.rootRealPath})`;
    }
    if (issue.reason === "path_stat_failed") {
        return `blocked plugin candidate: cannot stat path (${issue.targetPath})`;
    }
    if (issue.reason === "path_world_writable") {
        return `blocked plugin candidate: world-writable path (${issue.targetPath}, mode=${(0, path_safety_js_1.formatPosixMode)(issue.modeBits ?? 0)})`;
    }
    return `blocked plugin candidate: suspicious ownership (${issue.targetPath}, uid=${issue.foundUid}, expected uid=${issue.expectedUid} or root)`;
}
function isUnsafePluginCandidate(params) {
    const issue = findCandidateBlockIssue({
        source: params.source,
        rootDir: params.rootDir,
        origin: params.origin,
        ownershipUid: params.ownershipUid,
    });
    if (!issue) {
        return false;
    }
    params.diagnostics.push({
        level: "warn",
        source: issue.targetPath,
        message: formatCandidateBlockMessage(issue),
    });
    return true;
}
function isExtensionFile(filePath) {
    const ext = node_path_1.default.extname(filePath);
    if (!EXTENSION_EXTS.has(ext)) {
        return false;
    }
    if (filePath.endsWith(".d.ts")) {
        return false;
    }
    const baseName = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(filePath));
    return (!baseName.includes(".test.") &&
        !baseName.includes(".live.test.") &&
        !baseName.includes(".e2e.test."));
}
function shouldIgnoreScannedDirectory(dirName) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(dirName);
    if (!normalized) {
        return true;
    }
    if (SCANNED_DIRECTORY_IGNORE_NAMES.has(normalized)) {
        return true;
    }
    if (normalized.endsWith(".bak")) {
        return true;
    }
    if (normalized.includes(".backup-")) {
        return true;
    }
    if (normalized.includes(".disabled")) {
        return true;
    }
    return false;
}
function resolvesToSameDirectory(left, right) {
    if (!left || !right) {
        return false;
    }
    const leftRealPath = (0, path_safety_js_1.safeRealpathSync)(left);
    const rightRealPath = (0, path_safety_js_1.safeRealpathSync)(right);
    if (leftRealPath && rightRealPath) {
        return leftRealPath === rightRealPath;
    }
    return node_path_1.default.resolve(left) === node_path_1.default.resolve(right);
}
function createDiscoveryResult() {
    return {
        candidates: [],
        diagnostics: [],
    };
}
function mergeDiscoveryResult(target, source, seenSources) {
    for (const candidate of source.candidates) {
        const key = candidate.source;
        if (seenSources.has(key)) {
            continue;
        }
        seenSources.add(key);
        target.candidates.push(candidate);
    }
    target.diagnostics.push(...source.diagnostics);
}
function getCachedDiscoveryResult(params) {
    const ttl = resolveDiscoveryCacheMs(params.env);
    if (params.cacheEnabled) {
        const cached = discoveryCache.get(params.cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.result;
        }
    }
    const result = params.load();
    if (params.cacheEnabled && ttl > 0) {
        discoveryCache.set(params.cacheKey, { expiresAt: Date.now() + ttl, result });
    }
    return result;
}
function readPackageManifest(dir, rejectHardlinks = true) {
    const manifestPath = node_path_1.default.join(dir, "package.json");
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: manifestPath,
        rootPath: dir,
        boundaryLabel: "plugin package directory",
        rejectHardlinks,
    });
    if (!opened.ok) {
        return null;
    }
    try {
        const raw = node_fs_1.default.readFileSync(opened.fd, "utf-8");
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function deriveIdHint(params) {
    const base = node_path_1.default.basename(params.filePath, node_path_1.default.extname(params.filePath));
    const rawManifestId = params.manifestId?.trim();
    if (rawManifestId) {
        return params.hasMultipleExtensions ? `${rawManifestId}/${base}` : rawManifestId;
    }
    const rawPackageName = params.packageName?.trim();
    if (!rawPackageName) {
        return base;
    }
    // Prefer the unscoped name so config keys stay stable even when the npm
    // package is scoped (example: @openclaw/voice-call -> voice-call).
    const unscoped = rawPackageName.includes("/")
        ? (rawPackageName.split("/").pop() ?? rawPackageName)
        : rawPackageName;
    const normalizedPackageId = unscoped.endsWith("-provider") && unscoped.length > "-provider".length
        ? unscoped.slice(0, -"-provider".length)
        : unscoped;
    if (!params.hasMultipleExtensions) {
        return normalizedPackageId;
    }
    return `${normalizedPackageId}/${base}`;
}
function resolveIdHintManifestId(rootDir, rejectHardlinks) {
    const manifest = (0, manifest_js_1.loadPluginManifest)(rootDir, rejectHardlinks);
    return manifest.ok ? manifest.manifest.id : undefined;
}
function addCandidate(params) {
    const resolved = node_path_1.default.resolve(params.source);
    if (params.seen.has(resolved)) {
        return;
    }
    const resolvedRoot = (0, path_safety_js_1.safeRealpathSync)(params.rootDir) ?? node_path_1.default.resolve(params.rootDir);
    if (isUnsafePluginCandidate({
        source: resolved,
        rootDir: resolvedRoot,
        origin: params.origin,
        diagnostics: params.diagnostics,
        ownershipUid: params.ownershipUid,
    })) {
        return;
    }
    params.seen.add(resolved);
    const manifest = params.manifest ?? null;
    params.candidates.push({
        idHint: params.idHint,
        source: resolved,
        setupSource: params.setupSource,
        rootDir: resolvedRoot,
        origin: params.origin,
        format: params.format ?? "openclaw",
        bundleFormat: params.bundleFormat,
        workspaceDir: params.workspaceDir,
        packageName: (0, string_coerce_js_1.normalizeOptionalString)(manifest?.name),
        packageVersion: (0, string_coerce_js_1.normalizeOptionalString)(manifest?.version),
        packageDescription: (0, string_coerce_js_1.normalizeOptionalString)(manifest?.description),
        packageDir: params.packageDir,
        packageManifest: (0, manifest_js_1.getPackageManifestMetadata)(manifest ?? undefined),
        bundledManifest: params.bundledManifest,
        bundledManifestPath: params.bundledManifestPath,
    });
}
function discoverBundleInRoot(params) {
    const bundleFormat = (0, bundle_manifest_js_1.detectBundleManifestFormat)(params.rootDir);
    if (!bundleFormat) {
        return "none";
    }
    const bundleManifest = (0, bundle_manifest_js_1.loadBundleManifest)({
        rootDir: params.rootDir,
        bundleFormat,
        rejectHardlinks: params.origin !== "bundled",
    });
    if (!bundleManifest.ok) {
        params.diagnostics.push({
            level: "error",
            message: bundleManifest.error,
            source: bundleManifest.manifestPath,
        });
        return "invalid";
    }
    addCandidate({
        candidates: params.candidates,
        diagnostics: params.diagnostics,
        seen: params.seen,
        idHint: bundleManifest.manifest.id,
        source: params.rootDir,
        rootDir: params.rootDir,
        origin: params.origin,
        format: "bundle",
        bundleFormat,
        ownershipUid: params.ownershipUid,
        workspaceDir: params.workspaceDir,
    });
    return "added";
}
function resolvePackageEntrySource(params) {
    const source = node_path_1.default.resolve(params.packageDir, params.entryPath);
    const rejectHardlinks = params.rejectHardlinks ?? true;
    const candidates = [source];
    const openCandidate = (absolutePath) => {
        const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
            absolutePath,
            rootPath: params.packageDir,
            boundaryLabel: "plugin package directory",
            rejectHardlinks,
        });
        if (!opened.ok) {
            return (0, boundary_file_read_js_1.matchBoundaryFileOpenFailure)(opened, {
                path: () => null,
                io: () => {
                    params.diagnostics.push({
                        level: "warn",
                        message: `extension entry unreadable (I/O error): ${params.entryPath}`,
                        source: params.sourceLabel,
                    });
                    return null;
                },
                fallback: () => {
                    params.diagnostics.push({
                        level: "error",
                        message: `extension entry escapes package directory: ${params.entryPath}`,
                        source: params.sourceLabel,
                    });
                    return null;
                },
            });
        }
        const safeSource = opened.path;
        node_fs_1.default.closeSync(opened.fd);
        return safeSource;
    };
    if (!rejectHardlinks) {
        const builtCandidate = source.replace(/\.[^.]+$/u, ".js");
        if (builtCandidate !== source) {
            candidates.push(builtCandidate);
        }
    }
    for (const candidate of new Set(candidates)) {
        if (!node_fs_1.default.existsSync(candidate)) {
            continue;
        }
        return openCandidate(candidate);
    }
    return openCandidate(source);
}
function discoverInDirectory(params) {
    if (!node_fs_1.default.existsSync(params.dir)) {
        return;
    }
    const resolvedDir = (0, path_safety_js_1.safeRealpathSync)(params.dir) ?? node_path_1.default.resolve(params.dir);
    if (params.recurseDirectories) {
        if (params.visitedDirectories?.has(resolvedDir)) {
            return;
        }
        params.visitedDirectories?.add(resolvedDir);
    }
    let entries = [];
    try {
        entries = node_fs_1.default.readdirSync(params.dir, { withFileTypes: true });
    }
    catch (err) {
        params.diagnostics.push({
            level: "warn",
            message: `failed to read extensions dir: ${params.dir} (${String(err)})`,
            source: params.dir,
        });
        return;
    }
    for (const entry of entries) {
        const fullPath = node_path_1.default.join(params.dir, entry.name);
        if (entry.isFile()) {
            if (!isExtensionFile(fullPath)) {
                continue;
            }
            addCandidate({
                candidates: params.candidates,
                diagnostics: params.diagnostics,
                seen: params.seen,
                idHint: node_path_1.default.basename(entry.name, node_path_1.default.extname(entry.name)),
                source: fullPath,
                rootDir: node_path_1.default.dirname(fullPath),
                origin: params.origin,
                ownershipUid: params.ownershipUid,
                workspaceDir: params.workspaceDir,
            });
        }
        if (!entry.isDirectory()) {
            continue;
        }
        if (params.skipDirectories?.has(entry.name)) {
            continue;
        }
        if (shouldIgnoreScannedDirectory(entry.name)) {
            continue;
        }
        const rejectHardlinks = params.origin !== "bundled";
        const manifest = readPackageManifest(fullPath, rejectHardlinks);
        const extensionResolution = (0, manifest_js_1.resolvePackageExtensionEntries)(manifest ?? undefined);
        const extensions = extensionResolution.status === "ok" ? extensionResolution.entries : [];
        const manifestId = resolveIdHintManifestId(fullPath, rejectHardlinks);
        const setupEntryPath = (0, manifest_js_1.getPackageManifestMetadata)(manifest ?? undefined)?.setupEntry;
        const setupSource = typeof setupEntryPath === "string" && setupEntryPath.trim().length > 0
            ? resolvePackageEntrySource({
                packageDir: fullPath,
                entryPath: setupEntryPath,
                sourceLabel: fullPath,
                diagnostics: params.diagnostics,
                rejectHardlinks,
            })
            : null;
        if (extensions.length > 0) {
            for (const extPath of extensions) {
                const resolved = resolvePackageEntrySource({
                    packageDir: fullPath,
                    entryPath: extPath,
                    sourceLabel: fullPath,
                    diagnostics: params.diagnostics,
                    rejectHardlinks,
                });
                if (!resolved) {
                    continue;
                }
                addCandidate({
                    candidates: params.candidates,
                    diagnostics: params.diagnostics,
                    seen: params.seen,
                    idHint: deriveIdHint({
                        filePath: resolved,
                        manifestId,
                        packageName: manifest?.name,
                        hasMultipleExtensions: extensions.length > 1,
                    }),
                    source: resolved,
                    ...(setupSource ? { setupSource } : {}),
                    rootDir: fullPath,
                    origin: params.origin,
                    ownershipUid: params.ownershipUid,
                    workspaceDir: params.workspaceDir,
                    manifest,
                    packageDir: fullPath,
                });
            }
            continue;
        }
        const bundleDiscovery = discoverBundleInRoot({
            rootDir: fullPath,
            origin: params.origin,
            ownershipUid: params.ownershipUid,
            workspaceDir: params.workspaceDir,
            candidates: params.candidates,
            diagnostics: params.diagnostics,
            seen: params.seen,
        });
        if (bundleDiscovery === "added") {
            continue;
        }
        const indexFile = [...manifest_js_1.DEFAULT_PLUGIN_ENTRY_CANDIDATES]
            .map((candidate) => node_path_1.default.join(fullPath, candidate))
            .find((candidate) => node_fs_1.default.existsSync(candidate));
        if (indexFile && isExtensionFile(indexFile)) {
            addCandidate({
                candidates: params.candidates,
                diagnostics: params.diagnostics,
                seen: params.seen,
                idHint: entry.name,
                source: indexFile,
                ...(setupSource ? { setupSource } : {}),
                rootDir: fullPath,
                origin: params.origin,
                ownershipUid: params.ownershipUid,
                workspaceDir: params.workspaceDir,
                manifest,
                packageDir: fullPath,
            });
            continue;
        }
        if (params.recurseDirectories) {
            discoverInDirectory({
                ...params,
                dir: fullPath,
            });
        }
    }
}
function discoverFromPath(params) {
    const resolved = (0, utils_js_1.resolveUserPath)(params.rawPath, params.env);
    if (!node_fs_1.default.existsSync(resolved)) {
        params.diagnostics.push({
            level: "error",
            message: `plugin path not found: ${resolved}`,
            source: resolved,
        });
        return;
    }
    const stat = node_fs_1.default.statSync(resolved);
    if (stat.isFile()) {
        if (!isExtensionFile(resolved)) {
            params.diagnostics.push({
                level: "error",
                message: `plugin path is not a supported file: ${resolved}`,
                source: resolved,
            });
            return;
        }
        addCandidate({
            candidates: params.candidates,
            diagnostics: params.diagnostics,
            seen: params.seen,
            idHint: node_path_1.default.basename(resolved, node_path_1.default.extname(resolved)),
            source: resolved,
            rootDir: node_path_1.default.dirname(resolved),
            origin: params.origin,
            ownershipUid: params.ownershipUid,
            workspaceDir: params.workspaceDir,
        });
        return;
    }
    if (stat.isDirectory()) {
        const rejectHardlinks = params.origin !== "bundled";
        const manifest = readPackageManifest(resolved, rejectHardlinks);
        const extensionResolution = (0, manifest_js_1.resolvePackageExtensionEntries)(manifest ?? undefined);
        const extensions = extensionResolution.status === "ok" ? extensionResolution.entries : [];
        const manifestId = resolveIdHintManifestId(resolved, rejectHardlinks);
        const setupEntryPath = (0, manifest_js_1.getPackageManifestMetadata)(manifest ?? undefined)?.setupEntry;
        const setupSource = typeof setupEntryPath === "string" && setupEntryPath.trim().length > 0
            ? resolvePackageEntrySource({
                packageDir: resolved,
                entryPath: setupEntryPath,
                sourceLabel: resolved,
                diagnostics: params.diagnostics,
                rejectHardlinks,
            })
            : null;
        if (extensions.length > 0) {
            for (const extPath of extensions) {
                const source = resolvePackageEntrySource({
                    packageDir: resolved,
                    entryPath: extPath,
                    sourceLabel: resolved,
                    diagnostics: params.diagnostics,
                    rejectHardlinks,
                });
                if (!source) {
                    continue;
                }
                addCandidate({
                    candidates: params.candidates,
                    diagnostics: params.diagnostics,
                    seen: params.seen,
                    idHint: deriveIdHint({
                        filePath: source,
                        manifestId,
                        packageName: manifest?.name,
                        hasMultipleExtensions: extensions.length > 1,
                    }),
                    source,
                    ...(setupSource ? { setupSource } : {}),
                    rootDir: resolved,
                    origin: params.origin,
                    ownershipUid: params.ownershipUid,
                    workspaceDir: params.workspaceDir,
                    manifest,
                    packageDir: resolved,
                });
            }
            return;
        }
        const bundleDiscovery = discoverBundleInRoot({
            rootDir: resolved,
            origin: params.origin,
            ownershipUid: params.ownershipUid,
            workspaceDir: params.workspaceDir,
            candidates: params.candidates,
            diagnostics: params.diagnostics,
            seen: params.seen,
        });
        if (bundleDiscovery === "added") {
            return;
        }
        const indexFile = [...manifest_js_1.DEFAULT_PLUGIN_ENTRY_CANDIDATES]
            .map((candidate) => node_path_1.default.join(resolved, candidate))
            .find((candidate) => node_fs_1.default.existsSync(candidate));
        if (indexFile && isExtensionFile(indexFile)) {
            addCandidate({
                candidates: params.candidates,
                diagnostics: params.diagnostics,
                seen: params.seen,
                idHint: node_path_1.default.basename(resolved),
                source: indexFile,
                ...(setupSource ? { setupSource } : {}),
                rootDir: resolved,
                origin: params.origin,
                ownershipUid: params.ownershipUid,
                workspaceDir: params.workspaceDir,
                manifest,
                packageDir: resolved,
            });
            return;
        }
        discoverInDirectory({
            dir: resolved,
            origin: params.origin,
            ownershipUid: params.ownershipUid,
            workspaceDir: params.workspaceDir,
            candidates: params.candidates,
            diagnostics: params.diagnostics,
            seen: params.seen,
        });
        return;
    }
}
function discoverOpenClawPlugins(params) {
    const env = params.env ?? process.env;
    const cacheEnabled = params.cache !== false && shouldUseDiscoveryCache(env);
    const workspaceDir = (0, string_coerce_js_1.normalizeOptionalString)(params.workspaceDir);
    const workspaceRoot = workspaceDir ? (0, utils_js_1.resolveUserPath)(workspaceDir, env) : undefined;
    const roots = (0, roots_js_1.resolvePluginSourceRoots)({ workspaceDir: workspaceRoot, env });
    const scopedResult = getCachedDiscoveryResult({
        cacheEnabled,
        cacheKey: buildScopedDiscoveryCacheKey({
            workspaceDir: params.workspaceDir,
            extraPaths: params.extraPaths,
            ownershipUid: params.ownershipUid,
            env,
        }),
        env,
        load: () => {
            const result = createDiscoveryResult();
            const seen = new Set();
            const extra = params.extraPaths ?? [];
            for (const extraPath of extra) {
                if (typeof extraPath !== "string") {
                    continue;
                }
                const trimmed = extraPath.trim();
                if (!trimmed) {
                    continue;
                }
                discoverFromPath({
                    rawPath: trimmed,
                    origin: "config",
                    ownershipUid: params.ownershipUid,
                    workspaceDir,
                    env,
                    candidates: result.candidates,
                    diagnostics: result.diagnostics,
                    seen,
                });
            }
            const workspaceMatchesBundledRoot = resolvesToSameDirectory(workspaceRoot, roots.stock);
            if (roots.workspace && workspaceRoot && !workspaceMatchesBundledRoot) {
                // Keep workspace auto-discovery constrained to the OpenClaw extensions root.
                // Recursively scanning the full workspace treats arbitrary project folders as
                // plugin candidates and causes noisy "plugin manifest not found" validation failures.
                discoverInDirectory({
                    dir: roots.workspace,
                    origin: "workspace",
                    ownershipUid: params.ownershipUid,
                    workspaceDir: workspaceRoot,
                    candidates: result.candidates,
                    diagnostics: result.diagnostics,
                    seen,
                });
            }
            return result;
        },
    });
    const sharedResult = getCachedDiscoveryResult({
        cacheEnabled,
        cacheKey: buildSharedDiscoveryCacheKey({
            ownershipUid: params.ownershipUid,
            env,
        }),
        env,
        load: () => {
            const result = createDiscoveryResult();
            const seen = new Set();
            if (roots.stock) {
                discoverInDirectory({
                    dir: roots.stock,
                    origin: "bundled",
                    ownershipUid: params.ownershipUid,
                    candidates: result.candidates,
                    diagnostics: result.diagnostics,
                    seen,
                });
            }
            // Keep auto-discovered global extensions behind bundled plugins.
            // Users can still intentionally override via plugins.load.paths (origin=config).
            discoverInDirectory({
                dir: roots.global,
                origin: "global",
                ownershipUid: params.ownershipUid,
                candidates: result.candidates,
                diagnostics: result.diagnostics,
                seen,
            });
            return result;
        },
    });
    const result = createDiscoveryResult();
    const seenSources = new Set();
    mergeDiscoveryResult(result, scopedResult, seenSources);
    mergeDiscoveryResult(result, sharedResult, seenSources);
    return result;
}
