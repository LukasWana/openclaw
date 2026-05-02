"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSubagentSessionStartedAt = getSubagentSessionStartedAt;
exports.getSubagentSessionRuntimeMs = getSubagentSessionRuntimeMs;
exports.resolveSubagentSessionStatus = resolveSubagentSessionStatus;
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
function resolveSubagentSessionStartedAtInternal(entry) {
    if (typeof entry.sessionStartedAt === "number" && Number.isFinite(entry.sessionStartedAt)) {
        return entry.sessionStartedAt;
    }
    if (typeof entry.startedAt === "number" && Number.isFinite(entry.startedAt)) {
        return entry.startedAt;
    }
    return typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt)
        ? entry.createdAt
        : undefined;
}
function getSubagentSessionStartedAt(entry) {
    return entry ? resolveSubagentSessionStartedAtInternal(entry) : undefined;
}
function getSubagentSessionRuntimeMs(entry, now = Date.now()) {
    if (!entry) {
        return undefined;
    }
    const accumulatedRuntimeMs = typeof entry.accumulatedRuntimeMs === "number" && Number.isFinite(entry.accumulatedRuntimeMs)
        ? Math.max(0, entry.accumulatedRuntimeMs)
        : 0;
    if (typeof entry.startedAt !== "number" || !Number.isFinite(entry.startedAt)) {
        return entry.accumulatedRuntimeMs != null ? accumulatedRuntimeMs : undefined;
    }
    const currentRunEndedAt = typeof entry.endedAt === "number" && Number.isFinite(entry.endedAt) ? entry.endedAt : now;
    return Math.max(0, accumulatedRuntimeMs + Math.max(0, currentRunEndedAt - entry.startedAt));
}
function resolveSubagentSessionStatus(entry) {
    if (!entry) {
        return undefined;
    }
    if (!entry.endedAt) {
        return "running";
    }
    if (entry.endedReason === subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_KILLED) {
        return "killed";
    }
    const status = entry.outcome?.status;
    if (status === "error") {
        return "failed";
    }
    if (status === "timeout") {
        return "timeout";
    }
    return "done";
}
