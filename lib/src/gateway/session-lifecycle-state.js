"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveGatewaySessionLifecycleSnapshot = deriveGatewaySessionLifecycleSnapshot;
exports.derivePersistedSessionLifecyclePatch = derivePersistedSessionLifecyclePatch;
exports.persistGatewaySessionLifecycleEvent = persistGatewaySessionLifecycleEvent;
const sessions_js_1 = require("../config/sessions.js");
const session_utils_js_1 = require("./session-utils.js");
function isFiniteTimestamp(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}
function resolveLifecyclePhase(event) {
    const phase = typeof event.data?.phase === "string" ? event.data.phase : "";
    return phase === "start" || phase === "end" || phase === "error" ? phase : null;
}
function resolveTerminalStatus(event) {
    const phase = resolveLifecyclePhase(event);
    if (phase === "error") {
        return "failed";
    }
    const stopReason = typeof event.data?.stopReason === "string" ? event.data.stopReason : "";
    if (stopReason === "aborted") {
        return "killed";
    }
    return event.data?.aborted === true ? "timeout" : "done";
}
function resolveLifecycleStartedAt(existingStartedAt, event) {
    if (isFiniteTimestamp(event.data?.startedAt)) {
        return event.data.startedAt;
    }
    if (isFiniteTimestamp(existingStartedAt)) {
        return existingStartedAt;
    }
    return isFiniteTimestamp(event.ts) ? event.ts : undefined;
}
function resolveLifecycleEndedAt(event) {
    if (isFiniteTimestamp(event.data?.endedAt)) {
        return event.data.endedAt;
    }
    return isFiniteTimestamp(event.ts) ? event.ts : undefined;
}
function resolveRuntimeMs(params) {
    const { startedAt, endedAt, existingRuntimeMs } = params;
    if (isFiniteTimestamp(startedAt) && isFiniteTimestamp(endedAt)) {
        return Math.max(0, endedAt - startedAt);
    }
    if (typeof existingRuntimeMs === "number" &&
        Number.isFinite(existingRuntimeMs) &&
        existingRuntimeMs >= 0) {
        return existingRuntimeMs;
    }
    return undefined;
}
function deriveGatewaySessionLifecycleSnapshot(params) {
    const phase = resolveLifecyclePhase(params.event);
    if (!phase) {
        return {};
    }
    const existing = params.session ?? undefined;
    if (phase === "start") {
        const startedAt = resolveLifecycleStartedAt(existing?.startedAt, params.event);
        const updatedAt = startedAt ?? existing?.updatedAt;
        return {
            updatedAt,
            status: "running",
            startedAt,
            endedAt: undefined,
            runtimeMs: undefined,
            abortedLastRun: false,
        };
    }
    const startedAt = resolveLifecycleStartedAt(existing?.startedAt, params.event);
    const endedAt = resolveLifecycleEndedAt(params.event);
    const updatedAt = endedAt ?? existing?.updatedAt;
    return {
        updatedAt,
        status: resolveTerminalStatus(params.event),
        startedAt,
        endedAt,
        runtimeMs: resolveRuntimeMs({
            startedAt,
            endedAt,
            existingRuntimeMs: existing?.runtimeMs,
        }),
        abortedLastRun: resolveTerminalStatus(params.event) === "killed",
    };
}
function derivePersistedSessionLifecyclePatch(params) {
    const snapshot = deriveGatewaySessionLifecycleSnapshot({
        session: params.entry ?? undefined,
        event: params.event,
    });
    return {
        ...snapshot,
        updatedAt: typeof snapshot.updatedAt === "number" ? snapshot.updatedAt : undefined,
    };
}
async function persistGatewaySessionLifecycleEvent(params) {
    const phase = resolveLifecyclePhase(params.event);
    if (!phase) {
        return;
    }
    const sessionEntry = (0, session_utils_js_1.loadSessionEntry)(params.sessionKey);
    if (!sessionEntry.entry) {
        return;
    }
    await (0, sessions_js_1.updateSessionStoreEntry)({
        storePath: sessionEntry.storePath,
        sessionKey: sessionEntry.canonicalKey,
        update: async (entry) => derivePersistedSessionLifecyclePatch({
            entry,
            event: params.event,
        }),
    });
}
