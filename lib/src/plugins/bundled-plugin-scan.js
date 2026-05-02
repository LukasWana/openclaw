"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.trimBundledPluginString = void 0;
exports.normalizeBundledPluginStringList = normalizeBundledPluginStringList;
exports.rewriteBundledPluginEntryToBuiltPath = rewriteBundledPluginEntryToBuiltPath;
exports.deriveBundledPluginIdHint = deriveBundledPluginIdHint;
exports.collectBundledPluginPublicSurfaceArtifacts = collectBundledPluginPublicSurfaceArtifacts;
exports.collectBundledPluginRuntimeSidecarArtifacts = collectBundledPluginRuntimeSidecarArtifacts;
exports.resolveBundledPluginScanDir = resolveBundledPluginScanDir;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
Object.defineProperty(exports, "trimBundledPluginString", { enumerable: true, get: function () { return string_coerce_js_1.normalizeOptionalString; } });
const string_normalization_js_1 = require("../shared/string-normalization.js");
const public_surface_runtime_js_1 = require("./public-surface-runtime.js");
const RUNTIME_SIDECAR_ARTIFACTS = new Set([
    "helper-api.js",
    "light-runtime-api.js",
    "runtime-api.js",
    "thread-bindings-runtime.js",
]);
function normalizeBundledPluginStringList(value) {
    return (0, string_normalization_js_1.normalizeTrimmedStringList)(value);
}
function rewriteBundledPluginEntryToBuiltPath(entry) {
    if (!entry) {
        return undefined;
    }
    const normalized = entry.replace(/^\.\//u, "");
    return normalized.replace(/\.[^.]+$/u, ".js");
}
function isTopLevelPublicSurfaceSource(name) {
    if (!public_surface_runtime_js_1.PUBLIC_SURFACE_SOURCE_EXTENSIONS.includes(node_path_1.default.extname(name))) {
        return false;
    }
    if (name.startsWith(".") || name.startsWith("test-") || name.includes(".test-")) {
        return false;
    }
    if (name.endsWith(".d.ts")) {
        return false;
    }
    if (/^config-api(\.[cm]?[jt]s)$/u.test(name)) {
        return false;
    }
    return !/(\.test|\.spec)(\.[cm]?[jt]s)$/u.test(name);
}
function deriveBundledPluginIdHint(params) {
    const base = node_path_1.default.basename(params.entryPath, node_path_1.default.extname(params.entryPath));
    if (!params.hasMultipleExtensions) {
        return params.manifestId;
    }
    const packageName = (0, string_coerce_js_1.normalizeOptionalString)(params.packageName);
    if (!packageName) {
        return `${params.manifestId}/${base}`;
    }
    const unscoped = packageName.includes("/")
        ? (packageName.split("/").pop() ?? packageName)
        : packageName;
    return `${unscoped}/${base}`;
}
function collectBundledPluginPublicSurfaceArtifacts(params) {
    const excluded = new Set((0, string_normalization_js_1.normalizeTrimmedStringList)([params.sourceEntry, params.setupEntry]).map((entry) => node_path_1.default.basename(entry)));
    const artifacts = node_fs_1.default
        .readdirSync(params.pluginDir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
        .filter(isTopLevelPublicSurfaceSource)
        .filter((entry) => !excluded.has(entry))
        .map((entry) => rewriteBundledPluginEntryToBuiltPath(entry))
        .filter((entry) => typeof entry === "string" && entry.length > 0)
        .toSorted((left, right) => left.localeCompare(right));
    return artifacts.length > 0 ? artifacts : undefined;
}
function collectBundledPluginRuntimeSidecarArtifacts(publicSurfaceArtifacts) {
    if (!publicSurfaceArtifacts) {
        return undefined;
    }
    const artifacts = publicSurfaceArtifacts.filter((artifact) => RUNTIME_SIDECAR_ARTIFACTS.has(artifact));
    return artifacts.length > 0 ? artifacts : undefined;
}
function resolveBundledPluginScanDir(params) {
    const sourceDir = node_path_1.default.join(params.packageRoot, "extensions");
    const runtimeDir = node_path_1.default.join(params.packageRoot, "dist-runtime", "extensions");
    const builtDir = node_path_1.default.join(params.packageRoot, "dist", "extensions");
    if (params.runningFromBuiltArtifact) {
        if (node_fs_1.default.existsSync(builtDir)) {
            return builtDir;
        }
        if (node_fs_1.default.existsSync(runtimeDir)) {
            return runtimeDir;
        }
    }
    if (node_fs_1.default.existsSync(sourceDir)) {
        return sourceDir;
    }
    if (node_fs_1.default.existsSync(runtimeDir) && node_fs_1.default.existsSync(builtDir)) {
        return runtimeDir;
    }
    if (node_fs_1.default.existsSync(builtDir)) {
        return builtDir;
    }
    return undefined;
}
