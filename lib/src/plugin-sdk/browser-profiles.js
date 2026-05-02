"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_UPLOAD_DIR = exports.DEFAULT_AI_SNAPSHOT_MAX_CHARS = exports.DEFAULT_BROWSER_DEFAULT_PROFILE_NAME = exports.DEFAULT_OPENCLAW_BROWSER_PROFILE_NAME = exports.DEFAULT_OPENCLAW_BROWSER_COLOR = exports.DEFAULT_BROWSER_EVALUATE_ENABLED = exports.DEFAULT_OPENCLAW_BROWSER_ENABLED = void 0;
exports.resolveBrowserConfig = resolveBrowserConfig;
exports.resolveProfile = resolveProfile;
const node_path_1 = __importDefault(require("node:path"));
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const facade_loader_js_1 = require("./facade-loader.js");
exports.DEFAULT_OPENCLAW_BROWSER_ENABLED = true;
exports.DEFAULT_BROWSER_EVALUATE_ENABLED = true;
exports.DEFAULT_OPENCLAW_BROWSER_COLOR = "#FF4500";
exports.DEFAULT_OPENCLAW_BROWSER_PROFILE_NAME = "openclaw";
exports.DEFAULT_BROWSER_DEFAULT_PROFILE_NAME = "openclaw";
exports.DEFAULT_AI_SNAPSHOT_MAX_CHARS = 80000;
exports.DEFAULT_UPLOAD_DIR = node_path_1.default.join((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)(), "uploads");
let cachedBrowserProfilesSurface;
function loadBrowserProfilesSurface() {
    cachedBrowserProfilesSurface ?? (cachedBrowserProfilesSurface = (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "browser",
        artifactBasename: "browser-profiles.js",
    }));
    return cachedBrowserProfilesSurface;
}
function resolveBrowserConfig(cfg, rootConfig) {
    return loadBrowserProfilesSurface().resolveBrowserConfig(cfg, rootConfig);
}
function resolveProfile(resolved, profileName) {
    return loadBrowserProfilesSurface().resolveProfile(resolved, profileName);
}
