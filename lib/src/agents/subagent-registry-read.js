"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSubagentSessionStatus = exports.getSubagentSessionStartedAt = exports.getSubagentSessionRuntimeMs = void 0;
exports.listSubagentRunsForController = listSubagentRunsForController;
exports.countActiveDescendantRuns = countActiveDescendantRuns;
exports.listDescendantRunsForRequester = listDescendantRunsForRequester;
exports.getSubagentRunByChildSessionKey = getSubagentRunByChildSessionKey;
exports.getSessionDisplaySubagentRunByChildSessionKey = getSessionDisplaySubagentRunByChildSessionKey;
exports.getLatestSubagentRunByChildSessionKey = getLatestSubagentRunByChildSessionKey;
const subagent_registry_memory_js_1 = require("./subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("./subagent-registry-queries.js");
const subagent_registry_state_js_1 = require("./subagent-registry-state.js");
var subagent_session_metrics_js_1 = require("./subagent-session-metrics.js");
Object.defineProperty(exports, "getSubagentSessionRuntimeMs", { enumerable: true, get: function () { return subagent_session_metrics_js_1.getSubagentSessionRuntimeMs; } });
Object.defineProperty(exports, "getSubagentSessionStartedAt", { enumerable: true, get: function () { return subagent_session_metrics_js_1.getSubagentSessionStartedAt; } });
Object.defineProperty(exports, "resolveSubagentSessionStatus", { enumerable: true, get: function () { return subagent_session_metrics_js_1.resolveSubagentSessionStatus; } });
function listSubagentRunsForController(controllerSessionKey) {
    return (0, subagent_registry_queries_js_1.listRunsForControllerFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), controllerSessionKey);
}
function countActiveDescendantRuns(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.countActiveDescendantRunsFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function listDescendantRunsForRequester(rootSessionKey) {
    return (0, subagent_registry_queries_js_1.listDescendantRunsForRequesterFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), rootSessionKey);
}
function getSubagentRunByChildSessionKey(childSessionKey) {
    const key = childSessionKey.trim();
    if (!key) {
        return null;
    }
    let latestActive = null;
    let latestEnded = null;
    for (const entry of (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns).values()) {
        if (entry.childSessionKey !== key) {
            continue;
        }
        if (typeof entry.endedAt !== "number") {
            if (!latestActive || entry.createdAt > latestActive.createdAt) {
                latestActive = entry;
            }
            continue;
        }
        if (!latestEnded || entry.createdAt > latestEnded.createdAt) {
            latestEnded = entry;
        }
    }
    return latestActive ?? latestEnded;
}
function getSessionDisplaySubagentRunByChildSessionKey(childSessionKey) {
    const key = childSessionKey.trim();
    if (!key) {
        return null;
    }
    let latestInMemoryActive = null;
    let latestInMemoryEnded = null;
    for (const entry of subagent_registry_memory_js_1.subagentRuns.values()) {
        if (entry.childSessionKey !== key) {
            continue;
        }
        if (typeof entry.endedAt === "number") {
            if (!latestInMemoryEnded || entry.createdAt > latestInMemoryEnded.createdAt) {
                latestInMemoryEnded = entry;
            }
            continue;
        }
        if (!latestInMemoryActive || entry.createdAt > latestInMemoryActive.createdAt) {
            latestInMemoryActive = entry;
        }
    }
    if (latestInMemoryEnded || latestInMemoryActive) {
        if (latestInMemoryEnded &&
            (!latestInMemoryActive || latestInMemoryEnded.createdAt > latestInMemoryActive.createdAt)) {
            return latestInMemoryEnded;
        }
        return latestInMemoryActive ?? latestInMemoryEnded;
    }
    return getSubagentRunByChildSessionKey(key);
}
function getLatestSubagentRunByChildSessionKey(childSessionKey) {
    const key = childSessionKey.trim();
    if (!key) {
        return null;
    }
    let latest = null;
    for (const entry of (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns).values()) {
        if (entry.childSessionKey !== key) {
            continue;
        }
        if (!latest || entry.createdAt > latest.createdAt) {
            latest = entry;
        }
    }
    return latest;
}
