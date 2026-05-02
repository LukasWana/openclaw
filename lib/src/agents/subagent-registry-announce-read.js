"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRequesterForChildSession = resolveRequesterForChildSession;
exports.isSubagentSessionRunActive = isSubagentSessionRunActive;
exports.shouldIgnorePostCompletionAnnounceForSession = shouldIgnorePostCompletionAnnounceForSession;
exports.listSubagentRunsForRequester = listSubagentRunsForRequester;
exports.countPendingDescendantRuns = countPendingDescendantRuns;
exports.countPendingDescendantRunsExcludingRun = countPendingDescendantRunsExcludingRun;
const delivery_context_js_1 = require("../utils/delivery-context.js");
const subagent_registry_memory_js_1 = require("./subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("./subagent-registry-queries.js");
const subagent_registry_state_js_1 = require("./subagent-registry-state.js");
function resolveRequesterForChildSession(childSessionKey) {
    const resolved = (0, subagent_registry_queries_js_1.resolveRequesterForChildSessionFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), childSessionKey);
    if (!resolved) {
        return null;
    }
    return {
        requesterSessionKey: resolved.requesterSessionKey,
        requesterOrigin: (0, delivery_context_js_1.normalizeDeliveryContext)(resolved.requesterOrigin),
    };
}
function isSubagentSessionRunActive(childSessionKey) {
    const runIds = (0, subagent_registry_queries_js_1.findRunIdsByChildSessionKeyFromRuns)(subagent_registry_memory_js_1.subagentRuns, childSessionKey);
    let latest;
    for (const runId of runIds) {
        const entry = subagent_registry_memory_js_1.subagentRuns.get(runId);
        if (!entry) {
            continue;
        }
        if (!latest || entry.createdAt > latest.createdAt) {
            latest = entry;
        }
    }
    return Boolean(latest && typeof latest.endedAt !== "number");
}
function shouldIgnorePostCompletionAnnounceForSession(childSessionKey) {
    return (0, subagent_registry_queries_js_1.shouldIgnorePostCompletionAnnounceForSessionFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), childSessionKey);
}
function listSubagentRunsForRequester(requesterSessionKey, options) {
    return (0, subagent_registry_queries_js_1.listRunsForRequesterFromRuns)(subagent_registry_memory_js_1.subagentRuns, requesterSessionKey, options);
}
function countPendingDescendantRuns(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function countPendingDescendantRunsExcludingRun(rootSessionKey, excludeRunId) {
    return (0, subagent_registry_queries_js_1.countPendingDescendantRunsExcludingRunFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), rootSessionKey, excludeRunId);
}
