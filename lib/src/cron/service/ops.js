"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.start = start;
exports.stop = stop;
exports.status = status;
exports.list = list;
exports.listPage = listPage;
exports.add = add;
exports.update = update;
exports.remove = remove;
exports.run = run;
exports.enqueueRun = enqueueRun;
exports.wakeNow = wakeNow;
const command_queue_js_1 = require("../../process/command-queue.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const task_executor_js_1 = require("../../tasks/task-executor.js");
const jobs_js_1 = require("./jobs.js");
const locked_js_1 = require("./locked.js");
const store_js_1 = require("./store.js");
const timer_js_1 = require("./timer.js");
function mergeManualRunSnapshotAfterReload(params) {
    if (!params.state.store) {
        return;
    }
    if (params.removed) {
        params.state.store.jobs = params.state.store.jobs.filter((job) => job.id !== params.jobId);
        return;
    }
    if (!params.snapshot) {
        return;
    }
    const reloaded = params.state.store.jobs.find((job) => job.id === params.jobId);
    if (!reloaded) {
        return;
    }
    reloaded.enabled = params.snapshot.enabled;
    reloaded.updatedAtMs = params.snapshot.updatedAtMs;
    reloaded.state = params.snapshot.state;
}
async function ensureLoadedForRead(state) {
    await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
    if (!state.store) {
        return;
    }
    // Use the maintenance-only version so that read-only operations never
    // advance a past-due nextRunAtMs without executing the job (#16156).
    const changed = (0, jobs_js_1.recomputeNextRunsForMaintenance)(state);
    if (changed) {
        await (0, store_js_1.persist)(state);
    }
}
async function start(state) {
    if (!state.deps.cronEnabled) {
        state.deps.log.info({ enabled: false }, "cron: disabled");
        return;
    }
    const interruptedOneShotIds = new Set();
    let clearedAnyRunningMarker = false;
    await (0, locked_js_1.locked)(state, async () => {
        await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
        const jobs = state.store?.jobs ?? [];
        for (const job of jobs) {
            if (typeof job.state.runningAtMs === "number") {
                state.deps.log.warn({ jobId: job.id, runningAtMs: job.state.runningAtMs }, "cron: clearing stale running marker on startup");
                job.state.runningAtMs = undefined;
                clearedAnyRunningMarker = true;
                // One-shot jobs are not retried after interruption; recurring jobs
                // (cron/every) are eligible for startup catch-up so they don't
                // require a second restart to recover (#60495).
                if (job.schedule.kind === "at") {
                    interruptedOneShotIds.add(job.id);
                }
            }
        }
        if (clearedAnyRunningMarker) {
            await (0, store_js_1.persist)(state);
        }
    });
    await (0, timer_js_1.runMissedJobs)(state, {
        skipJobIds: interruptedOneShotIds.size > 0 ? interruptedOneShotIds : undefined,
    });
    await (0, locked_js_1.locked)(state, async () => {
        // Startup catch-up already persisted the latest in-memory store state, and
        // this path runs before the scheduler begins servicing regular timer ticks.
        // Avoid an extra reload/write cycle on startup.
        await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
        const changed = (0, jobs_js_1.recomputeNextRuns)(state);
        if (changed) {
            await (0, store_js_1.persist)(state);
        }
        (0, timer_js_1.armTimer)(state);
        state.deps.log.info({
            enabled: true,
            jobs: state.store?.jobs.length ?? 0,
            nextWakeAtMs: (0, jobs_js_1.nextWakeAtMs)(state) ?? null,
        }, "cron: started");
    });
}
function stop(state) {
    (0, timer_js_1.stopTimer)(state);
}
async function status(state) {
    return await (0, locked_js_1.locked)(state, async () => {
        await ensureLoadedForRead(state);
        return {
            enabled: state.deps.cronEnabled,
            storePath: state.deps.storePath,
            jobs: state.store?.jobs.length ?? 0,
            nextWakeAtMs: state.deps.cronEnabled ? ((0, jobs_js_1.nextWakeAtMs)(state) ?? null) : null,
        };
    });
}
async function list(state, opts) {
    return await (0, locked_js_1.locked)(state, async () => {
        await ensureLoadedForRead(state);
        const includeDisabled = opts?.includeDisabled === true;
        const jobs = (state.store?.jobs ?? []).filter((j) => includeDisabled || (0, jobs_js_1.isJobEnabled)(j));
        return jobs.toSorted((a, b) => (a.state.nextRunAtMs ?? 0) - (b.state.nextRunAtMs ?? 0));
    });
}
function resolveEnabledFilter(opts) {
    if (opts?.enabled === "all" || opts?.enabled === "enabled" || opts?.enabled === "disabled") {
        return opts.enabled;
    }
    return opts?.includeDisabled ? "all" : "enabled";
}
function sortJobs(jobs, sortBy, sortDir) {
    const dir = sortDir === "desc" ? -1 : 1;
    return jobs.toSorted((a, b) => {
        let cmp = 0;
        if (sortBy === "name") {
            const aName = typeof a.name === "string" ? a.name : "";
            const bName = typeof b.name === "string" ? b.name : "";
            cmp = aName.localeCompare(bName, undefined, { sensitivity: "base" });
        }
        else if (sortBy === "updatedAtMs") {
            cmp = a.updatedAtMs - b.updatedAtMs;
        }
        else {
            const aNext = a.state.nextRunAtMs;
            const bNext = b.state.nextRunAtMs;
            if (typeof aNext === "number" && typeof bNext === "number") {
                cmp = aNext - bNext;
            }
            else if (typeof aNext === "number") {
                cmp = -1;
            }
            else if (typeof bNext === "number") {
                cmp = 1;
            }
            else {
                cmp = 0;
            }
        }
        if (cmp !== 0) {
            return cmp * dir;
        }
        const aId = typeof a.id === "string" ? a.id : "";
        const bId = typeof b.id === "string" ? b.id : "";
        return aId.localeCompare(bId);
    });
}
async function listPage(state, opts) {
    return await (0, locked_js_1.locked)(state, async () => {
        await ensureLoadedForRead(state);
        const query = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts?.query);
        const enabledFilter = resolveEnabledFilter(opts);
        const sortBy = opts?.sortBy ?? "nextRunAtMs";
        const sortDir = opts?.sortDir ?? "asc";
        const source = state.store?.jobs ?? [];
        const filtered = source.filter((job) => {
            if (enabledFilter === "enabled" && !(0, jobs_js_1.isJobEnabled)(job)) {
                return false;
            }
            if (enabledFilter === "disabled" && (0, jobs_js_1.isJobEnabled)(job)) {
                return false;
            }
            if (!query) {
                return true;
            }
            const haystack = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)([job.name, job.description ?? "", job.agentId ?? ""].join(" "));
            return haystack.includes(query);
        });
        const sorted = sortJobs(filtered, sortBy, sortDir);
        const total = sorted.length;
        const offset = Math.max(0, Math.min(total, Math.floor(opts?.offset ?? 0)));
        const defaultLimit = total === 0 ? 50 : total;
        const limit = Math.max(1, Math.min(200, Math.floor(opts?.limit ?? defaultLimit)));
        const jobs = sorted.slice(offset, offset + limit);
        const nextOffset = offset + jobs.length;
        return {
            jobs,
            total,
            offset,
            limit,
            hasMore: nextOffset < total,
            nextOffset: nextOffset < total ? nextOffset : null,
        };
    });
}
async function add(state, input) {
    return await (0, locked_js_1.locked)(state, async () => {
        (0, store_js_1.warnIfDisabled)(state, "add");
        await (0, store_js_1.ensureLoaded)(state);
        const job = (0, jobs_js_1.createJob)(state, input);
        state.store?.jobs.push(job);
        // Defensive: recompute all next-run times to ensure consistency
        (0, jobs_js_1.recomputeNextRuns)(state);
        await (0, store_js_1.persist)(state);
        (0, timer_js_1.armTimer)(state);
        state.deps.log.info({
            jobId: job.id,
            jobName: job.name,
            nextRunAtMs: job.state.nextRunAtMs,
            schedulerNextWakeAtMs: (0, jobs_js_1.nextWakeAtMs)(state) ?? null,
            timerArmed: state.timer !== null,
            cronEnabled: state.deps.cronEnabled,
        }, "cron: job added");
        (0, timer_js_1.emit)(state, {
            jobId: job.id,
            action: "added",
            nextRunAtMs: job.state.nextRunAtMs,
        });
        return job;
    });
}
async function update(state, id, patch) {
    return await (0, locked_js_1.locked)(state, async () => {
        (0, store_js_1.warnIfDisabled)(state, "update");
        await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
        const job = (0, jobs_js_1.findJobOrThrow)(state, id);
        const now = state.deps.nowMs();
        (0, jobs_js_1.applyJobPatch)(job, patch, { defaultAgentId: state.deps.defaultAgentId });
        if (job.schedule.kind === "every") {
            const anchor = job.schedule.anchorMs;
            if (typeof anchor !== "number" || !Number.isFinite(anchor)) {
                const patchSchedule = patch.schedule;
                const fallbackAnchorMs = patchSchedule?.kind === "every"
                    ? now
                    : typeof job.createdAtMs === "number" && Number.isFinite(job.createdAtMs)
                        ? job.createdAtMs
                        : now;
                job.schedule = {
                    ...job.schedule,
                    anchorMs: Math.max(0, Math.floor(fallbackAnchorMs)),
                };
            }
        }
        const scheduleChanged = patch.schedule !== undefined;
        const enabledChanged = patch.enabled !== undefined;
        job.updatedAtMs = now;
        if (scheduleChanged || enabledChanged) {
            if ((0, jobs_js_1.isJobEnabled)(job)) {
                job.state.nextRunAtMs = (0, jobs_js_1.computeJobNextRunAtMs)(job, now);
            }
            else {
                job.state.nextRunAtMs = undefined;
                job.state.runningAtMs = undefined;
            }
        }
        else if ((0, jobs_js_1.isJobEnabled)(job) && !(0, jobs_js_1.hasScheduledNextRunAtMs)(job.state.nextRunAtMs)) {
            job.state.nextRunAtMs = (0, jobs_js_1.computeJobNextRunAtMs)(job, now);
        }
        await (0, store_js_1.persist)(state);
        (0, timer_js_1.armTimer)(state);
        (0, timer_js_1.emit)(state, {
            jobId: id,
            action: "updated",
            nextRunAtMs: job.state.nextRunAtMs,
        });
        return job;
    });
}
async function remove(state, id) {
    return await (0, locked_js_1.locked)(state, async () => {
        (0, store_js_1.warnIfDisabled)(state, "remove");
        await (0, store_js_1.ensureLoaded)(state);
        const before = state.store?.jobs.length ?? 0;
        if (!state.store) {
            return { ok: false, removed: false };
        }
        state.store.jobs = state.store.jobs.filter((j) => j.id !== id);
        const removed = (state.store.jobs.length ?? 0) !== before;
        await (0, store_js_1.persist)(state);
        (0, timer_js_1.armTimer)(state);
        if (removed) {
            (0, timer_js_1.emit)(state, { jobId: id, action: "removed" });
        }
        return { ok: true, removed };
    });
}
let nextManualRunId = 1;
function createCronTaskRunId(jobId, startedAt) {
    return `cron:${jobId}:${startedAt}`;
}
async function skipInvalidPersistedManualRun(params) {
    const endedAt = params.state.deps.nowMs();
    const errorText = (0, timer_js_1.normalizeCronRunErrorText)(params.error);
    const shouldDelete = (0, timer_js_1.applyJobResult)(params.state, params.job, {
        status: "skipped",
        error: errorText,
        startedAt: endedAt,
        endedAt,
    }, { preserveSchedule: params.mode === "force" });
    (0, timer_js_1.emit)(params.state, {
        jobId: params.job.id,
        action: "finished",
        status: "skipped",
        error: errorText,
        runAtMs: endedAt,
        durationMs: params.job.state.lastDurationMs,
        nextRunAtMs: params.job.state.nextRunAtMs,
        deliveryStatus: params.job.state.lastDeliveryStatus,
        deliveryError: params.job.state.lastDeliveryError,
    });
    if (shouldDelete && params.state.store) {
        params.state.store.jobs = params.state.store.jobs.filter((entry) => entry.id !== params.job.id);
        (0, timer_js_1.emit)(params.state, { jobId: params.job.id, action: "removed" });
    }
    (0, jobs_js_1.recomputeNextRunsForMaintenance)(params.state, { recomputeExpired: true });
    await (0, store_js_1.persist)(params.state);
    (0, timer_js_1.armTimer)(params.state);
}
function tryCreateManualTaskRun(params) {
    const runId = createCronTaskRunId(params.job.id, params.startedAt);
    try {
        (0, task_executor_js_1.createRunningTaskRun)({
            runtime: "cron",
            sourceId: params.job.id,
            ownerKey: "",
            scopeKind: "system",
            childSessionKey: params.job.sessionKey,
            agentId: params.job.agentId,
            runId,
            label: params.job.name,
            task: params.job.name || params.job.id,
            deliveryStatus: "not_applicable",
            notifyPolicy: "silent",
            startedAt: params.startedAt,
            lastEventAt: params.startedAt,
        });
        return runId;
    }
    catch (error) {
        params.state.deps.log.warn({ jobId: params.job.id, error }, "cron: failed to create task ledger record");
        return undefined;
    }
}
function tryFinishManualTaskRun(state, params) {
    if (!params.taskRunId) {
        return;
    }
    try {
        if (params.coreResult.status === "ok" || params.coreResult.status === "skipped") {
            (0, task_executor_js_1.completeTaskRunByRunId)({
                runId: params.taskRunId,
                runtime: "cron",
                endedAt: params.endedAt,
                lastEventAt: params.endedAt,
                terminalSummary: params.coreResult.summary ?? undefined,
            });
            return;
        }
        (0, task_executor_js_1.failTaskRunByRunId)({
            runId: params.taskRunId,
            runtime: "cron",
            status: (0, timer_js_1.normalizeCronRunErrorText)(params.coreResult.error) === "cron: job execution timed out"
                ? "timed_out"
                : "failed",
            endedAt: params.endedAt,
            lastEventAt: params.endedAt,
            error: params.coreResult.status === "error"
                ? (0, timer_js_1.normalizeCronRunErrorText)(params.coreResult.error)
                : undefined,
            terminalSummary: params.coreResult.summary ?? undefined,
        });
    }
    catch (error) {
        state.deps.log.warn({ runId: params.taskRunId, jobStatus: params.coreResult.status, error }, "cron: failed to update task ledger record");
    }
}
async function inspectManualRunPreflight(state, id, mode) {
    return await (0, locked_js_1.locked)(state, async () => {
        (0, store_js_1.warnIfDisabled)(state, "run");
        await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
        // Normalize job tick state (clears stale runningAtMs markers) before
        // checking if already running, so a stale marker from a crashed Phase-1
        // persist does not block manual triggers for up to STUCK_RUN_MS (#17554).
        (0, jobs_js_1.recomputeNextRunsForMaintenance)(state);
        const job = (0, jobs_js_1.findJobOrThrow)(state, id);
        try {
            (0, jobs_js_1.assertSupportedJobSpec)(job);
        }
        catch (error) {
            await skipInvalidPersistedManualRun({ state, job, mode, error });
            return { ok: true, ran: false, reason: "invalid-spec" };
        }
        if (typeof job.state.runningAtMs === "number") {
            return { ok: true, ran: false, reason: "already-running" };
        }
        const now = state.deps.nowMs();
        const due = (0, jobs_js_1.isJobDue)(job, now, { forced: mode === "force" });
        if (!due) {
            return { ok: true, ran: false, reason: "not-due" };
        }
        return { ok: true, runnable: true, job, now };
    });
}
async function inspectManualRunDisposition(state, id, mode) {
    const result = await inspectManualRunPreflight(state, id, mode);
    if (!result.ok) {
        return result;
    }
    if ("reason" in result) {
        return result;
    }
    return { ok: true, runnable: true };
}
async function prepareManualRun(state, id, mode) {
    const preflight = await inspectManualRunPreflight(state, id, mode);
    if (!preflight.ok) {
        return preflight;
    }
    if ("reason" in preflight) {
        return {
            ok: true,
            ran: false,
            reason: preflight.reason,
        };
    }
    return await (0, locked_js_1.locked)(state, async () => {
        // Reserve this run under lock, then execute outside lock so read ops
        // (`list`, `status`) stay responsive while the run is in progress.
        const job = (0, jobs_js_1.findJobOrThrow)(state, id);
        if (typeof job.state.runningAtMs === "number") {
            return { ok: true, ran: false, reason: "already-running" };
        }
        job.state.runningAtMs = preflight.now;
        job.state.lastError = undefined;
        // Persist the running marker before releasing lock so timer ticks that
        // force-reload from disk cannot start the same job concurrently.
        await (0, store_js_1.persist)(state);
        (0, timer_js_1.emit)(state, { jobId: job.id, action: "started", runAtMs: preflight.now });
        const taskRunId = tryCreateManualTaskRun({
            state,
            job,
            startedAt: preflight.now,
        });
        const executionJob = JSON.parse(JSON.stringify(job));
        return {
            ok: true,
            ran: true,
            jobId: job.id,
            taskRunId,
            startedAt: preflight.now,
            executionJob,
        };
    });
}
async function finishPreparedManualRun(state, prepared, mode) {
    const executionJob = prepared.executionJob;
    const startedAt = prepared.startedAt;
    const jobId = prepared.jobId;
    const taskRunId = prepared.taskRunId;
    let coreResult;
    try {
        coreResult = await (0, timer_js_1.executeJobCoreWithTimeout)(state, executionJob);
    }
    catch (err) {
        coreResult = { status: "error", error: (0, timer_js_1.normalizeCronRunErrorText)(err) };
    }
    const endedAt = state.deps.nowMs();
    tryFinishManualTaskRun(state, {
        taskRunId,
        coreResult,
        endedAt,
    });
    await (0, locked_js_1.locked)(state, async () => {
        await (0, store_js_1.ensureLoaded)(state, { skipRecompute: true });
        const job = state.store?.jobs.find((entry) => entry.id === jobId);
        if (!job) {
            return;
        }
        const shouldDelete = (0, timer_js_1.applyJobResult)(state, job, {
            status: coreResult.status,
            error: coreResult.error,
            delivered: coreResult.delivered,
            startedAt,
            endedAt,
        }, { preserveSchedule: mode === "force" });
        (0, timer_js_1.emit)(state, {
            jobId: job.id,
            action: "finished",
            status: coreResult.status,
            error: coreResult.error,
            summary: coreResult.summary,
            delivered: coreResult.delivered,
            deliveryStatus: job.state.lastDeliveryStatus,
            deliveryError: job.state.lastDeliveryError,
            sessionId: coreResult.sessionId,
            sessionKey: coreResult.sessionKey,
            runAtMs: startedAt,
            durationMs: job.state.lastDurationMs,
            nextRunAtMs: job.state.nextRunAtMs,
            model: coreResult.model,
            provider: coreResult.provider,
            usage: coreResult.usage,
        });
        if (shouldDelete && state.store) {
            state.store.jobs = state.store.jobs.filter((entry) => entry.id !== job.id);
            (0, timer_js_1.emit)(state, { jobId: job.id, action: "removed" });
        }
        // Manual runs should not advance other due jobs without executing them.
        // Use maintenance-only recompute to repair missing values while
        // preserving existing past-due nextRunAtMs entries for future timer ticks.
        const postRunSnapshot = shouldDelete
            ? null
            : {
                enabled: job.enabled,
                updatedAtMs: job.updatedAtMs,
                state: structuredClone(job.state),
            };
        const postRunRemoved = shouldDelete;
        // Isolated Telegram send can persist target writeback directly to disk.
        // Reload before final persist so manual `cron run` keeps those changes.
        await (0, store_js_1.ensureLoaded)(state, { forceReload: true, skipRecompute: true });
        mergeManualRunSnapshotAfterReload({
            state,
            jobId,
            snapshot: postRunSnapshot,
            removed: postRunRemoved,
        });
        (0, jobs_js_1.recomputeNextRunsForMaintenance)(state, { recomputeExpired: true });
        await (0, store_js_1.persist)(state);
        (0, timer_js_1.armTimer)(state);
    });
}
async function run(state, id, mode) {
    const prepared = await prepareManualRun(state, id, mode);
    if (!prepared.ok || !prepared.ran) {
        return prepared;
    }
    await finishPreparedManualRun(state, prepared, mode);
    return { ok: true, ran: true };
}
async function enqueueRun(state, id, mode) {
    const disposition = await inspectManualRunDisposition(state, id, mode);
    if (!disposition.ok || !("runnable" in disposition && disposition.runnable)) {
        return disposition;
    }
    const runId = `manual:${id}:${state.deps.nowMs()}:${nextManualRunId++}`;
    void (0, command_queue_js_1.enqueueCommandInLane)("cron" /* CommandLane.Cron */, async () => {
        const result = await run(state, id, mode);
        if (result.ok && "ran" in result && !result.ran) {
            state.deps.log.info({ jobId: id, runId, reason: result.reason }, "cron: queued manual run skipped before execution");
        }
        return result;
    }, {
        warnAfterMs: 5000,
        onWait: (waitMs, queuedAhead) => {
            state.deps.log.warn({ jobId: id, runId, waitMs, queuedAhead }, "cron: queued manual run waiting for an execution slot");
        },
    }).catch((err) => {
        state.deps.log.error({ jobId: id, runId, err: String(err) }, "cron: queued manual run background execution failed");
    });
    return { ok: true, enqueued: true, runId };
}
function wakeNow(state, opts) {
    return (0, timer_js_1.wake)(state, opts);
}
