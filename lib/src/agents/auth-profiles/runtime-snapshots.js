"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRuntimeAuthProfileStoreSnapshot = getRuntimeAuthProfileStoreSnapshot;
exports.hasRuntimeAuthProfileStoreSnapshot = hasRuntimeAuthProfileStoreSnapshot;
exports.hasAnyRuntimeAuthProfileStoreSource = hasAnyRuntimeAuthProfileStoreSource;
exports.replaceRuntimeAuthProfileStoreSnapshots = replaceRuntimeAuthProfileStoreSnapshots;
exports.clearRuntimeAuthProfileStoreSnapshots = clearRuntimeAuthProfileStoreSnapshots;
exports.setRuntimeAuthProfileStoreSnapshot = setRuntimeAuthProfileStoreSnapshot;
const path_resolve_js_1 = require("./path-resolve.js");
const runtimeAuthStoreSnapshots = new Map();
function resolveRuntimeStoreKey(agentDir) {
    return (0, path_resolve_js_1.resolveAuthStorePath)(agentDir);
}
function cloneAuthProfileStore(store) {
    return structuredClone(store);
}
function getRuntimeAuthProfileStoreSnapshot(agentDir) {
    const store = runtimeAuthStoreSnapshots.get(resolveRuntimeStoreKey(agentDir));
    return store ? cloneAuthProfileStore(store) : undefined;
}
function hasRuntimeAuthProfileStoreSnapshot(agentDir) {
    return runtimeAuthStoreSnapshots.has(resolveRuntimeStoreKey(agentDir));
}
function hasAnyRuntimeAuthProfileStoreSource(agentDir) {
    const requestedStore = getRuntimeAuthProfileStoreSnapshot(agentDir);
    if (requestedStore && Object.keys(requestedStore.profiles).length > 0) {
        return true;
    }
    if (!agentDir) {
        return false;
    }
    const mainStore = getRuntimeAuthProfileStoreSnapshot();
    return Boolean(mainStore && Object.keys(mainStore.profiles).length > 0);
}
function replaceRuntimeAuthProfileStoreSnapshots(entries) {
    runtimeAuthStoreSnapshots.clear();
    for (const entry of entries) {
        runtimeAuthStoreSnapshots.set(resolveRuntimeStoreKey(entry.agentDir), cloneAuthProfileStore(entry.store));
    }
}
function clearRuntimeAuthProfileStoreSnapshots() {
    runtimeAuthStoreSnapshots.clear();
}
function setRuntimeAuthProfileStoreSnapshot(store, agentDir) {
    runtimeAuthStoreSnapshots.set(resolveRuntimeStoreKey(agentDir), cloneAuthProfileStore(store));
}
