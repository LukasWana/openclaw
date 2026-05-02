"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isJavaScriptModulePath = isJavaScriptModulePath;
exports.resolveCompiledBundledModulePath = resolveCompiledBundledModulePath;
exports.resolvePluginModuleCandidates = resolvePluginModuleCandidates;
exports.resolveExistingPluginModulePath = resolveExistingPluginModulePath;
exports.loadChannelPluginModule = loadChannelPluginModule;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../../infra/boundary-file-read.js");
const jiti_loader_cache_js_1 = require("../../plugins/jiti-loader-cache.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const nodeRequire = (0, node_module_1.createRequire)(import.meta.url);
function createModuleLoader() {
    const jitiLoaders = new Map();
    return (modulePath) => {
        return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
            cache: jitiLoaders,
            modulePath,
            importerUrl: import.meta.url,
            argvEntry: process.argv[1],
            preferBuiltDist: true,
            jitiFilename: import.meta.url,
        });
    };
}
let loadModule = createModuleLoader();
function isJavaScriptModulePath(modulePath) {
    return [".js", ".mjs", ".cjs"].includes((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(modulePath)));
}
function resolveCompiledBundledModulePath(modulePath) {
    const compiledDistModulePath = modulePath.replace(`${node_path_1.default.sep}dist-runtime${node_path_1.default.sep}`, `${node_path_1.default.sep}dist${node_path_1.default.sep}`);
    return compiledDistModulePath !== modulePath && node_fs_1.default.existsSync(compiledDistModulePath)
        ? compiledDistModulePath
        : modulePath;
}
function resolvePluginModuleCandidates(rootDir, specifier) {
    const normalizedSpecifier = specifier.replace(/\\/g, "/");
    const resolvedPath = node_path_1.default.resolve(rootDir, normalizedSpecifier);
    const ext = node_path_1.default.extname(resolvedPath);
    if (ext) {
        return [resolvedPath];
    }
    return [
        resolvedPath,
        `${resolvedPath}.ts`,
        `${resolvedPath}.mts`,
        `${resolvedPath}.js`,
        `${resolvedPath}.mjs`,
        `${resolvedPath}.cts`,
        `${resolvedPath}.cjs`,
    ];
}
function resolveExistingPluginModulePath(rootDir, specifier) {
    for (const candidate of resolvePluginModuleCandidates(rootDir, specifier)) {
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return node_path_1.default.resolve(rootDir, specifier);
}
function loadChannelPluginModule(params) {
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: params.modulePath,
        rootPath: params.boundaryRootDir ?? params.rootDir,
        boundaryLabel: params.boundaryLabel ?? "plugin root",
        rejectHardlinks: false,
        skipLexicalRootCheck: true,
    });
    if (!opened.ok) {
        throw new Error(`${params.boundaryLabel ?? "plugin"} module path escapes plugin root or fails alias checks`);
    }
    const safePath = opened.path;
    node_fs_1.default.closeSync(opened.fd);
    if (process.platform === "win32" && params.shouldTryNativeRequire?.(safePath)) {
        try {
            return nodeRequire(safePath);
        }
        catch {
            // Fall back to the Jiti loader path when require() cannot handle the entry.
        }
    }
    return loadModule(safePath)(safePath);
}
