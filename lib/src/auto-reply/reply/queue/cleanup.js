"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.clearSessionQueues = clearSessionQueues;
const lanes_js_1 = require("../../../agents/pi-embedded-runner/lanes.js");
const command_queue_js_1 = require("../../../process/command-queue.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const drain_js_1 = require("./drain.js");
const state_js_1 = require("./state.js");
const defaultQueueCleanupDeps = {
    resolveEmbeddedSessionLane: lanes_js_1.resolveEmbeddedSessionLane,
    clearCommandLane: command_queue_js_1.clearCommandLane,
};
const queueCleanupDeps = {
    ...defaultQueueCleanupDeps,
};
function resolveQueueCleanupLaneResolver() {
    return typeof queueCleanupDeps.resolveEmbeddedSessionLane === "function"
        ? queueCleanupDeps.resolveEmbeddedSessionLane
        : defaultQueueCleanupDeps.resolveEmbeddedSessionLane;
}
function resolveQueueCleanupLaneClearer() {
    return typeof queueCleanupDeps.clearCommandLane === "function"
        ? queueCleanupDeps.clearCommandLane
        : defaultQueueCleanupDeps.clearCommandLane;
}
exports.__testing = {
    setDepsForTests(deps) {
        queueCleanupDeps.resolveEmbeddedSessionLane =
            typeof deps?.resolveEmbeddedSessionLane === "function"
                ? deps.resolveEmbeddedSessionLane
                : defaultQueueCleanupDeps.resolveEmbeddedSessionLane;
        queueCleanupDeps.clearCommandLane =
            typeof deps?.clearCommandLane === "function"
                ? deps.clearCommandLane
                : defaultQueueCleanupDeps.clearCommandLane;
    },
    resetDepsForTests() {
        queueCleanupDeps.resolveEmbeddedSessionLane =
            defaultQueueCleanupDeps.resolveEmbeddedSessionLane;
        queueCleanupDeps.clearCommandLane = defaultQueueCleanupDeps.clearCommandLane;
    },
};
function clearSessionQueues(keys) {
    const seen = new Set();
    let followupCleared = 0;
    let laneCleared = 0;
    const clearedKeys = [];
    const resolveLane = resolveQueueCleanupLaneResolver();
    const clearLane = resolveQueueCleanupLaneClearer();
    for (const key of keys) {
        const cleaned = (0, string_coerce_js_1.normalizeOptionalString)(key);
        if (!cleaned || seen.has(cleaned)) {
            continue;
        }
        seen.add(cleaned);
        clearedKeys.push(cleaned);
        followupCleared += (0, state_js_1.clearFollowupQueue)(cleaned);
        (0, drain_js_1.clearFollowupDrainCallback)(cleaned);
        laneCleared += clearLane(resolveLane(cleaned));
    }
    return { followupCleared, laneCleared, keys: clearedKeys };
}
