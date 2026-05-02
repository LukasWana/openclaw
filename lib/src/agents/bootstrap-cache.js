"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrLoadBootstrapFiles = getOrLoadBootstrapFiles;
exports.clearBootstrapSnapshot = clearBootstrapSnapshot;
exports.clearBootstrapSnapshotOnSessionRollover = clearBootstrapSnapshotOnSessionRollover;
exports.clearAllBootstrapSnapshots = clearAllBootstrapSnapshots;
const workspace_js_1 = require("./workspace.js");
const cache = new Map();
async function getOrLoadBootstrapFiles(params) {
    const existing = cache.get(params.sessionKey);
    if (existing) {
        return existing;
    }
    const files = await (0, workspace_js_1.loadWorkspaceBootstrapFiles)(params.workspaceDir);
    cache.set(params.sessionKey, files);
    return files;
}
function clearBootstrapSnapshot(sessionKey) {
    cache.delete(sessionKey);
}
function clearBootstrapSnapshotOnSessionRollover(params) {
    if (!params.sessionKey || !params.previousSessionId) {
        return;
    }
    clearBootstrapSnapshot(params.sessionKey);
}
function clearAllBootstrapSnapshots() {
    cache.clear();
}
