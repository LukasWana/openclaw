"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBrowserControlAuth = resolveBrowserControlAuth;
exports.shouldAutoGenerateBrowserAuth = shouldAutoGenerateBrowserAuth;
exports.ensureBrowserControlAuth = ensureBrowserControlAuth;
const facade_loader_js_1 = require("./facade-loader.js");
let cachedBrowserControlAuthSurface;
function loadBrowserControlAuthSurface() {
    cachedBrowserControlAuthSurface ?? (cachedBrowserControlAuthSurface = (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "browser",
        artifactBasename: "browser-control-auth.js",
    }));
    return cachedBrowserControlAuthSurface;
}
function resolveBrowserControlAuth(cfg, env = process.env) {
    return loadBrowserControlAuthSurface().resolveBrowserControlAuth(cfg, env);
}
function shouldAutoGenerateBrowserAuth(env) {
    return loadBrowserControlAuthSurface().shouldAutoGenerateBrowserAuth(env);
}
async function ensureBrowserControlAuth(params) {
    return await loadBrowserControlAuthSurface().ensureBrowserControlAuth(params);
}
