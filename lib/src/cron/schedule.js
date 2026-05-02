"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.coerceFiniteScheduleNumber = coerceFiniteScheduleNumber;
exports.computeNextRunAtMs = computeNextRunAtMs;
exports.computePreviousRunAtMs = computePreviousRunAtMs;
exports.clearCronScheduleCacheForTest = clearCronScheduleCacheForTest;
exports.getCronScheduleCacheSizeForTest = getCronScheduleCacheSizeForTest;
const croner_1 = require("croner");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const parse_js_1 = require("./parse.js");
const CRON_EVAL_CACHE_MAX = 512;
const cronEvalCache = new Map();
function resolveCronTimezone(tz) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(tz) ?? "";
    if (trimmed) {
        return trimmed;
    }
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
function resolveCachedCron(expr, timezone) {
    const key = `${timezone}\u0000${expr}`;
    const cached = cronEvalCache.get(key);
    if (cached) {
        return cached;
    }
    if (cronEvalCache.size >= CRON_EVAL_CACHE_MAX) {
        const oldest = cronEvalCache.keys().next().value;
        if (oldest) {
            cronEvalCache.delete(oldest);
        }
    }
    const next = new croner_1.Cron(expr, { timezone, catch: false });
    cronEvalCache.set(key, next);
    return next;
}
function resolveCronFromSchedule(schedule) {
    const exprSource = typeof schedule.expr === "string" ? schedule.expr : schedule.cron;
    if (typeof exprSource !== "string") {
        throw new Error("invalid cron schedule: expr is required");
    }
    const expr = exprSource.trim();
    if (!expr) {
        return undefined;
    }
    return resolveCachedCron(expr, resolveCronTimezone(schedule.tz));
}
function coerceFiniteScheduleNumber(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) {
            return undefined;
        }
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : undefined;
    }
    return undefined;
}
function computeNextRunAtMs(schedule, nowMs) {
    if (schedule.kind === "at") {
        // Handle both canonical `at` (string) and legacy `atMs` (number) fields.
        // The store migration should convert atMs→at, but be defensive in case
        // the migration hasn't run yet or was bypassed.
        const sched = schedule;
        const atMs = typeof sched.atMs === "number" && Number.isFinite(sched.atMs) && sched.atMs > 0
            ? sched.atMs
            : typeof sched.atMs === "string"
                ? (0, parse_js_1.parseAbsoluteTimeMs)(sched.atMs)
                : typeof sched.at === "string"
                    ? (0, parse_js_1.parseAbsoluteTimeMs)(sched.at)
                    : null;
        if (atMs === null) {
            return undefined;
        }
        return atMs > nowMs ? atMs : undefined;
    }
    if (schedule.kind === "every") {
        const everyMsRaw = coerceFiniteScheduleNumber(schedule.everyMs);
        if (everyMsRaw === undefined) {
            return undefined;
        }
        const everyMs = Math.max(1, Math.floor(everyMsRaw));
        const anchorRaw = coerceFiniteScheduleNumber(schedule.anchorMs);
        const anchor = Math.max(0, Math.floor(anchorRaw ?? nowMs));
        if (nowMs < anchor) {
            return anchor;
        }
        const elapsed = nowMs - anchor;
        const steps = Math.max(1, Math.floor((elapsed + everyMs - 1) / everyMs));
        return anchor + steps * everyMs;
    }
    const cron = resolveCronFromSchedule(schedule);
    if (!cron) {
        return undefined;
    }
    let next = cron.nextRun(new Date(nowMs));
    if (!next) {
        return undefined;
    }
    let nextMs = next.getTime();
    if (!Number.isFinite(nextMs)) {
        return undefined;
    }
    // Workaround for croner year-rollback bug: some timezone/date combinations
    // (e.g. Asia/Shanghai) cause nextRun to return a timestamp in a past year.
    // Retry from a later reference point when the returned time is not in the
    // future.
    if (nextMs <= nowMs) {
        const nextSecondMs = Math.floor(nowMs / 1000) * 1000 + 1000;
        const retry = cron.nextRun(new Date(nextSecondMs));
        if (retry) {
            const retryMs = retry.getTime();
            if (Number.isFinite(retryMs) && retryMs > nowMs) {
                return retryMs;
            }
        }
        // Still in the past — try from start of tomorrow (UTC) as a broader reset.
        const tomorrowMs = new Date(nowMs).setUTCHours(24, 0, 0, 0);
        const retry2 = cron.nextRun(new Date(tomorrowMs));
        if (retry2) {
            const retry2Ms = retry2.getTime();
            if (Number.isFinite(retry2Ms) && retry2Ms > nowMs) {
                return retry2Ms;
            }
        }
        return undefined;
    }
    return nextMs;
}
function computePreviousRunAtMs(schedule, nowMs) {
    if (schedule.kind !== "cron") {
        return undefined;
    }
    const cron = resolveCronFromSchedule(schedule);
    if (!cron) {
        return undefined;
    }
    const previousRuns = cron.previousRuns(1, new Date(nowMs));
    const previous = previousRuns[0];
    if (!previous) {
        return undefined;
    }
    const previousMs = previous.getTime();
    if (!Number.isFinite(previousMs)) {
        return undefined;
    }
    if (previousMs >= nowMs) {
        return undefined;
    }
    return previousMs;
}
function clearCronScheduleCacheForTest() {
    cronEvalCache.clear();
}
function getCronScheduleCacheSizeForTest() {
    return cronEvalCache.size;
}
