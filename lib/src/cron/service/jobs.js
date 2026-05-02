"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ERROR_BACKOFF_SCHEDULE_MS = void 0;
exports.hasScheduledNextRunAtMs = hasScheduledNextRunAtMs;
exports.errorBackoffMs = errorBackoffMs;
exports.assertSupportedJobSpec = assertSupportedJobSpec;
exports.findJobOrThrow = findJobOrThrow;
exports.isJobEnabled = isJobEnabled;
exports.computeJobNextRunAtMs = computeJobNextRunAtMs;
exports.computeJobPreviousRunAtMs = computeJobPreviousRunAtMs;
exports.recordScheduleComputeError = recordScheduleComputeError;
exports.recomputeNextRuns = recomputeNextRuns;
exports.recomputeNextRunsForMaintenance = recomputeNextRunsForMaintenance;
exports.nextWakeAtMs = nextWakeAtMs;
exports.createJob = createJob;
exports.applyJobPatch = applyJobPatch;
exports.isJobDue = isJobDue;
exports.resolveJobPayloadTextForMain = resolveJobPayloadTextForMain;
const node_crypto_1 = __importDefault(require("node:crypto"));
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const parse_js_1 = require("../parse.js");
const schedule_js_1 = require("../schedule.js");
const session_target_js_1 = require("../session-target.js");
const stagger_js_1 = require("../stagger.js");
const webhook_url_js_1 = require("../webhook-url.js");
const initial_delivery_js_1 = require("./initial-delivery.js");
const normalize_js_1 = require("./normalize.js");
const STUCK_RUN_MS = 2 * 60 * 60 * 1000;
const STAGGER_OFFSET_CACHE_MAX = 4096;
const staggerOffsetCache = new Map();
exports.DEFAULT_ERROR_BACKOFF_SCHEDULE_MS = [
    30000,
    60000,
    5 * 60000,
    15 * 60000,
    60 * 60000,
];
function isFiniteTimestamp(value) {
    return typeof value === "number" && Number.isFinite(value);
}
function hasScheduledNextRunAtMs(value) {
    return isFiniteTimestamp(value) && value > 0;
}
function errorBackoffMs(consecutiveErrors, scheduleMs = exports.DEFAULT_ERROR_BACKOFF_SCHEDULE_MS) {
    const idx = Math.min(consecutiveErrors - 1, scheduleMs.length - 1);
    return scheduleMs[Math.max(0, idx)] ?? exports.DEFAULT_ERROR_BACKOFF_SCHEDULE_MS[0];
}
function resolveStableCronOffsetMs(jobId, staggerMs) {
    if (staggerMs <= 1) {
        return 0;
    }
    const cacheKey = `${staggerMs}:${jobId}`;
    const cached = staggerOffsetCache.get(cacheKey);
    if (cached !== undefined) {
        return cached;
    }
    const digest = node_crypto_1.default.createHash("sha256").update(jobId).digest();
    const offset = digest.readUInt32BE(0) % staggerMs;
    if (staggerOffsetCache.size >= STAGGER_OFFSET_CACHE_MAX) {
        const first = staggerOffsetCache.keys().next();
        if (!first.done) {
            staggerOffsetCache.delete(first.value);
        }
    }
    staggerOffsetCache.set(cacheKey, offset);
    return offset;
}
function computeStaggeredCronNextRunAtMs(job, nowMs) {
    if (job.schedule.kind !== "cron") {
        return (0, schedule_js_1.computeNextRunAtMs)(job.schedule, nowMs);
    }
    const staggerMs = (0, stagger_js_1.resolveCronStaggerMs)(job.schedule);
    const offsetMs = resolveStableCronOffsetMs(job.id, staggerMs);
    if (offsetMs <= 0) {
        return (0, schedule_js_1.computeNextRunAtMs)(job.schedule, nowMs);
    }
    // Shift the schedule cursor backwards by the per-job offset so we can still
    // target the current schedule window if its staggered slot has not passed yet.
    let cursorMs = Math.max(0, nowMs - offsetMs);
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const baseNext = (0, schedule_js_1.computeNextRunAtMs)(job.schedule, cursorMs);
        if (baseNext === undefined) {
            return undefined;
        }
        const shifted = baseNext + offsetMs;
        if (shifted > nowMs) {
            return shifted;
        }
        cursorMs = Math.max(cursorMs + 1, baseNext + 1000);
    }
    return undefined;
}
function computeStaggeredCronPreviousRunAtMs(job, nowMs) {
    if (job.schedule.kind !== "cron") {
        return undefined;
    }
    const staggerMs = (0, stagger_js_1.resolveCronStaggerMs)(job.schedule);
    const offsetMs = resolveStableCronOffsetMs(job.id, staggerMs);
    if (offsetMs <= 0) {
        return (0, schedule_js_1.computePreviousRunAtMs)(job.schedule, nowMs);
    }
    // Shift the cursor backwards by the same per-job offset used for next-run
    // math so previous-run lookup matches the effective staggered schedule.
    let cursorMs = Math.max(0, nowMs - offsetMs);
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const basePrevious = (0, schedule_js_1.computePreviousRunAtMs)(job.schedule, cursorMs);
        if (basePrevious === undefined) {
            return undefined;
        }
        const shifted = basePrevious + offsetMs;
        if (shifted <= nowMs) {
            return shifted;
        }
        cursorMs = Math.max(0, basePrevious - 1000);
    }
    return undefined;
}
function resolveEveryAnchorMs(params) {
    const coerced = (0, schedule_js_1.coerceFiniteScheduleNumber)(params.schedule.anchorMs);
    if (coerced !== undefined) {
        return Math.max(0, Math.floor(coerced));
    }
    if (isFiniteTimestamp(params.fallbackAnchorMs)) {
        return Math.max(0, Math.floor(params.fallbackAnchorMs));
    }
    return 0;
}
function assertSupportedJobSpec(job) {
    const isIsolatedLike = job.sessionTarget === "isolated" ||
        job.sessionTarget === "current" ||
        job.sessionTarget.startsWith("session:");
    if (job.sessionTarget.startsWith("session:")) {
        (0, session_target_js_1.assertSafeCronSessionTargetId)(job.sessionTarget.slice(8));
    }
    if (job.sessionTarget === "main" && job.payload.kind !== "systemEvent") {
        throw new Error('main cron jobs require payload.kind="systemEvent"');
    }
    if (isIsolatedLike && job.payload.kind !== "agentTurn") {
        throw new Error('isolated/current/session cron jobs require payload.kind="agentTurn"');
    }
}
function assertMainSessionAgentId(job, defaultAgentId) {
    if (job.sessionTarget !== "main") {
        return;
    }
    if (!job.agentId) {
        return;
    }
    const normalized = (0, session_key_js_1.normalizeAgentId)(job.agentId);
    const normalizedDefault = (0, session_key_js_1.normalizeAgentId)(defaultAgentId);
    if (normalized !== normalizedDefault) {
        throw new Error(`cron: sessionTarget "main" is only valid for the default agent. Use sessionTarget "isolated" with payload.kind "agentTurn" for non-default agents (agentId: ${job.agentId})`);
    }
}
function assertDeliverySupport(job) {
    // No delivery object or mode is "none" -- nothing to validate.
    if (!job.delivery || job.delivery.mode === "none") {
        return;
    }
    // Webhook delivery is allowed for any session target
    if (job.delivery.mode === "webhook") {
        const target = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(job.delivery.to);
        if (!target) {
            throw new Error("cron webhook delivery requires delivery.to to be a valid http(s) URL");
        }
        job.delivery.to = target;
        return;
    }
    const isIsolatedLike = job.sessionTarget === "isolated" ||
        job.sessionTarget === "current" ||
        job.sessionTarget.startsWith("session:");
    if (!isIsolatedLike) {
        throw new Error('cron channel delivery config is only supported for sessionTarget="isolated"');
    }
}
function assertFailureDestinationSupport(job) {
    const failureDestination = job.delivery?.failureDestination;
    if (!failureDestination) {
        return;
    }
    if (job.sessionTarget === "main" && job.delivery?.mode !== "webhook") {
        throw new Error('cron delivery.failureDestination is only supported for sessionTarget="isolated" unless delivery.mode="webhook"');
    }
    if (failureDestination.mode === "webhook") {
        const target = (0, webhook_url_js_1.normalizeHttpWebhookUrl)(failureDestination.to);
        if (!target) {
            throw new Error("cron failure destination webhook requires delivery.failureDestination.to to be a valid http(s) URL");
        }
        failureDestination.to = target;
    }
}
function findJobOrThrow(state, id) {
    const job = state.store?.jobs.find((j) => j.id === id);
    if (!job) {
        throw new Error(`unknown cron job id: ${id}`);
    }
    return job;
}
function isJobEnabled(job) {
    return job.enabled ?? true;
}
function computeJobNextRunAtMs(job, nowMs) {
    if (!isJobEnabled(job)) {
        return undefined;
    }
    if (job.schedule.kind === "every") {
        const everyMsRaw = (0, schedule_js_1.coerceFiniteScheduleNumber)(job.schedule.everyMs);
        if (everyMsRaw === undefined) {
            return undefined;
        }
        const everyMs = Math.max(1, Math.floor(everyMsRaw));
        const lastRunAtMs = job.state.lastRunAtMs;
        if (typeof lastRunAtMs === "number" && Number.isFinite(lastRunAtMs)) {
            const nextFromLastRun = Math.floor(lastRunAtMs) + everyMs;
            if (nextFromLastRun > nowMs) {
                return nextFromLastRun;
            }
        }
        const fallbackAnchorMs = isFiniteTimestamp(job.createdAtMs) ? job.createdAtMs : nowMs;
        const anchorMs = resolveEveryAnchorMs({
            schedule: job.schedule,
            fallbackAnchorMs,
        });
        const next = (0, schedule_js_1.computeNextRunAtMs)({ ...job.schedule, everyMs, anchorMs }, nowMs);
        return isFiniteTimestamp(next) ? next : undefined;
    }
    if (job.schedule.kind === "at") {
        // Handle both canonical `at` (string) and legacy `atMs` (number) fields.
        // The store migration should convert atMs→at, but be defensive in case
        // the migration hasn't run yet or was bypassed.
        const schedule = job.schedule;
        const atMs = typeof schedule.atMs === "number" && Number.isFinite(schedule.atMs) && schedule.atMs > 0
            ? schedule.atMs
            : typeof schedule.atMs === "string"
                ? (0, parse_js_1.parseAbsoluteTimeMs)(schedule.atMs)
                : typeof schedule.at === "string"
                    ? (0, parse_js_1.parseAbsoluteTimeMs)(schedule.at)
                    : null;
        // One-shot jobs stay due until they successfully finish, but if the
        // schedule was updated to a time after the last run, re-arm the job.
        if (job.state.lastStatus === "ok" && job.state.lastRunAtMs) {
            if (atMs !== null && Number.isFinite(atMs) && atMs > job.state.lastRunAtMs) {
                return atMs;
            }
            return undefined;
        }
        return atMs !== null && Number.isFinite(atMs) ? atMs : undefined;
    }
    const next = computeStaggeredCronNextRunAtMs(job, nowMs);
    if (next === undefined && job.schedule.kind === "cron") {
        const nextSecondMs = Math.floor(nowMs / 1000) * 1000 + 1000;
        return computeStaggeredCronNextRunAtMs(job, nextSecondMs);
    }
    return isFiniteTimestamp(next) ? next : undefined;
}
function computeJobPreviousRunAtMs(job, nowMs) {
    if (!isJobEnabled(job) || job.schedule.kind !== "cron") {
        return undefined;
    }
    const previous = computeStaggeredCronPreviousRunAtMs(job, nowMs);
    return isFiniteTimestamp(previous) ? previous : undefined;
}
/** Maximum consecutive schedule errors before auto-disabling a job. */
const MAX_SCHEDULE_ERRORS = 3;
function recordScheduleComputeError(params) {
    const { state, job, err } = params;
    const errorCount = (job.state.scheduleErrorCount ?? 0) + 1;
    const errText = String(err);
    job.state.scheduleErrorCount = errorCount;
    job.state.nextRunAtMs = undefined;
    job.state.lastError = `schedule error: ${errText}`;
    if (errorCount >= MAX_SCHEDULE_ERRORS) {
        job.enabled = false;
        state.deps.log.error({ jobId: job.id, name: job.name, errorCount, err: errText }, "cron: auto-disabled job after repeated schedule errors");
        // Notify the user so the auto-disable is not silent (#28861).
        const notifyText = `⚠️ Cron job "${job.name}" has been auto-disabled after ${errorCount} consecutive schedule errors. Last error: ${errText}`;
        state.deps.enqueueSystemEvent(notifyText, {
            agentId: job.agentId,
            sessionKey: job.sessionKey,
            contextKey: `cron:${job.id}:auto-disabled`,
        });
        state.deps.requestHeartbeatNow({
            reason: `cron:${job.id}:auto-disabled`,
            agentId: job.agentId,
            sessionKey: job.sessionKey,
        });
    }
    else {
        state.deps.log.warn({ jobId: job.id, name: job.name, errorCount, err: errText }, "cron: failed to compute next run for job (skipping)");
    }
    return true;
}
function normalizeJobTickState(params) {
    const { state, job, nowMs } = params;
    let changed = false;
    if (!job.state) {
        job.state = {};
        changed = true;
    }
    if (job.schedule.kind === "every") {
        const normalizedAnchorMs = resolveEveryAnchorMs({
            schedule: job.schedule,
            fallbackAnchorMs: isFiniteTimestamp(job.createdAtMs) ? job.createdAtMs : nowMs,
        });
        if (job.schedule.anchorMs !== normalizedAnchorMs) {
            job.schedule = {
                ...job.schedule,
                anchorMs: normalizedAnchorMs,
            };
            changed = true;
        }
    }
    if (!isJobEnabled(job)) {
        if (job.state.nextRunAtMs !== undefined) {
            job.state.nextRunAtMs = undefined;
            changed = true;
        }
        if (job.state.runningAtMs !== undefined) {
            job.state.runningAtMs = undefined;
            changed = true;
        }
        return { changed, skip: true };
    }
    if (!hasScheduledNextRunAtMs(job.state.nextRunAtMs) && job.state.nextRunAtMs !== undefined) {
        job.state.nextRunAtMs = undefined;
        changed = true;
    }
    const runningAt = job.state.runningAtMs;
    if (typeof runningAt === "number" && nowMs - runningAt > STUCK_RUN_MS) {
        state.deps.log.warn({ jobId: job.id, runningAtMs: runningAt }, "cron: clearing stuck running marker");
        job.state.runningAtMs = undefined;
        changed = true;
    }
    return { changed, skip: false };
}
function walkSchedulableJobs(state, fn, nowMs = state.deps.nowMs()) {
    if (!state.store) {
        return false;
    }
    let changed = false;
    for (const job of state.store.jobs) {
        const tick = normalizeJobTickState({ state, job, nowMs });
        if (tick.changed) {
            changed = true;
        }
        if (tick.skip) {
            continue;
        }
        if (fn({ job, nowMs })) {
            changed = true;
        }
    }
    return changed;
}
function recomputeJobNextRunAtMs(params) {
    let changed = false;
    try {
        let newNext = computeJobNextRunAtMs(params.job, params.nowMs);
        if (params.job.schedule.kind !== "at" &&
            params.job.state.lastStatus === "error" &&
            isFiniteTimestamp(params.job.state.lastRunAtMs)) {
            const consecutiveErrorsRaw = params.job.state.consecutiveErrors;
            const consecutiveErrors = typeof consecutiveErrorsRaw === "number" && Number.isFinite(consecutiveErrorsRaw)
                ? Math.max(1, Math.floor(consecutiveErrorsRaw))
                : 1;
            const backoffFloor = params.job.state.lastRunAtMs +
                errorBackoffMs(consecutiveErrors, params.state.deps.cronConfig?.retry?.backoffMs ?? exports.DEFAULT_ERROR_BACKOFF_SCHEDULE_MS);
            if (newNext !== undefined) {
                newNext = Math.max(newNext, backoffFloor);
            }
        }
        if (params.job.state.nextRunAtMs !== newNext) {
            params.job.state.nextRunAtMs = newNext;
            changed = true;
        }
        // Clear schedule error count on successful computation.
        if (params.job.state.scheduleErrorCount) {
            params.job.state.scheduleErrorCount = undefined;
            changed = true;
        }
    }
    catch (err) {
        if (recordScheduleComputeError({ state: params.state, job: params.job, err })) {
            changed = true;
        }
    }
    return changed;
}
function recomputeNextRuns(state) {
    return walkSchedulableJobs(state, ({ job, nowMs: now }) => {
        let changed = false;
        // Only recompute if nextRunAtMs is missing or already past-due.
        // Preserving a still-future nextRunAtMs avoids accidentally advancing
        // a job that hasn't fired yet (e.g. during restart recovery).
        const nextRun = job.state.nextRunAtMs;
        const isDueOrMissing = !hasScheduledNextRunAtMs(nextRun) || now >= nextRun;
        if (isDueOrMissing) {
            if (recomputeJobNextRunAtMs({ state, job, nowMs: now })) {
                changed = true;
            }
        }
        return changed;
    });
}
/**
 * Maintenance-only version of recomputeNextRuns that handles disabled jobs
 * and stuck markers, but does NOT recompute nextRunAtMs for enabled jobs
 * with existing values. Used during timer ticks when no due jobs were found
 * to prevent silently advancing past-due nextRunAtMs values without execution
 * (see #13992).
 */
