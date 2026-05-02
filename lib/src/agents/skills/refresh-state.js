"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setSkillsChangeListenerErrorHandler = setSkillsChangeListenerErrorHandler;
exports.registerSkillsChangeListener = registerSkillsChangeListener;
exports.bumpSkillsSnapshotVersion = bumpSkillsSnapshotVersion;
exports.getSkillsSnapshotVersion = getSkillsSnapshotVersion;
exports.shouldRefreshSnapshotForVersion = shouldRefreshSnapshotForVersion;
exports.resetSkillsRefreshStateForTest = resetSkillsRefreshStateForTest;
const listeners = new Set();
const workspaceVersions = new Map();
let globalVersion = 0;
let listenerErrorHandler;
function bumpVersion(current) {
    const now = Date.now();
    return now <= current ? current + 1 : now;
}
function emit(event) {
    for (const listener of listeners) {
        try {
            listener(event);
        }
        catch (err) {
            listenerErrorHandler?.(err);
        }
    }
}
function setSkillsChangeListenerErrorHandler(handler) {
    listenerErrorHandler = handler;
}
function registerSkillsChangeListener(listener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
function bumpSkillsSnapshotVersion(params) {
    const reason = params?.reason ?? "manual";
    const changedPath = params?.changedPath;
    if (params?.workspaceDir) {
        const current = workspaceVersions.get(params.workspaceDir) ?? 0;
        const next = bumpVersion(current);
        workspaceVersions.set(params.workspaceDir, next);
        emit({ workspaceDir: params.workspaceDir, reason, changedPath });
        return next;
    }
    globalVersion = bumpVersion(globalVersion);
    emit({ reason, changedPath });
    return globalVersion;
}
function getSkillsSnapshotVersion(workspaceDir) {
    if (!workspaceDir) {
        return globalVersion;
    }
    const local = workspaceVersions.get(workspaceDir) ?? 0;
    return Math.max(globalVersion, local);
}
function shouldRefreshSnapshotForVersion(cachedVersion, nextVersion) {
    const cached = typeof cachedVersion === "number" ? cachedVersion : 0;
    const next = typeof nextVersion === "number" ? nextVersion : 0;
    return next === 0 ? cached > 0 : cached < next;
}
function resetSkillsRefreshStateForTest() {
    listeners.clear();
    workspaceVersions.clear();
    globalVersion = 0;
    listenerErrorHandler = undefined;
}
