"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearActiveRuntimeWebToolsMetadata = clearActiveRuntimeWebToolsMetadata;
exports.setActiveRuntimeWebToolsMetadata = setActiveRuntimeWebToolsMetadata;
exports.getActiveRuntimeWebToolsMetadata = getActiveRuntimeWebToolsMetadata;
let activeRuntimeWebToolsMetadata = null;
function clearActiveRuntimeWebToolsMetadata() {
    activeRuntimeWebToolsMetadata = null;
}
function setActiveRuntimeWebToolsMetadata(metadata) {
    activeRuntimeWebToolsMetadata = structuredClone(metadata);
}
function getActiveRuntimeWebToolsMetadata() {
    if (!activeRuntimeWebToolsMetadata) {
        return null;
    }
    return structuredClone(activeRuntimeWebToolsMetadata);
}