function recomputeNextRunsForMaintenance(state, opts) {
    const recomputeExpired = opts?.recomputeExpired ?? false;
    return walkSchedulableJobs(state, ({ job, nowMs: now }) => {
        let changed = false;
        if (!hasScheduledNextRunAtMs(job.state.nextRunAtMs)) {
            if (recomputeJobNextRunAtMs({ state, job, nowMs: now })) {
                changed = true;
            }
        }
        else if (recomputeExpired &&
            now >= job.state.nextRunAtMs &&
            typeof job.state.runningAtMs !== "number") {
            // Only advance when the expired slot was already executed.
            // If not, preserve the past-due value so the job can still run.
            const lastRun = job.state.lastRunAtMs;
            const alreadyExecutedSlot = isFiniteTimestamp(lastRun) && lastRun >= job.state.nextRunAtMs;
            if (alreadyExecutedSlot) {
                if (recomputeJobNextRunAtMs({ state, job, nowMs: now })) {
                    changed = true;
                }
            }
        }
        return changed;
    }, opts?.nowMs);
}
function nextWakeAtMs(state) {
    const jobs = state.store?.jobs ?? [];
    const enabled = jobs.filter((j) => j.enabled && hasScheduledNextRunAtMs(j.state.nextRunAtMs));
    if (enabled.length === 0) {
        return undefined;
    }
    const first = enabled[0]?.state.nextRunAtMs;
    if (!hasScheduledNextRunAtMs(first)) {
        return undefined;
    }
    return enabled.reduce((min, j) => {
        const next = j.state.nextRunAtMs;
        return hasScheduledNextRunAtMs(next) ? Math.min(min, next) : min;
    }, first);
}
function createJob(state, input) {
    const now = state.deps.nowMs();
    const id = node_crypto_1.default.randomUUID();
    const schedule = input.schedule.kind === "every"
        ? {
            ...input.schedule,
            anchorMs: resolveEveryAnchorMs({
                schedule: input.schedule,
                fallbackAnchorMs: now,
            }),
        }
        : input.schedule.kind === "cron"
            ? (() => {
                const explicitStaggerMs = (0, stagger_js_1.normalizeCronStaggerMs)(input.schedule.staggerMs);
                if (explicitStaggerMs !== undefined) {
                    return { ...input.schedule, staggerMs: explicitStaggerMs };
                }
                const defaultStaggerMs = (0, stagger_js_1.resolveDefaultCronStaggerMs)(input.schedule.expr);
                return defaultStaggerMs !== undefined
                    ? { ...input.schedule, staggerMs: defaultStaggerMs }
                    : input.schedule;
            })()
            : input.schedule;
    const deleteAfterRun = typeof input.deleteAfterRun === "boolean"
        ? input.deleteAfterRun
        : schedule.kind === "at"
            ? true
            : undefined;
    const enabled = typeof input.enabled === "boolean" ? input.enabled : true;
    const job = {
        id,
        agentId: (0, normalize_js_1.normalizeOptionalAgentId)(input.agentId),
        sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(input.sessionKey),
        name: (0, normalize_js_1.normalizeRequiredName)(input.name),
        description: (0, string_coerce_js_1.normalizeOptionalString)(input.description),
        enabled,
        deleteAfterRun,
        createdAtMs: now,
        updatedAtMs: now,
        schedule,
        sessionTarget: input.sessionTarget,
        wakeMode: input.wakeMode,
        payload: input.payload,
        delivery: (0, initial_delivery_js_1.resolveInitialCronDelivery)(input),
        failureAlert: input.failureAlert,
        state: {
            ...input.state,
        },
    };
    assertSupportedJobSpec(job);
    assertMainSessionAgentId(job, state.deps.defaultAgentId);
    assertDeliverySupport(job);
    assertFailureDestinationSupport(job);
    job.state.nextRunAtMs = computeJobNextRunAtMs(job, now);
    return job;
}
function applyJobPatch(job, patch, opts) {
    if ("name" in patch) {
        job.name = (0, normalize_js_1.normalizeRequiredName)(patch.name);
    }
    if ("description" in patch) {
        job.description = (0, string_coerce_js_1.normalizeOptionalString)(patch.description);
    }
    if (typeof patch.enabled === "boolean") {
        job.enabled = patch.enabled;
    }
    if (typeof patch.deleteAfterRun === "boolean") {
        job.deleteAfterRun = patch.deleteAfterRun;
    }
    if (patch.schedule) {
        if (patch.schedule.kind === "cron") {
            const explicitStaggerMs = (0, stagger_js_1.normalizeCronStaggerMs)(patch.schedule.staggerMs);
            if (explicitStaggerMs !== undefined) {
                job.schedule = { ...patch.schedule, staggerMs: explicitStaggerMs };
            }
            else if (job.schedule.kind === "cron") {
                job.schedule = { ...patch.schedule, staggerMs: job.schedule.staggerMs };
            }
            else {
                const defaultStaggerMs = (0, stagger_js_1.resolveDefaultCronStaggerMs)(patch.schedule.expr);
                job.schedule =
                    defaultStaggerMs !== undefined
                        ? { ...patch.schedule, staggerMs: defaultStaggerMs }
                        : patch.schedule;
            }
        }
        else {
            job.schedule = patch.schedule;
        }
    }
    if (patch.sessionTarget) {
        job.sessionTarget = patch.sessionTarget;
    }
    if (patch.wakeMode) {
        job.wakeMode = patch.wakeMode;
    }
    if (patch.payload) {
        job.payload = mergeCronPayload(job.payload, patch.payload);
    }
    if (patch.delivery) {
        job.delivery = mergeCronDelivery(job.delivery, patch.delivery);
    }
    if ("failureAlert" in patch) {
        job.failureAlert = mergeCronFailureAlert(job.failureAlert, patch.failureAlert);
    }
    if (job.sessionTarget === "main" &&
        job.delivery?.mode !== "webhook" &&
        job.delivery?.failureDestination) {
        throw new Error('cron delivery.failureDestination is only supported for sessionTarget="isolated" unless delivery.mode="webhook"');
    }
    if (job.sessionTarget === "main" && job.delivery?.mode !== "webhook") {
        job.delivery = undefined;
    }
    if (patch.state) {
        job.state = { ...job.state, ...patch.state };
    }
    if ("agentId" in patch) {
        job.agentId = (0, normalize_js_1.normalizeOptionalAgentId)(patch.agentId);
    }
    if ("sessionKey" in patch) {
        job.sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(patch.sessionKey);
    }
    assertSupportedJobSpec(job);
    assertMainSessionAgentId(job, opts?.defaultAgentId);
    assertDeliverySupport(job);
    assertFailureDestinationSupport(job);
}
function mergeCronPayload(existing, patch) {
    if (patch.kind !== existing.kind) {
        return buildPayloadFromPatch(patch);
    }
    if (patch.kind === "systemEvent") {
        if (existing.kind !== "systemEvent") {
            return buildPayloadFromPatch(patch);
        }
        const text = typeof patch.text === "string" ? patch.text : existing.text;
        return { kind: "systemEvent", text };
    }
    if (existing.kind !== "agentTurn") {
        return buildPayloadFromPatch(patch);
    }
    const next = { ...existing };
    if (typeof patch.message === "string") {
        next.message = patch.message;
    }
    if (typeof patch.model === "string") {
        next.model = patch.model;
    }
    if (Array.isArray(patch.fallbacks)) {
        next.fallbacks = patch.fallbacks;
    }
    if (Array.isArray(patch.toolsAllow)) {
        next.toolsAllow = patch.toolsAllow;
    }
    else if (patch.toolsAllow === null) {
        delete next.toolsAllow;
    }
    if (typeof patch.thinking === "string") {
        next.thinking = patch.thinking;
    }
    if (typeof patch.timeoutSeconds === "number") {
        next.timeoutSeconds = patch.timeoutSeconds;
    }
    if (typeof patch.lightContext === "boolean") {
        next.lightContext = patch.lightContext;
    }
    if (typeof patch.allowUnsafeExternalContent === "boolean") {
        next.allowUnsafeExternalContent = patch.allowUnsafeExternalContent;
    }
    return next;
}
function buildPayloadFromPatch(patch) {
    if (patch.kind === "systemEvent") {
        if (typeof patch.text !== "string" || patch.text.length === 0) {
            throw new Error('cron.update payload.kind="systemEvent" requires text');
        }
        return { kind: "systemEvent", text: patch.text };
    }
    if (typeof patch.message !== "string" || patch.message.length === 0) {
        throw new Error('cron.update payload.kind="agentTurn" requires message');
    }
    return {
        kind: "agentTurn",
        message: patch.message,
        model: patch.model,
        fallbacks: patch.fallbacks,
        toolsAllow: Array.isArray(patch.toolsAllow) ? patch.toolsAllow : undefined,
        thinking: patch.thinking,
        timeoutSeconds: patch.timeoutSeconds,
        lightContext: patch.lightContext,
        allowUnsafeExternalContent: patch.allowUnsafeExternalContent,
    };
}
function mergeCronDelivery(existing, patch) {
    const next = {
        mode: existing?.mode ?? "none",
        channel: existing?.channel,
        to: existing?.to,
        threadId: existing?.threadId,
        accountId: existing?.accountId,
        bestEffort: existing?.bestEffort,
        failureDestination: existing?.failureDestination,
    };
    if (typeof patch.mode === "string") {
        next.mode = patch.mode === "deliver" ? "announce" : patch.mode;
    }
    if ("channel" in patch) {
        next.channel = (0, string_coerce_js_1.normalizeOptionalString)(patch.channel);
    }
    if ("to" in patch) {
        next.to = (0, string_coerce_js_1.normalizeOptionalString)(patch.to);
    }
    if ("threadId" in patch) {
        next.threadId = (0, string_coerce_js_1.normalizeOptionalThreadValue)(patch.threadId);
    }
    if ("accountId" in patch) {
        next.accountId = (0, string_coerce_js_1.normalizeOptionalString)(patch.accountId);
    }
    if (typeof patch.bestEffort === "boolean") {
        next.bestEffort = patch.bestEffort;
    }
    if ("failureDestination" in patch) {
        if (patch.failureDestination === undefined) {
            next.failureDestination = undefined;
        }
        else {
            const existingFd = next.failureDestination;
            const patchFd = patch.failureDestination;
            const nextFd = {
                channel: existingFd?.channel,
                to: existingFd?.to,
                accountId: existingFd?.accountId,
                mode: existingFd?.mode,
            };
            if (patchFd) {
                if ("channel" in patchFd) {
                    const channel = (0, string_coerce_js_1.normalizeOptionalString)(patchFd.channel) ?? "";
                    nextFd.channel = channel ? channel : undefined;
                }
                if ("to" in patchFd) {
                    const to = (0, string_coerce_js_1.normalizeOptionalString)(patchFd.to) ?? "";
                    nextFd.to = to ? to : undefined;
                }
                if ("accountId" in patchFd) {
                    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(patchFd.accountId) ?? "";
                    nextFd.accountId = accountId ? accountId : undefined;
                }
                if ("mode" in patchFd) {
                    const mode = (0, string_coerce_js_1.normalizeOptionalString)(patchFd.mode) ?? "";
                    nextFd.mode = mode === "announce" || mode === "webhook" ? mode : undefined;
                }
            }
            next.failureDestination = nextFd;
        }
    }
    return next;
}
function mergeCronFailureAlert(existing, patch) {
    if (patch === false) {
        return false;
    }
    if (patch === undefined) {
        return existing;
    }
    const base = existing === false || existing === undefined ? {} : existing;
    const next = { ...base };
    if ("after" in patch) {
        const after = typeof patch.after === "number" && Number.isFinite(patch.after) ? patch.after : 0;
        next.after = after > 0 ? Math.floor(after) : undefined;
    }
    if ("channel" in patch) {
        next.channel = (0, string_coerce_js_1.normalizeOptionalString)(patch.channel);
    }
    if ("to" in patch) {
        next.to = (0, string_coerce_js_1.normalizeOptionalString)(patch.to);
    }
    if ("cooldownMs" in patch) {
        const cooldownMs = typeof patch.cooldownMs === "number" && Number.isFinite(patch.cooldownMs)
            ? patch.cooldownMs
            : -1;
        next.cooldownMs = cooldownMs >= 0 ? Math.floor(cooldownMs) : undefined;
    }
    if ("mode" in patch) {
        const mode = (0, string_coerce_js_1.normalizeOptionalString)(patch.mode) ?? "";
        next.mode = mode === "announce" || mode === "webhook" ? mode : undefined;
    }
    if ("accountId" in patch) {
        const accountId = (0, string_coerce_js_1.normalizeOptionalString)(patch.accountId) ?? "";
        next.accountId = accountId ? accountId : undefined;
    }
    return next;
}
function isJobDue(job, nowMs, opts) {
    if (!job.state) {
        job.state = {};
    }
    if (typeof job.state.runningAtMs === "number") {
        return false;
    }
    if (opts.forced) {
        return true;
    }
    return (isJobEnabled(job) &&
        hasScheduledNextRunAtMs(job.state.nextRunAtMs) &&
        nowMs >= job.state.nextRunAtMs);
}
function resolveJobPayloadTextForMain(job) {
    if (job.payload.kind !== "systemEvent") {
        return undefined;
    }
    const text = (0, normalize_js_1.normalizePayloadToSystemText)(job.payload);
    return text.trim() ? text : undefined;
}
