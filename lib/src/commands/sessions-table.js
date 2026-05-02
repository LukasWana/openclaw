"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_MODEL_PAD = exports.SESSION_AGE_PAD = exports.SESSION_KEY_PAD = void 0;
exports.toSessionDisplayRows = toSessionDisplayRows;
exports.formatSessionKeyCell = formatSessionKeyCell;
exports.formatSessionAgeCell = formatSessionAgeCell;
exports.formatSessionModelCell = formatSessionModelCell;
exports.formatSessionFlagsCell = formatSessionFlagsCell;
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const theme_js_1 = require("../terminal/theme.js");
exports.SESSION_KEY_PAD = 26;
exports.SESSION_AGE_PAD = 9;
exports.SESSION_MODEL_PAD = 14;
function toSessionDisplayRows(store) {
    return Object.entries(store)
        .map(([key, entry]) => {
        const updatedAt = entry?.updatedAt ?? null;
        return {
            key,
            updatedAt,
            ageMs: updatedAt ? Date.now() - updatedAt : null,
            sessionId: entry?.sessionId,
            systemSent: entry?.systemSent,
            abortedLastRun: entry?.abortedLastRun,
            thinkingLevel: entry?.thinkingLevel,
            verboseLevel: entry?.verboseLevel,
            traceLevel: entry?.traceLevel,
            reasoningLevel: entry?.reasoningLevel,
            elevatedLevel: entry?.elevatedLevel,
            responseUsage: entry?.responseUsage,
            groupActivation: entry?.groupActivation,
            inputTokens: entry?.inputTokens,
            outputTokens: entry?.outputTokens,
            totalTokens: entry?.totalTokens,
            totalTokensFresh: entry?.totalTokensFresh,
            model: entry?.model,
            modelProvider: entry?.modelProvider,
            providerOverride: entry?.providerOverride,
            modelOverride: entry?.modelOverride,
            contextTokens: entry?.contextTokens,
        };
    })
        .toSorted((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}
function truncateSessionKey(key) {
    if (key.length <= exports.SESSION_KEY_PAD) {
        return key;
    }
    const head = Math.max(4, exports.SESSION_KEY_PAD - 10);
    return `${key.slice(0, head)}...${key.slice(-6)}`;
}
function formatSessionKeyCell(key, rich) {
    const label = truncateSessionKey(key).padEnd(exports.SESSION_KEY_PAD);
    return rich ? theme_js_1.theme.accent(label) : label;
}
function formatSessionAgeCell(updatedAt, rich) {
    const ageLabel = updatedAt ? (0, format_relative_ts_1.formatTimeAgo)(Date.now() - updatedAt) : "unknown";
    const padded = ageLabel.padEnd(exports.SESSION_AGE_PAD);
    return rich ? theme_js_1.theme.muted(padded) : padded;
}
function formatSessionModelCell(model, rich) {
    const label = (model ?? "unknown").padEnd(exports.SESSION_MODEL_PAD);
    return rich ? theme_js_1.theme.info(label) : label;
}
function formatSessionFlagsCell(row, rich) {
    const flags = [
        row.thinkingLevel ? `think:${row.thinkingLevel}` : null,
        row.verboseLevel ? `verbose:${row.verboseLevel}` : null,
        row.traceLevel ? `trace:${row.traceLevel}` : null,
        row.reasoningLevel ? `reasoning:${row.reasoningLevel}` : null,
        row.elevatedLevel ? `elev:${row.elevatedLevel}` : null,
        row.responseUsage ? `usage:${row.responseUsage}` : null,
        row.groupActivation ? `activation:${row.groupActivation}` : null,
        row.systemSent ? "system" : null,
        row.abortedLastRun ? "aborted" : null,
        row.sessionId ? `id:${row.sessionId}` : null,
    ].filter(Boolean);
    const label = flags.join(" ");
    return label.length === 0 ? "" : rich ? theme_js_1.theme.muted(label) : label;
}
