"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeBackfillDiaryEntries = exports.writeBackfillDiaryEntries = exports.dedupeDreamDiaryEntries = exports.previewGroundedRemMarkdown = exports.repairDreamingArtifacts = exports.removeGroundedShortTermCandidates = exports.registerBuiltInMemoryEmbeddingProviders = exports.createEmbeddingProvider = void 0;
const facade_loader_js_1 = require("./facade-loader.js");
function loadApiFacadeModule() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "memory-core",
        artifactBasename: "api.js",
    });
}
function loadRuntimeFacadeModule() {
    return (0, facade_loader_js_1.loadBundledPluginPublicSurfaceModuleSync)({
        dirName: "memory-core",
        artifactBasename: "runtime-api.js",
    });
}
exports.createEmbeddingProvider = ((...args) => loadRuntimeFacadeModule().createEmbeddingProvider(...args));
exports.registerBuiltInMemoryEmbeddingProviders = ((...args) => loadRuntimeFacadeModule().registerBuiltInMemoryEmbeddingProviders(...args));
exports.removeGroundedShortTermCandidates = ((...args) => loadRuntimeFacadeModule().removeGroundedShortTermCandidates(...args));
exports.repairDreamingArtifacts = ((...args) => loadRuntimeFacadeModule().repairDreamingArtifacts(...args));
exports.previewGroundedRemMarkdown = ((...args) => loadApiFacadeModule().previewGroundedRemMarkdown(...args));
exports.dedupeDreamDiaryEntries = ((...args) => loadApiFacadeModule().dedupeDreamDiaryEntries(...args));
exports.writeBackfillDiaryEntries = ((...args) => loadApiFacadeModule().writeBackfillDiaryEntries(...args));
exports.removeBackfillDiaryEntries = ((...args) => loadApiFacadeModule().removeBackfillDiaryEntries(...args));
