"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PUBLIC_SURFACE_SOURCE_EXTENSIONS = void 0;
exports.normalizeBundledPluginArtifactSubpath = normalizeBundledPluginArtifactSubpath;
exports.resolveBundledPluginSourcePublicSurfacePath = resolveBundledPluginSourcePublicSurfacePath;
exports.resolveBundledPluginPublicSurfacePath = resolveBundledPluginPublicSurfacePath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const bundled_dir_js_1 = require("./bundled-dir.js");
exports.PUBLIC_SURFACE_SOURCE_EXTENSIONS = [
    ".ts",
    ".mts",
    ".js",
    ".mjs",
    ".cts",
    ".cjs",
];
function normalizeBundledPluginArtifactSubpath(artifactBasename) {
    if (node_path_1.default.posix.isAbsolute(artifactBasename) ||
        node_path_1.default.win32.isAbsolute(artifactBasename) ||
        artifactBasename.includes("\\")) {
        throw new Error(`Bundled plugin artifact path must stay plugin-local: ${artifactBasename}`);
    }
    const normalized = artifactBasename.replace(/^\.\//u, "");
    if (!normalized) {
        throw new Error("Bundled plugin artifact path must not be empty");
    }
    const segments = normalized.split("/");
    if (segments.some((segment) => segment.length === 0 || segment === "." || segment === ".." || segment.includes(":"))) {
        throw new Error(`Bundled plugin artifact path must stay plugin-local: ${artifactBasename}`);
    }
    return normalized;
}
function resolveBundledPluginSourcePublicSurfacePath(params) {
    const artifactBasename = normalizeBundledPluginArtifactSubpath(params.artifactBasename);
    const sourceBaseName = artifactBasename.replace(/\.js$/u, "");
    for (const ext of exports.PUBLIC_SURFACE_SOURCE_EXTENSIONS) {
        const sourceCandidate = node_path_1.default.resolve(params.sourceRoot, params.dirName, `${sourceBaseName}${ext}`);
        if (node_fs_1.default.existsSync(sourceCandidate)) {
            return sourceCandidate;
        }
    }
    return null;
}
function resolvePackageSourceFallbackForBundledDir(params) {
    const normalizedBundledDir = node_path_1.default.resolve(params.bundledPluginsDir);
    const normalizedRootDir = node_path_1.default.resolve(params.rootDir);
    const packageBundledDirs = [
        node_path_1.default.join(normalizedRootDir, "dist", "extensions"),
        node_path_1.default.join(normalizedRootDir, "dist-runtime", "extensions"),
    ];
    if (!packageBundledDirs.includes(normalizedBundledDir)) {
        return null;
    }
    return resolveBundledPluginSourcePublicSurfacePath({
        sourceRoot: node_path_1.default.join(normalizedRootDir, "extensions"),
        dirName: params.dirName,
        artifactBasename: params.artifactBasename,
    });
}
function resolveBundledPluginPublicSurfacePath(params) {
    const artifactBasename = normalizeBundledPluginArtifactSubpath(params.artifactBasename);
    const explicitBundledPluginsDir = params.bundledPluginsDir ?? (0, bundled_dir_js_1.resolveBundledPluginsDir)(params.env ?? process.env);
    if (explicitBundledPluginsDir) {
        const explicitPluginDir = node_path_1.default.resolve(explicitBundledPluginsDir, params.dirName);
        const explicitBuiltCandidate = node_path_1.default.join(explicitPluginDir, artifactBasename);
        if (node_fs_1.default.existsSync(explicitBuiltCandidate)) {
            return explicitBuiltCandidate;
        }
        return (resolveBundledPluginSourcePublicSurfacePath({
            sourceRoot: explicitBundledPluginsDir,
            dirName: params.dirName,
            artifactBasename,
        }) ??
            resolvePackageSourceFallbackForBundledDir({
                rootDir: params.rootDir,
                bundledPluginsDir: explicitBundledPluginsDir,
                dirName: params.dirName,
                artifactBasename,
            }));
    }
    for (const candidate of [
        node_path_1.default.resolve(params.rootDir, "dist", "extensions", params.dirName, artifactBasename),
        node_path_1.default.resolve(params.rootDir, "dist-runtime", "extensions", params.dirName, artifactBasename),
    ]) {
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return resolveBundledPluginSourcePublicSurfacePath({
        sourceRoot: node_path_1.default.resolve(params.rootDir, "extensions"),
        dirName: params.dirName,
        artifactBasename,
    });
}
