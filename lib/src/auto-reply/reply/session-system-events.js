"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.drainFormattedSystemEvents = drainFormattedSystemEvents;
const date_time_js_1 = require("../../agents/date-time.js");
const channel_summary_js_1 = require("../../infra/channel-summary.js");
const format_datetime_ts_1 = require("../../infra/format-time/format-datetime.ts");
const system_events_js_1 = require("../../infra/system-events.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
/** Drain queued system events, format as `System:` lines, return the block (or undefined). */
async function drainFormattedSystemEvents(params) {
    const compactSystemEvent = (line) => {
        const trimmed = line.trim();
        if (!trimmed) {
            return null;
        }
        const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
        if (lower.includes("reason periodic")) {
            return null;
        }
        // Filter out the actual heartbeat prompt, but not cron jobs that mention "heartbeat".
        // The heartbeat prompt starts with "Read HEARTBEAT.md" - cron payloads won't match this.
        if (lower.startsWith("read heartbeat.md")) {
            return null;
        }
        if (lower.includes("heartbeat poll") || lower.includes("heartbeat wake")) {
            return null;
        }
        if (trimmed.startsWith("Node:")) {
            return trimmed.replace(/ · last input [^·]+/i, "").trim();
        }
        return trimmed;
    };
    const resolveSystemEventTimezone = (cfg) => {
        const raw = (0, string_coerce_js_1.normalizeOptionalString)(cfg.agents?.defaults?.envelopeTimezone);
        if (!raw) {
            return { mode: "local" };
        }
        const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
        if (lowered === "utc" || lowered === "gmt") {
            return { mode: "utc" };
        }
        if (lowered === "local" || lowered === "host") {
            return { mode: "local" };
        }
        if (lowered === "user") {
            return {
                mode: "iana",
                timeZone: (0, date_time_js_1.resolveUserTimezone)(cfg.agents?.defaults?.userTimezone),
            };
        }
        const explicit = (0, format_datetime_ts_1.resolveTimezone)(raw);
        return explicit ? { mode: "iana", timeZone: explicit } : { mode: "local" };
    };
    const formatSystemEventTimestamp = (ts, cfg) => {
        const date = new Date(ts);
        if (Number.isNaN(date.getTime())) {
            return "unknown-time";
        }
        const zone = resolveSystemEventTimezone(cfg);
        if (zone.mode === "utc") {
            return (0, format_datetime_ts_1.formatUtcTimestamp)(date, { displaySeconds: true });
        }
        if (zone.mode === "local") {
            return (0, format_datetime_ts_1.formatZonedTimestamp)(date, { displaySeconds: true }) ?? "unknown-time";
        }
        return ((0, format_datetime_ts_1.formatZonedTimestamp)(date, { timeZone: zone.timeZone, displaySeconds: true }) ??
            "unknown-time");
    };
    const systemLines = [];
    const queued = (0, system_events_js_1.drainSystemEventEntries)(params.sessionKey);
    systemLines.push(...queued.flatMap((event) => {
        const compacted = compactSystemEvent(event.text);
        if (!compacted) {
            return [];
        }
        const prefix = event.trusted === false ? "System (untrusted)" : "System";
        const timestamp = `[${formatSystemEventTimestamp(event.ts, params.cfg)}]`;
        return compacted
            .split("\n")
            .map((subline, index) => `${prefix}: ${index === 0 ? `${timestamp} ` : ""}${subline}`);
    }));
    if (params.isMainSession && params.isNewSession) {
        const summary = await (0, channel_summary_js_1.buildChannelSummary)(params.cfg);
        if (summary.length > 0) {
            systemLines.unshift(...summary.flatMap((line) => line.split("\n").map((subline) => `System: ${subline}`)));
        }
    }
    if (systemLines.length === 0) {
        return undefined;
    }
    // Each sub-line gets its own prefix so continuation lines can't be mistaken
    // for regular user content.
    return systemLines.join("\n");
}
