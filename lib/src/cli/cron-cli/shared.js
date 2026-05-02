"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCronChannelOptions = void 0;
exports.printCronJson = printCronJson;
exports.handleCronCliError = handleCronCliError;
exports.warnIfCronSchedulerDisabled = warnIfCronSchedulerDisabled;
exports.parseDurationMs = parseDurationMs;
exports.parseCronStaggerMs = parseCronStaggerMs;
exports.parseAt = parseAt;
exports.printCronList = printCronList;
const index_js_1 = require("../../channels/plugins/index.js");
const parse_js_1 = require("../../cron/parse.js");
const stagger_js_1 = require("../../cron/stagger.js");
const globals_js_1 = require("../../globals.js");
const format_duration_ts_1 = require("../../infra/format-time/format-duration.ts");
const parse_offsetless_zoned_datetime_js_1 = require("../../infra/format-time/parse-offsetless-zoned-datetime.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const theme_js_1 = require("../../terminal/theme.js");
const gateway_rpc_js_1 = require("../gateway-rpc.js");
const getCronChannelOptions = () => {
    // Keep help truthful even before the plugin registry is bootstrapped.
    const pluginIds = (0, index_js_1.listChannelPlugins)()
        .map((plugin) => plugin.id)
        .filter(Boolean);
    return pluginIds.length > 0 ? ["last", ...pluginIds].join("|") : "last|<channel-id>";
};
exports.getCronChannelOptions = getCronChannelOptions;
function printCronJson(value) {
    runtime_js_1.defaultRuntime.writeJson(value);
}
function handleCronCliError(err) {
    runtime_js_1.defaultRuntime.error((0, globals_js_1.danger)(String(err)));
    runtime_js_1.defaultRuntime.exit(1);
}
async function warnIfCronSchedulerDisabled(opts) {
    try {
        const res = (await (0, gateway_rpc_js_1.callGatewayFromCli)("cron.status", opts, {}));
        if (res?.enabled === true) {
            return;
        }
        const store = typeof res?.storePath === "string" ? res.storePath : "";
        runtime_js_1.defaultRuntime.error([
            "warning: cron scheduler is disabled in the Gateway; jobs are saved but will not run automatically.",
            "Re-enable with `cron.enabled: true` (or remove `cron.enabled: false`) and restart the Gateway.",
            store ? `store: ${store}` : "",
        ]
            .filter(Boolean)
            .join("\n"));
    }
    catch {
        // Ignore status failures (older gateway, offline, etc.)
    }
}
function parseDurationMs(input) {
    const raw = input.trim();
    if (!raw) {
        return null;
    }
    const match = raw.match(/^(\d+(?:\.\d+)?)(ms|s|m|h|d)$/i);
    if (!match) {
        return null;
    }
    const n = Number.parseFloat(match[1] ?? "");
    if (!Number.isFinite(n) || n <= 0) {
        return null;
    }
    const unit = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(match[2] ?? "");
    const factor = unit === "ms"
        ? 1
        : unit === "s"
            ? 1000
            : unit === "m"
                ? 60000
                : unit === "h"
                    ? 3600000
                    : 86400000;
    return Math.floor(n * factor);
}
function parseCronStaggerMs(params) {
    if (params.useExact) {
        return 0;
    }
    if (!params.staggerRaw) {
        return undefined;
    }
    const parsed = parseDurationMs(params.staggerRaw);
    if (!parsed) {
        throw new Error("Invalid --stagger; use e.g. 30s, 1m, 5m");
    }
    return parsed;
}
/**
 * Parse a one-shot `--at` value into an ISO string (UTC).
 *
 * When `tz` is provided and the input is an offset-less datetime
 * (e.g. `2026-03-23T23:00:00`), the datetime is interpreted in
 * that IANA timezone instead of UTC.
 */
function parseAt(input, tz) {
    const raw = input.trim();
    if (!raw) {
        return null;
    }
    // If a timezone is provided and the input looks like an offset-less ISO datetime,
    // resolve it in the given IANA timezone so users get the time they expect.
    if (tz && (0, parse_offsetless_zoned_datetime_js_1.isOffsetlessIsoDateTime)(raw)) {
        return (0, parse_offsetless_zoned_datetime_js_1.parseOffsetlessIsoDateTimeInTimeZone)(raw, tz);
    }
    const absolute = (0, parse_js_1.parseAbsoluteTimeMs)(raw);
    if (absolute !== null) {
        return new Date(absolute).toISOString();
    }
    const dur = parseDurationMs(raw);
    if (dur !== null) {
        return new Date(Date.now() + dur).toISOString();
    }
    return null;
}
const CRON_ID_PAD = 36;
const CRON_NAME_PAD = 24;
const CRON_SCHEDULE_PAD = 32;
const CRON_NEXT_PAD = 10;
const CRON_LAST_PAD = 10;
const CRON_STATUS_PAD = 9;
const CRON_TARGET_PAD = 9;
const CRON_AGENT_PAD = 10;
const CRON_MODEL_PAD = 20;
const pad = (value, width) => value.padEnd(width);
const truncate = (value, width) => {
    if (value.length <= width) {
        return value;
    }
    if (width <= 3) {
        return value.slice(0, width);
    }
    return `${value.slice(0, width - 3)}...`;
};
const formatIsoMinute = (iso) => {
    const parsed = (0, parse_js_1.parseAbsoluteTimeMs)(iso);
    const d = new Date(parsed ?? NaN);
    if (Number.isNaN(d.getTime())) {
        return "-";
    }
    const isoStr = d.toISOString();
    return `${isoStr.slice(0, 10)} ${isoStr.slice(11, 16)}Z`;
};
const formatSpan = (ms) => {
    if (ms < 60000) {
        return "<1m";
    }
    if (ms < 3600000) {
        return `${Math.round(ms / 60000)}m`;
    }
    if (ms < 86400000) {
        return `${Math.round(ms / 3600000)}h`;
    }
    return `${Math.round(ms / 86400000)}d`;
};
const formatRelative = (ms, nowMs) => {
    if (!ms) {
        return "-";
    }
    const delta = ms - nowMs;
    const label = formatSpan(Math.abs(delta));
    return delta >= 0 ? `in ${label}` : `${label} ago`;
};
const formatSchedule = (schedule) => {
    if (schedule.kind === "at") {
        return `at ${formatIsoMinute(schedule.at)}`;
    }
    if (schedule.kind === "every") {
        return `every ${(0, format_duration_ts_1.formatDurationHuman)(schedule.everyMs)}`;
    }
    const base = schedule.tz ? `cron ${schedule.expr} @ ${schedule.tz}` : `cron ${schedule.expr}`;
    const staggerMs = (0, stagger_js_1.resolveCronStaggerMs)(schedule);
    if (staggerMs <= 0) {
        return `${base} (exact)`;
    }
    return `${base} (stagger ${(0, format_duration_ts_1.formatDurationHuman)(staggerMs)})`;
};
const formatStatus = (job) => {
    if (!job.enabled) {
        return "disabled";
    }
    if (job.state.runningAtMs) {
        return "running";
    }
    return job.state.lastStatus ?? "idle";
};
function printCronList(jobs, runtime = runtime_js_1.defaultRuntime) {
    if (jobs.length === 0) {
        runtime.log("No cron jobs.");
        return;
    }
    const rich = (0, theme_js_1.isRich)();
    const header = [
        pad("ID", CRON_ID_PAD),
        pad("Name", CRON_NAME_PAD),
        pad("Schedule", CRON_SCHEDULE_PAD),
        pad("Next", CRON_NEXT_PAD),
        pad("Last", CRON_LAST_PAD),
        pad("Status", CRON_STATUS_PAD),
        pad("Target", CRON_TARGET_PAD),
        pad("Agent ID", CRON_AGENT_PAD),
        pad("Model", CRON_MODEL_PAD),
    ].join(" ");
    runtime.log(rich ? theme_js_1.theme.heading(header) : header);
    const now = Date.now();
    for (const job of jobs) {
        const idLabel = pad(job.id, CRON_ID_PAD);
        const nameLabel = pad(truncate(job.name, CRON_NAME_PAD), CRON_NAME_PAD);
        const scheduleLabel = pad(truncate(formatSchedule(job.schedule), CRON_SCHEDULE_PAD), CRON_SCHEDULE_PAD);
        const nextLabel = pad(job.enabled ? formatRelative(job.state.nextRunAtMs, now) : "-", CRON_NEXT_PAD);
        const lastLabel = pad(formatRelative(job.state.lastRunAtMs, now), CRON_LAST_PAD);
        const statusRaw = formatStatus(job);
        const statusLabel = pad(statusRaw, CRON_STATUS_PAD);
        const targetLabel = pad(job.sessionTarget ?? "-", CRON_TARGET_PAD);
        const agentLabel = pad(truncate(job.agentId ?? "-", CRON_AGENT_PAD), CRON_AGENT_PAD);
        const modelLabel = pad(truncate((job.payload.kind === "agentTurn" ? job.payload.model : undefined) ?? "-", CRON_MODEL_PAD), CRON_MODEL_PAD);
        const coloredStatus = (() => {
            if (statusRaw === "ok") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.success, statusLabel);
            }
            if (statusRaw === "error") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.error, statusLabel);
            }
            if (statusRaw === "running") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.warn, statusLabel);
            }
            if (statusRaw === "skipped") {
                return (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, statusLabel);
            }
            return (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, statusLabel);
        })();
        const coloredTarget = job.sessionTarget === "main"
            ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, targetLabel)
            : (0, theme_js_1.colorize)(rich, theme_js_1.theme.accentBright, targetLabel);
        const coloredAgent = job.agentId
            ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, agentLabel)
            : (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, agentLabel);
        const line = [
            (0, theme_js_1.colorize)(rich, theme_js_1.theme.accent, idLabel),
            (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, nameLabel),
            (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, scheduleLabel),
            (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, nextLabel),
            (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, lastLabel),
            coloredStatus,
            coloredTarget,
            coloredAgent,
            job.payload.kind === "agentTurn" && job.payload.model
                ? (0, theme_js_1.colorize)(rich, theme_js_1.theme.info, modelLabel)
                : (0, theme_js_1.colorize)(rich, theme_js_1.theme.muted, modelLabel),
        ].join(" ");
        runtime.log(line.trimEnd());
    }
}
