"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCronCreateSchedule = resolveCronCreateSchedule;
exports.resolveCronEditScheduleRequest = resolveCronEditScheduleRequest;
exports.applyExistingCronSchedulePatch = applyExistingCronSchedulePatch;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const shared_js_1 = require("./shared.js");
function resolveCronCreateSchedule(options) {
    const normalized = normalizeScheduleOptions(options);
    const chosen = countChosenSchedules(normalized);
    if (chosen !== 1) {
        throw new Error("Choose exactly one schedule: --at, --every, or --cron");
    }
    const schedule = resolveDirectSchedule(normalized);
    if (!schedule) {
        throw new Error("Choose exactly one schedule: --at, --every, or --cron");
    }
    return schedule;
}
function resolveCronEditScheduleRequest(options) {
    const normalized = normalizeScheduleOptions(options);
    const chosen = countChosenSchedules(normalized);
    if (chosen > 1) {
        throw new Error("Choose at most one schedule change");
    }
    const schedule = resolveDirectSchedule(normalized);
    if (schedule) {
        return { kind: "direct", schedule };
    }
    if (normalized.requestedStaggerMs !== undefined || normalized.tz !== undefined) {
        return {
            kind: "patch-existing-cron",
            tz: normalized.tz,
            staggerMs: normalized.requestedStaggerMs,
        };
    }
    return { kind: "none" };
}
function applyExistingCronSchedulePatch(existingSchedule, request) {
    if (existingSchedule.kind !== "cron") {
        throw new Error("Current job is not a cron schedule; use --cron to convert first");
    }
    return {
        kind: "cron",
        expr: existingSchedule.expr,
        tz: request.tz ?? existingSchedule.tz,
        staggerMs: request.staggerMs !== undefined ? request.staggerMs : existingSchedule.staggerMs,
    };
}
function normalizeScheduleOptions(options) {
    const staggerRaw = (0, string_coerce_js_1.normalizeOptionalString)(options.stagger) ?? "";
    const useExact = Boolean(options.exact);
    if (staggerRaw && useExact) {
        throw new Error("Choose either --stagger or --exact, not both");
    }
    return {
        at: (0, string_coerce_js_1.normalizeOptionalString)(options.at) ?? "",
        every: (0, string_coerce_js_1.normalizeOptionalString)(options.every) ?? "",
        cronExpr: (0, string_coerce_js_1.normalizeOptionalString)(options.cron) ?? "",
        tz: (0, string_coerce_js_1.normalizeOptionalString)(options.tz),
        requestedStaggerMs: (0, shared_js_1.parseCronStaggerMs)({ staggerRaw, useExact }),
    };
}
function countChosenSchedules(options) {
    return [Boolean(options.at), Boolean(options.every), Boolean(options.cronExpr)].filter(Boolean)
        .length;
}
function resolveDirectSchedule(options) {
    if (options.tz && options.every) {
        throw new Error("--tz is only valid with --cron or offset-less --at");
    }
    if (options.requestedStaggerMs !== undefined && (options.at || options.every)) {
        throw new Error("--stagger/--exact are only valid for cron schedules");
    }
    if (options.at) {
        const atIso = (0, shared_js_1.parseAt)(options.at, options.tz);
        if (!atIso) {
            throw new Error("Invalid --at; use ISO time or duration like 20m");
        }
        return { kind: "at", at: atIso };
    }
    if (options.every) {
        const everyMs = (0, shared_js_1.parseDurationMs)(options.every);
        if (!everyMs) {
            throw new Error("Invalid --every; use e.g. 10m, 1h, 1d");
        }
        return { kind: "every", everyMs };
    }
    if (options.cronExpr) {
        return {
            kind: "cron",
            expr: options.cronExpr,
            tz: options.tz,
            staggerMs: options.requestedStaggerMs,
        };
    }
    return undefined;
}
