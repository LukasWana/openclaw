"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEnvelopeFormatOptions = resolveEnvelopeFormatOptions;
exports.formatEnvelopeTimestamp = formatEnvelopeTimestamp;
exports.formatAgentEnvelope = formatAgentEnvelope;
exports.formatInboundEnvelope = formatInboundEnvelope;
exports.formatInboundFromLabel = formatInboundFromLabel;
exports.formatThreadStarterEnvelope = formatThreadStarterEnvelope;
const date_time_js_1 = require("../agents/date-time.js");
const chat_type_js_1 = require("../channels/chat-type.js");
const sender_label_js_1 = require("../channels/sender-label.js");
const format_datetime_ts_1 = require("../infra/format-time/format-datetime.ts");
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function sanitizeEnvelopeHeaderPart(value) {
    // Header parts are metadata and must not be able to break the bracketed prefix.
    // Keep ASCII; collapse newlines/whitespace; neutralize brackets.
    return value
        .replace(/\r\n|\r|\n/g, " ")
        .replaceAll("[", "(")
        .replaceAll("]", ")")
        .replace(/\s+/g, " ")
        .trim();
}
function resolveEnvelopeFormatOptions(cfg) {
    const defaults = cfg?.agents?.defaults;
    return {
        timezone: defaults?.envelopeTimezone,
        includeTimestamp: defaults?.envelopeTimestamp !== "off",
        includeElapsed: defaults?.envelopeElapsed !== "off",
        userTimezone: defaults?.userTimezone,
    };
}
function normalizeEnvelopeOptions(options) {
    const includeTimestamp = options?.includeTimestamp !== false;
    const includeElapsed = options?.includeElapsed !== false;
    return {
        timezone: (0, string_coerce_js_1.normalizeOptionalString)(options?.timezone) || "local",
        includeTimestamp,
        includeElapsed,
        userTimezone: options?.userTimezone,
    };
}
function resolveEnvelopeTimezone(options) {
    const trimmed = options.timezone?.trim();
    if (!trimmed) {
        return { mode: "local" };
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (lowered === "utc" || lowered === "gmt") {
        return { mode: "utc" };
    }
    if (lowered === "local" || lowered === "host") {
        return { mode: "local" };
    }
    if (lowered === "user") {
        return { mode: "iana", timeZone: (0, date_time_js_1.resolveUserTimezone)(options.userTimezone) };
    }
    const explicit = (0, format_datetime_ts_1.resolveTimezone)(trimmed);
    return explicit ? { mode: "iana", timeZone: explicit } : { mode: "utc" };
}
function formatEnvelopeTimestamp(ts, options) {
    if (!ts) {
        return undefined;
    }
    const resolved = normalizeEnvelopeOptions(options);
    if (!resolved.includeTimestamp) {
        return undefined;
    }
    const date = ts instanceof Date ? ts : new Date(ts);
    if (Number.isNaN(date.getTime())) {
        return undefined;
    }
    const zone = resolveEnvelopeTimezone(resolved);
    // Include a weekday prefix so models do not need to derive DOW from the date
    // (small models are notoriously unreliable at that).
    const weekday = (() => {
        try {
            if (zone.mode === "utc") {
                return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }).format(date);
            }
            if (zone.mode === "local") {
                return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);
            }
            return new Intl.DateTimeFormat("en-US", { timeZone: zone.timeZone, weekday: "short" }).format(date);
        }
        catch {
            return undefined;
        }
    })();
    const formatted = zone.mode === "utc"
        ? (0, format_datetime_ts_1.formatUtcTimestamp)(date)
        : zone.mode === "local"
            ? (0, format_datetime_ts_1.formatZonedTimestamp)(date)
            : (0, format_datetime_ts_1.formatZonedTimestamp)(date, { timeZone: zone.timeZone });
    if (!formatted) {
        return undefined;
    }
    return weekday ? `${weekday} ${formatted}` : formatted;
}
function formatAgentEnvelope(params) {
    const channel = sanitizeEnvelopeHeaderPart((0, string_coerce_js_1.normalizeOptionalString)(params.channel) || "Channel");
    const parts = [channel];
    const resolved = normalizeEnvelopeOptions(params.envelope);
    let elapsed;
    if (resolved.includeElapsed && params.timestamp && params.previousTimestamp) {
        const currentMs = params.timestamp instanceof Date ? params.timestamp.getTime() : params.timestamp;
        const previousMs = params.previousTimestamp instanceof Date
            ? params.previousTimestamp.getTime()
            : params.previousTimestamp;
        const elapsedMs = currentMs - previousMs;
        elapsed =
            Number.isFinite(elapsedMs) && elapsedMs >= 0
                ? (0, format_relative_ts_1.formatTimeAgo)(elapsedMs, { suffix: false })
                : undefined;
    }
    const from = (0, string_coerce_js_1.normalizeOptionalString)(params.from);
    if (from) {
        const fromLabel = sanitizeEnvelopeHeaderPart(from);
        parts.push(elapsed ? `${fromLabel} +${elapsed}` : fromLabel);
    }
    else if (elapsed) {
        parts.push(`+${elapsed}`);
    }
    const host = (0, string_coerce_js_1.normalizeOptionalString)(params.host);
    if (host) {
        parts.push(sanitizeEnvelopeHeaderPart(host));
    }
    const ip = (0, string_coerce_js_1.normalizeOptionalString)(params.ip);
    if (ip) {
        parts.push(sanitizeEnvelopeHeaderPart(ip));
    }
    const ts = formatEnvelopeTimestamp(params.timestamp, resolved);
    if (ts) {
        parts.push(ts);
    }
    const header = `[${parts.join(" ")}]`;
    return `${header} ${params.body}`;
}
function formatInboundEnvelope(params) {
    const chatType = (0, chat_type_js_1.normalizeChatType)(params.chatType);
    const isDirect = !chatType || chatType === "direct";
    const resolvedSenderRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.senderLabel) || (0, sender_label_js_1.resolveSenderLabel)(params.sender ?? {});
    const resolvedSender = resolvedSenderRaw ? sanitizeEnvelopeHeaderPart(resolvedSenderRaw) : "";
    const body = isDirect && params.fromMe
        ? `(self): ${params.body}`
        : !isDirect && resolvedSender
            ? `${resolvedSender}: ${params.body}`
            : params.body;
    return formatAgentEnvelope({
        channel: params.channel,
        from: params.from,
        timestamp: params.timestamp,
        previousTimestamp: params.previousTimestamp,
        envelope: params.envelope,
        body,
    });
}
function formatInboundFromLabel(params) {
    // Keep envelope headers compact: group labels include id, DMs only add id when it differs.
    if (params.isGroup) {
        const label = (0, string_coerce_js_1.normalizeOptionalString)(params.groupLabel) || params.groupFallback || "Group";
        const id = params.groupId?.trim();
        return id ? `${label} id:${id}` : label;
    }
    const directLabel = params.directLabel.trim();
    const directId = params.directId?.trim();
    if (!directId || directId === directLabel) {
        return directLabel;
    }
    return `${directLabel} id:${directId}`;
}
function formatThreadStarterEnvelope(params) {
    return formatAgentEnvelope({
        channel: params.channel,
        from: params.author,
        timestamp: params.timestamp,
        envelope: params.envelope,
        body: params.body,
    });
}
