"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayMaintenanceTimers = startGatewayMaintenanceTimers;
const agent_events_js_1 = require("../infra/agent-events.js");
const store_js_1 = require("../media/store.js");
const chat_abort_js_1 = require("./chat-abort.js");
const control_plane_rate_limit_js_1 = require("./control-plane-rate-limit.js");
const server_constants_js_1 = require("./server-constants.js");
const server_utils_js_1 = require("./server-utils.js");
const health_state_js_1 = require("./server/health-state.js");
function startGatewayMaintenanceTimers(params) {
    (0, health_state_js_1.setBroadcastHealthUpdate)((snap) => {
        params.broadcast("health", snap, {
            stateVersion: {
                presence: params.getPresenceVersion(),
                health: params.getHealthVersion(),
            },
        });
        params.nodeSendToAllSubscribed("health", snap);
    });
    // periodic keepalive
    const tickInterval = setInterval(() => {
        const payload = { ts: Date.now() };
        params.broadcast("tick", payload);
        params.nodeSendToAllSubscribed("tick", payload);
    }, server_constants_js_1.TICK_INTERVAL_MS);
    // periodic health refresh to keep cached snapshot warm
    const healthInterval = setInterval(() => {
        void params
            .refreshGatewayHealthSnapshot({ probe: true })
            .catch((err) => params.logHealth.error(`refresh failed: ${(0, server_utils_js_1.formatError)(err)}`));
    }, server_constants_js_1.HEALTH_REFRESH_INTERVAL_MS);
    // Prime cache so first client gets a snapshot without waiting.
    void params
        .refreshGatewayHealthSnapshot({ probe: true })
        .catch((err) => params.logHealth.error(`initial refresh failed: ${(0, server_utils_js_1.formatError)(err)}`));
    // dedupe cache cleanup
    const dedupeCleanup = setInterval(() => {
        const AGENT_RUN_SEQ_MAX = 10000;
        const now = Date.now();
        for (const [k, v] of params.dedupe) {
            if (now - v.ts > server_constants_js_1.DEDUPE_TTL_MS) {
                params.dedupe.delete(k);
            }
        }
        if (params.dedupe.size > server_constants_js_1.DEDUPE_MAX) {
            const entries = [...params.dedupe.entries()].toSorted((a, b) => a[1].ts - b[1].ts);
            for (let i = 0; i < params.dedupe.size - server_constants_js_1.DEDUPE_MAX; i++) {
                params.dedupe.delete(entries[i][0]);
            }
        }
        if (params.agentRunSeq.size > AGENT_RUN_SEQ_MAX) {
            const excess = params.agentRunSeq.size - AGENT_RUN_SEQ_MAX;
            let removed = 0;
            for (const runId of params.agentRunSeq.keys()) {
                params.agentRunSeq.delete(runId);
                removed += 1;
                if (removed >= excess) {
                    break;
                }
            }
        }
        for (const [runId, entry] of params.chatAbortControllers) {
            if (now <= entry.expiresAtMs) {
                continue;
            }
            (0, chat_abort_js_1.abortChatRunById)({
                chatAbortControllers: params.chatAbortControllers,
                chatRunBuffers: params.chatRunBuffers,
                chatDeltaSentAt: params.chatDeltaSentAt,
                chatDeltaLastBroadcastLen: params.chatDeltaLastBroadcastLen,
                chatAbortedRuns: params.chatRunState.abortedRuns,
                removeChatRun: params.removeChatRun,
                agentRunSeq: params.agentRunSeq,
                broadcast: params.broadcast,
                nodeSendToSession: params.nodeSendToSession,
            }, { runId, sessionKey: entry.sessionKey, stopReason: "timeout" });
        }
        const ABORTED_RUN_TTL_MS = 60 * 60000;
        for (const [runId, abortedAt] of params.chatRunState.abortedRuns) {
            if (now - abortedAt <= ABORTED_RUN_TTL_MS) {
                continue;
            }
            params.chatRunState.abortedRuns.delete(runId);
            params.chatRunBuffers.delete(runId);
            params.chatDeltaSentAt.delete(runId);
            params.chatDeltaLastBroadcastLen.delete(runId);
        }
        // Prune expired control-plane rate-limit buckets to prevent unbounded
        // growth when many unique clients connect over time.
        (0, control_plane_rate_limit_js_1.pruneStaleControlPlaneBuckets)(now);
        // Sweep stale buffers for runs that were never explicitly aborted.
        // Only reap orphaned buffers after the abort controller is gone; active
        // runs can legitimately sit idle while tools/models work.
        for (const [runId, lastSentAt] of params.chatDeltaSentAt) {
            if (params.chatRunState.abortedRuns.has(runId)) {
                continue; // already handled above
            }
            if (params.chatAbortControllers.has(runId)) {
                continue;
            }
            if (now - lastSentAt <= ABORTED_RUN_TTL_MS) {
                continue;
            }
            params.chatRunBuffers.delete(runId);
            params.chatDeltaSentAt.delete(runId);
            params.chatDeltaLastBroadcastLen.delete(runId);
        }
        // Sweep stale agent run contexts (orphaned when lifecycle end/error is missed).
        (0, agent_events_js_1.sweepStaleRunContexts)();
    }, 60000);
    if (typeof params.mediaCleanupTtlMs !== "number") {
        return { tickInterval, healthInterval, dedupeCleanup, mediaCleanup: null };
    }
    let mediaCleanupInFlight = null;
    const runMediaCleanup = () => {
        if (mediaCleanupInFlight) {
            return mediaCleanupInFlight;
        }
        mediaCleanupInFlight = (0, store_js_1.cleanOldMedia)(params.mediaCleanupTtlMs, {
            recursive: true,
            pruneEmptyDirs: true,
        })
            .catch((err) => {
            params.logHealth.error(`media cleanup failed: ${(0, server_utils_js_1.formatError)(err)}`);
        })
            .finally(() => {
            mediaCleanupInFlight = null;
        });
        return mediaCleanupInFlight;
    };
    const mediaCleanup = setInterval(() => {
        void runMediaCleanup();
    }, 60 * 60000);
    void runMediaCleanup();
    return { tickInterval, healthInterval, dedupeCleanup, mediaCleanup };
}
