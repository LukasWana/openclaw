"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wrapOllamaCompatNumCtx = exports.resolveOllamaBaseUrlForRun = exports.parseNdjsonStream = exports.shouldInjectOllamaCompatNumCtx = exports.resolveOllamaCompatNumCtxEnabled = exports.isOllamaCompatProvider = exports.createOllamaEmbeddingProvider = exports.createOllamaStreamFn = exports.createConfiguredOllamaStreamFn = exports.createConfiguredOllamaCompatStreamWrapper = exports.createConfiguredOllamaCompatNumCtxWrapper = exports.convertToOllamaMessages = exports.buildOllamaChatRequest = exports.buildAssistantMessage = exports.DEFAULT_OLLAMA_EMBEDDING_MODEL = void 0;
const facade_loader_js_1 = require("./facade-loader.js");
function loadFacadeModule() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "ollama",
        artifactBasename: "runtime-api.js",
    });
}
exports.DEFAULT_OLLAMA_EMBEDDING_MODEL = "nomic-embed-text";
exports.buildAssistantMessage = ((...args) => loadFacadeModule().buildAssistantMessage(...args));
exports.buildOllamaChatRequest = ((...args) => loadFacadeModule().buildOllamaChatRequest(...args));
exports.convertToOllamaMessages = ((...args) => loadFacadeModule().convertToOllamaMessages(...args));
exports.createConfiguredOllamaCompatNumCtxWrapper = ((...args) => loadFacadeModule().createConfiguredOllamaCompatNumCtxWrapper(...args));
exports.createConfiguredOllamaCompatStreamWrapper = ((...args) => loadFacadeModule().createConfiguredOllamaCompatStreamWrapper(...args));
exports.createConfiguredOllamaStreamFn = ((...args) => loadFacadeModule().createConfiguredOllamaStreamFn(...args));
exports.createOllamaStreamFn = ((...args) => loadFacadeModule().createOllamaStreamFn(...args));
exports.createOllamaEmbeddingProvider = ((...args) => loadFacadeModule().createOllamaEmbeddingProvider(...args));
exports.isOllamaCompatProvider = ((...args) => loadFacadeModule().isOllamaCompatProvider(...args));
exports.resolveOllamaCompatNumCtxEnabled = ((...args) => loadFacadeModule().resolveOllamaCompatNumCtxEnabled(...args));
exports.shouldInjectOllamaCompatNumCtx = ((...args) => loadFacadeModule().shouldInjectOllamaCompatNumCtx(...args));
exports.parseNdjsonStream = ((...args) => loadFacadeModule().parseNdjsonStream(...args));
exports.resolveOllamaBaseUrlForRun = ((...args) => loadFacadeModule().resolveOllamaBaseUrlForRun(...args));
exports.wrapOllamaCompatNumCtx = ((...args) => loadFacadeModule().wrapOllamaCompatNumCtx(...args));
