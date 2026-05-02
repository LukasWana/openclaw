"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.githubCopilotLoginCommand = void 0;
const facade_loader_js_1 = require("./facade-loader.js");
function loadFacadeModule() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "github-copilot",
        artifactBasename: "api.js",
    });
}
exports.githubCopilotLoginCommand = ((...args) => loadFacadeModule()["githubCopilotLoginCommand"](...args));
