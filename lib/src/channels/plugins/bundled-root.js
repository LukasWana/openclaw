"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledChannelRootScope = resolveBundledChannelRootScope;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
const bundled_dir_js_1 = require("../../plugins/bundled-dir.js");
const OPENCLAW_PACKAGE_ROOT = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
    argv1: process.argv[1],
    cwd: process.cwd(),
    moduleUrl: import.meta.url.startsWith("file:") ? import.meta.url : undefined,
}) ??
    (import.meta.url.startsWith("file:")
        ? node_path_1.default.resolve((0, node_url_1.fileURLToPath)(new URL("../../..", import.meta.url)))
        : process.cwd());
function derivePackageRootFromExtensionsDir(extensionsDir) {
    const parentDir = node_path_1.default.dirname(extensionsDir);
    const parentBase = node_path_1.default.basename(parentDir);
    if (parentBase === "dist" || parentBase === "dist-runtime") {
        return node_path_1.default.dirname(parentDir);
    }
    return parentDir;
}
function resolveBundledChannelRootScope(env = process.env) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)(env);
    if (!bundledPluginsDir) {
        return {
            packageRoot: OPENCLAW_PACKAGE_ROOT,
            cacheKey: OPENCLAW_PACKAGE_ROOT,
        };
    }
    const resolvedPluginsDir = node_path_1.default.resolve(bundledPluginsDir);
    return {
        packageRoot: node_path_1.default.basename(resolvedPluginsDir) === "extensions"
            ? derivePackageRootFromExtensionsDir(resolvedPluginsDir)
            : resolvedPluginsDir,
        cacheKey: resolvedPluginsDir,
        pluginsDir: resolvedPluginsDir,
    };
}
