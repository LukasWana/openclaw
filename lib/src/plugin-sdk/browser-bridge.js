"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startBrowserBridgeServer = startBrowserBridgeServer;
exports.stopBrowserBridgeServer = stopBrowserBridgeServer;
const facade_runtime_js_1 = require("./facade-runtime.js");
function loadFacadeModule() {
    return (0, facade_runtime_js_1.loadActivatedBundledPluginPublicSurfaceModuleSync)({
        dirName: "browser",
        artifactBasename: "runtime-api.js",
    });
}
async function startBrowserBridgeServer(params) {
    return await loadFacadeModule().startBrowserBridgeServer(params);
}
async function stopBrowserBridgeServer(server) {
    await loadFacadeModule().stopBrowserBridgeServer(server);
}
