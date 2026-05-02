"use strict";
/**
 * Cron session reaper — prunes completed isolated cron run sessions
 * from the session store after a configurable retention period.
 *
 * Pattern: sessions keyed as `...:cron:<jobId>:run:<uuid>` are ephemeral
 * run records. The base session (`...:cron:<jobId>`) is kept as-is.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRetentionMs = resolveRetentionMs;
exports.sweepCronRunSessions = sweepCronRunSessions;
exports.resetReaperThrottle = resetReaperThrottle;
const parse_duration_js_1 = require("../cli/parse-duration.js");
const store_load_js_1 = require("../config/sessions/store-load.js");
const store_js_1 = require("../config/sessions/store.js");
const session_utils_fs_js_1 = require("../gateway/session-utils.fs.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const DEFAULT_RETENTION_MS = 24 * 3600000; // 24 hours
/** Minimum interval between reaper sweeps (avoid running every timer tick). */
const MIN_SWEEP_INTERVAL_MS = 5 * 60000; // 5 minutes
const lastSweepAtMsByStore = new Map();
function resolveRetentionMs(cronConfig) {
    if (cronConfig?.sessionRetention === false) {
        return null; // pruning disabled
    }
    const raw = cronConfig?.sessionRetention;
    if (typeof raw === "string" && raw.trim()) {
        try {
            return (0, parse_duration_js_1.parseDurationMs)(raw.trim(), { defaultUnit: "h" });
        }
        catch {
            return DEFAULT_RETENTION_MS;
        }
    }
    return DEFAULT_RETENTION_MS;
}
/**
 * Sweep the session store and prune expired cron run sessions.
 * Designed to be called from the cron timer tick — self-throttles via
 * MIN_SWEEP_INTERVAL_MS to avoid excessive I/O.
 *
 * Lock ordering: this function acquires the session-store file lock via
 * `updateSessionStore`. It must be called OUTSIDE of the cron service's
 * own `locked()` section to avoid lock-order inversions. The cron timer
 * calls this after all `locked()` sections have been released.
 */
async function sweepCronRunSessions(params) {
    const now = params.nowMs ?? Date.now();
    const storePath = params.sessionStorePath;
    const lastSweepAtMs = lastSweepAtMsByStore.get(storePath) ?? 0;
    // Throttle: don't sweep more often than every 5 minutes.
    if (!params.force && now - lastSweepAtMs < MIN_SWEEP_INTERVAL_MS) {
        return { swept: false, pruned: 0 };
    }
    const retentionMs = resolveRetentionMs(params.cronConfig);
    if (retentionMs === null) {
        lastSweepAtMsByStore.set(storePath, now);
        return { swept: false, pruned: 0 };
    }
    let pruned = 0;
    const prunedSessions = new Map();
    try {
        await (0, store_js_1.updateSessionStore)(storePath, (store) => {
            const cutoff = now - retentionMs;
            for (const key of Object.keys(store)) {
                if (!(0, session_key_utils_js_1.isCronRunSessionKey)(key)) {
                    continue;
                }
                const entry = store[key];
                if (!entry) {
                    continue;
                }
                const updatedAt = entry.updatedAt ?? 0;
                if (updatedAt < cutoff) {
                    if (!prunedSessions.has(entry.sessionId) || entry.sessionFile) {
                        prunedSessions.set(entry.sessionId, entry.sessionFile);
                    }
                    delete store[key];
                    pruned++;
                }
            }
        });
    }
    catch (err) {
        params.log.warn({ err: String(err) }, "cron-reaper: failed to sweep session store");
        return { swept: false, pruned: 0 };
    }
    lastSweepAtMsByStore.set(storePath, now);
    if (prunedSessions.size > 0) {
        try {
            const store = (0, store_load_js_1.loadSessionStore)(storePath, { skipCache: true });
            const referencedSessionIds = new Set(Object.values(store)
                .map((entry) => entry?.sessionId)
                .filter((id) => Boolean(id)));
            const archivedDirs = await (0, store_js_1.archiveRemovedSessionTranscripts)({
                removedSessionFiles: prunedSessions,
                referencedSessionIds,
                storePath,
                reason: "deleted",
                restrictToStoreDir: true,
            });
            if (archivedDirs.size > 0) {
                await (0, session_utils_fs_js_1.cleanupArchivedSessionTranscripts)({
                    directories: [...archivedDirs],
                    olderThanMs: retentionMs,
                    reason: "deleted",
                    nowMs: now,
                });
            }
        }
        catch (err) {
            params.log.warn({ err: String(err) }, "cron-reaper: transcript cleanup failed");
        }
    }
    if (pruned > 0) {
        params.log.info({ pruned, retentionMs }, `cron-reaper: pruned ${pruned} expired cron run session(s)`);
    }
    return { swept: true, pruned };
}
/** Reset the throttle timer (for tests). */
function resetReaperThrottle() {
    lastSweepAtMsByStore.clear();
}
