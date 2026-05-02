"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginSourceRoots = resolvePluginSourceRoots;
exports.resolvePluginCacheInputs = resolvePluginCacheInputs;
const node_path_1 = __importDefault(require("node:path"));
const utils_js_1 = require("../utils.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
function resolvePluginSourceRoots(params) {
    const env = params.env ?? process.env;
    const workspaceRoot = params.workspaceDir ? (0, utils_js_1.resolveUserPath)(params.workspaceDir, env) : undefined;
    const stock = (0, bundled_dir_js_1.resolveBundledPluginsDir)(env);
    const global = node_path_1.default.join((0, utils_js_1.resolveConfigDir)(env), "extensions");
    const workspace = workspaceRoot ? node_path_1.default.join(workspaceRoot, ".openclaw", "extensions") : undefined;
    return { stock, global, workspace };
}
// Shared env-aware cache inputs for discovery, manifest, and loader caches.
function resolvePluginCacheInputs(params) {
    const env = params.env ?? process.env;
    const roots = resolvePluginSourceRoots({
        workspaceDir: params.workspaceDir,
        env,
    });
    // Preserve caller order because load-path precedence follows input order.
    const loadPaths = (params.loadPaths ?? [])
        .filter((entry) => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => (0, utils_js_1.resolveUserPath)(entry, env));
    return { roots, loadPaths };
}
