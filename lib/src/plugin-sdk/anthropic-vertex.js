"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAnthropicVertexProjectId = exports.resolveAnthropicVertexClientRegion = void 0;
const facade_loader_js_1 = require("./facade-loader.js");
function loadFacadeModule() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "anthropic-vertex",
        artifactBasename: "api.js",
    });
}
exports.resolveAnthropicVertexClientRegion = ((...args) => loadFacadeModule().resolveAnthropicVertexClientRegion(...args));
exports.resolveAnthropicVertexProjectId = ((...args) => loadFacadeModule().resolveAnthropicVertexProjectId(...args));
