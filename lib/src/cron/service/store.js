"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureLoaded = ensureLoaded;
exports.warnIfDisabled = warnIfDisabled;
exports.persist = persist;
const node_fs_1 = __importDefault(require("node:fs"));
const normalize_job_identity_js_1 = require("../normalize-job-identity.js");
const normalize_js_1 = require("../normalize.js");
const session_target_js_1 = require("../session-target.js");
const store_js_1 = require("../store.js");
const jobs_js_1 = require("./jobs.js");
async function getFileMtimeMs(path) {
    try {
        const stats = await node_fs_1.default.promises.stat(path);
        return stats.mtimeMs;
    }
    catch {
        return null;
    }
}
async function ensureLoaded(state, opts) {
    // Fast path: store is already in memory. Other callers (add, list, run, …)
    // trust the in-memory copy to avoid a stat syscall on every operation.
    if (state.store && !opts?.forceReload) {
        return;
    }
    // Force reload always re-reads the file to avoid missing cross-service
    // edits on filesystems with coarse mtime resolution.
    const fileMtimeMs = await getFileMtimeMs(state.deps.storePath);
    const loaded = await (0, store_js_1.loadCronStore)(state.deps.storePath);
    const jobs = (loaded.jobs ?? []);
    for (const [index, job] of jobs.entries()) {
        const raw = job;
        const { legacyJobIdIssue } = (0, normalize_job_identity_js_1.normalizeCronJobIdentityFields)(raw);
        let normalized;
        try {
            normalized = (0, normalize_js_1.normalizeCronJobInput)(raw);
        }
        catch (error) {
            if (!(0, session_target_js_1.isInvalidCronSessionTargetIdError)(error)) {
                throw error;
            }
            normalized = null;
            state.deps.log.warn({ storePath: state.deps.storePath, jobId: typeof raw.id === "string" ? raw.id : undefined }, "cron: job has invalid persisted sessionTarget; run openclaw doctor --fix to repair");
        }
        const hydrated = normalized && typeof normalized === "object" ? normalized : job;
        jobs[index] = hydrated;
        if (legacyJobIdIssue) {
            const resolvedId = typeof hydrated.id === "string" ? hydrated.id : undefined;
            state.deps.log.warn({ storePath: state.deps.storePath, jobId: resolvedId }, "cron: job used legacy jobId field; normalized id in memory (run openclaw doctor --fix to persist canonical shape)");
        }
        // Persisted legacy jobs may predate the required `enabled` field.
        // Keep runtime behavior backward-compatible without rewriting the store.
        if (typeof hydrated.enabled !== "boolean") {
            hydrated.enabled = true;
        }
    }
    state.store = {
        version: 1,
        jobs,
    };
    state.storeLoadedAtMs = state.deps.nowMs();
    state.storeFileMtimeMs = fileMtimeMs;
    if (!opts?.skipRecompute) {
        (0, jobs_js_1.recomputeNextRuns)(state);
    }
}
function warnIfDisabled(state, action) {
    if (state.deps.cronEnabled) {
        return;
    }
    if (state.warnedDisabled) {
        return;
    }
    state.warnedDisabled = true;
    state.deps.log.warn({ enabled: false, action, storePath: state.deps.storePath }, "cron: scheduler disabled; jobs will not run automatically");
}
async function persist(state, opts) {
    if (!state.store) {
        return;
    }
    await (0, store_js_1.saveCronStore)(state.deps.storePath, state.store, opts);
    // Update file mtime after save to prevent immediate reload
    state.storeFileMtimeMs = await getFileMtimeMs(state.deps.storePath);
}
