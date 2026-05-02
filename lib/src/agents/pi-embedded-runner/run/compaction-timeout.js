"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldFlagCompactionTimeout = shouldFlagCompactionTimeout;
exports.resolveRunTimeoutDuringCompaction = resolveRunTimeoutDuringCompaction;
exports.resolveRunTimeoutWithCompactionGraceMs = resolveRunTimeoutWithCompactionGraceMs;
exports.selectCompactionTimeoutSnapshot = selectCompactionTimeoutSnapshot;
function shouldFlagCompactionTimeout(signal) {
    if (!signal.isTimeout) {
        return false;
    }
    return signal.isCompactionPendingOrRetrying || signal.isCompactionInFlight;
}
function resolveRunTimeoutDuringCompaction(params) {
    if (!params.isCompactionPendingOrRetrying && !params.isCompactionInFlight) {
        return "abort";
    }
    return params.graceAlreadyUsed ? "abort" : "extend";
}
function resolveRunTimeoutWithCompactionGraceMs(params) {
    return params.runTimeoutMs + params.compactionTimeoutMs;
}
function selectCompactionTimeoutSnapshot(params) {
    if (!params.timedOutDuringCompaction) {
        return {
            messagesSnapshot: params.currentSnapshot,
            sessionIdUsed: params.currentSessionId,
            source: "current",
        };
    }
    if (params.preCompactionSnapshot) {
        return {
            messagesSnapshot: params.preCompactionSnapshot,
            sessionIdUsed: params.preCompactionSessionId,
            source: "pre-compaction",
        };
    }
    return {
        messagesSnapshot: params.currentSnapshot,
        sessionIdUsed: params.currentSessionId,
        source: "current",
    };
}
