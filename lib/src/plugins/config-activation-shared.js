"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toEnableStateResult = toEnableStateResult;
exports.resolveEnableStateResult = resolveEnableStateResult;
exports.resolveEnableStateShared = resolveEnableStateShared;
exports.resolveMemorySlotDecisionShared = resolveMemorySlotDecisionShared;
function toEnableStateResult(state) {
    return state.enabled ? { enabled: true } : { enabled: false, reason: state.reason };
}
function resolveEnableStateResult(params, resolveState) {
    return toEnableStateResult(resolveState(params));
}
function resolveEnableStateShared(params, resolveState) {
    return resolveEnableStateResult(params, resolveState);
}
function hasKind(kind, target) {
    if (!kind) {
        return false;
    }
    return Array.isArray(kind) ? kind.includes(target) : kind === target;
}
function resolveMemorySlotDecisionShared(params) {
    if (!hasKind(params.kind, "memory")) {
        return { enabled: true };
    }
    // A dual-kind plugin (e.g. ["memory", "context-engine"]) that lost the
    // memory slot must stay enabled so its other slot role can still load.
    const isMultiKind = Array.isArray(params.kind) && params.kind.length > 1;
    if (params.slot === null) {
        return isMultiKind ? { enabled: true } : { enabled: false, reason: "memory slot disabled" };
    }
    if (typeof params.slot === "string") {
        if (params.slot === params.id) {
            return { enabled: true, selected: true };
        }
        return isMultiKind
            ? { enabled: true }
            : { enabled: false, reason: `memory slot set to "${params.slot}"` };
    }
    if (params.selectedId && params.selectedId !== params.id) {
        return isMultiKind
            ? { enabled: true }
            : { enabled: false, reason: `memory slot already filled by "${params.selectedId}"` };
    }
    return { enabled: true, selected: true };
}
