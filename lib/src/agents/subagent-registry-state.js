"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistSubagentRunsToDisk = persistSubagentRunsToDisk;
exports.restoreSubagentRunsFromDisk = restoreSubagentRunsFromDisk;
exports.getSubagentRunsSnapshotForRead = getSubagentRunsSnapshotForRead;
const subagent_registry_store_js_1 = require("./subagent-registry.store.js");
function persistSubagentRunsToDisk(runs) {
    try {
        (0, subagent_registry_store_js_1.saveSubagentRegistryToDisk)(runs);
    }
    catch {
        // ignore persistence failures
    }
}
function restoreSubagentRunsFromDisk(params) {
    const restored = (0, subagent_registry_store_js_1.loadSubagentRegistryFromDisk)();
    if (restored.size === 0) {
        return 0;
    }
    let added = 0;
    for (const [runId, entry] of restored.entries()) {
        if (!runId || !entry) {
            continue;
        }
        if (params.mergeOnly && params.runs.has(runId)) {
            continue;
        }
        params.runs.set(runId, entry);
        added += 1;
    }
    return added;
}
function getSubagentRunsSnapshotForRead(inMemoryRuns) {
    const merged = new Map();
    const shouldReadDisk = process.env.OPENCLAW_TEST_READ_SUBAGENT_RUNS_FROM_DISK === "1" ||
        !(process.env.VITEST || process.env.NODE_ENV === "test");
    if (shouldReadDisk) {
        try {
            // Persisted state lets other worker processes observe active runs.
            for (const [runId, entry] of (0, subagent_registry_store_js_1.loadSubagentRegistryFromDisk)().entries()) {
                merged.set(runId, entry);
            }
        }
        catch {
            // Ignore disk read failures and fall back to local memory.
        }
    }
    for (const [runId, entry] of inMemoryRuns.entries()) {
        merged.set(runId, entry);
    }
    return merged;
}
