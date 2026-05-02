"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setRuntimeConfigSnapshot = setRuntimeConfigSnapshot;
exports.resetConfigRuntimeState = resetConfigRuntimeState;
exports.clearRuntimeConfigSnapshot = clearRuntimeConfigSnapshot;
exports.getRuntimeConfigSnapshot = getRuntimeConfigSnapshot;
exports.getRuntimeConfigSourceSnapshot = getRuntimeConfigSourceSnapshot;
exports.setRuntimeConfigSnapshotRefreshHandler = setRuntimeConfigSnapshotRefreshHandler;
exports.getRuntimeConfigSnapshotRefreshHandler = getRuntimeConfigSnapshotRefreshHandler;
exports.registerRuntimeConfigWriteListener = registerRuntimeConfigWriteListener;
exports.notifyRuntimeConfigWriteListeners = notifyRuntimeConfigWriteListeners;
exports.loadPinnedRuntimeConfig = loadPinnedRuntimeConfig;
exports.finalizeRuntimeSnapshotWrite = finalizeRuntimeSnapshotWrite;
let runtimeConfigSnapshot = null;
let runtimeConfigSourceSnapshot = null;
let runtimeConfigSnapshotRefreshHandler = null;
const runtimeConfigWriteListeners = new Set();
function setRuntimeConfigSnapshot(config, sourceConfig) {
    runtimeConfigSnapshot = config;
    runtimeConfigSourceSnapshot = sourceConfig ?? null;
}
function resetConfigRuntimeState() {
    runtimeConfigSnapshot = null;
    runtimeConfigSourceSnapshot = null;
}
function clearRuntimeConfigSnapshot() {
    resetConfigRuntimeState();
}
function getRuntimeConfigSnapshot() {
    return runtimeConfigSnapshot;
}
function getRuntimeConfigSourceSnapshot() {
    return runtimeConfigSourceSnapshot;
}
function setRuntimeConfigSnapshotRefreshHandler(refreshHandler) {
    runtimeConfigSnapshotRefreshHandler = refreshHandler;
}
function getRuntimeConfigSnapshotRefreshHandler() {
    return runtimeConfigSnapshotRefreshHandler;
}
function registerRuntimeConfigWriteListener(listener) {
    runtimeConfigWriteListeners.add(listener);
    return () => {
        runtimeConfigWriteListeners.delete(listener);
    };
}
function notifyRuntimeConfigWriteListeners(event) {
    for (const listener of runtimeConfigWriteListeners) {
        try {
            listener(event);
        }
        catch {
            // Best-effort observer path only; successful writes must still complete.
        }
    }
}
function loadPinnedRuntimeConfig(loadFresh) {
    if (runtimeConfigSnapshot) {
        return runtimeConfigSnapshot;
    }
    const config = loadFresh();
    setRuntimeConfigSnapshot(config);
    return getRuntimeConfigSnapshot() ?? config;
}
async function finalizeRuntimeSnapshotWrite(params) {
    const refreshHandler = getRuntimeConfigSnapshotRefreshHandler();
    if (refreshHandler) {
        try {
            const refreshed = await refreshHandler.refresh({ sourceConfig: params.nextSourceConfig });
            if (refreshed) {
                params.notifyCommittedWrite();
                return;
            }
        }
        catch (error) {
            try {
                refreshHandler.clearOnRefreshFailure?.();
            }
            catch {
                // Keep the original refresh failure as the surfaced error.
            }
            throw params.createRefreshError(params.formatRefreshError(error), error);
        }
    }
    if (params.hadBothSnapshots) {
        const fresh = params.loadFreshConfig();
        setRuntimeConfigSnapshot(fresh, params.nextSourceConfig);
        params.notifyCommittedWrite();
        return;
    }
    if (params.hadRuntimeSnapshot) {
        const fresh = params.loadFreshConfig();
        setRuntimeConfigSnapshot(fresh);
        params.notifyCommittedWrite();
        return;
    }
    setRuntimeConfigSnapshot(params.loadFreshConfig());
    params.notifyCommittedWrite();
}
