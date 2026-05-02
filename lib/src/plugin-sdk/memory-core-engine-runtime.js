"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.repairDreamingArtifacts = exports.repairShortTermPromotionArtifacts = exports.MemoryIndexManager = exports.listBuiltinAutoSelectMemoryEmbeddingProviderDoctorMetadata = exports.getMemorySearchManager = exports.getBuiltinMemoryEmbeddingProviderDoctorMetadata = exports.auditDreamingArtifacts = exports.auditShortTermPromotionArtifacts = void 0;
const facade_runtime_js_1 = require("./facade-runtime.js");
function loadFacadeModule() {
    return (0, facade_runtime_js_1.loadActivatedBundledPluginPublicSurfaceModuleSync)({
        dirName: "memory-core",
        artifactBasename: "runtime-api.js",
    });
}
exports.auditShortTermPromotionArtifacts = ((...args) => loadFacadeModule()["auditShortTermPromotionArtifacts"](...args));
exports.auditDreamingArtifacts = ((...args) => loadFacadeModule()["auditDreamingArtifacts"](...args));
exports.getBuiltinMemoryEmbeddingProviderDoctorMetadata = ((...args) => loadFacadeModule()["getBuiltinMemoryEmbeddingProviderDoctorMetadata"](...args));
exports.getMemorySearchManager = ((...args) => loadFacadeModule()["getMemorySearchManager"](...args));
exports.listBuiltinAutoSelectMemoryEmbeddingProviderDoctorMetadata = ((...args) => loadFacadeModule()["listBuiltinAutoSelectMemoryEmbeddingProviderDoctorMetadata"](...args));
exports.MemoryIndexManager = (0, facade_runtime_js_1.createLazyFacadeObjectValue)(() => loadFacadeModule()["MemoryIndexManager"]);
exports.repairShortTermPromotionArtifacts = ((...args) => loadFacadeModule()["repairShortTermPromotionArtifacts"](...args));
exports.repairDreamingArtifacts = ((...args) => loadFacadeModule()["repairDreamingArtifacts"](...args));
