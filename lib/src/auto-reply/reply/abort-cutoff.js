"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAbortCutoffFromContext = resolveAbortCutoffFromContext;
exports.readAbortCutoffFromSessionEntry = readAbortCutoffFromSessionEntry;
exports.hasAbortCutoff = hasAbortCutoff;
exports.applyAbortCutoffToSessionEntry = applyAbortCutoffToSessionEntry;
exports.shouldSkipMessageByAbortCutoff = shouldSkipMessageByAbortCutoff;
exports.shouldPersistAbortCutoff = shouldPersistAbortCutoff;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveAbortCutoffFromContext(ctx) {
    const messageSid = (0, string_coerce_js_1.normalizeOptionalString)(ctx.MessageSidFull) ?? (0, string_coerce_js_1.normalizeOptionalString)(ctx.MessageSid);
    const timestamp = typeof ctx.Timestamp === "number" && Number.isFinite(ctx.Timestamp) ? ctx.Timestamp : undefined;
    if (!messageSid && timestamp === undefined) {
        return undefined;
    }
    return { messageSid, timestamp };
}
function readAbortCutoffFromSessionEntry(entry) {
    if (!entry) {
        return undefined;
    }
    const messageSid = (0, string_coerce_js_1.normalizeOptionalString)(entry.abortCutoffMessageSid);
    const timestamp = typeof entry.abortCutoffTimestamp === "number" && Number.isFinite(entry.abortCutoffTimestamp)
        ? entry.abortCutoffTimestamp
        : undefined;
    if (!messageSid && timestamp === undefined) {
        return undefined;
    }
    return { messageSid, timestamp };
}
function hasAbortCutoff(entry) {
    return readAbortCutoffFromSessionEntry(entry) !== undefined;
}
function applyAbortCutoffToSessionEntry(entry, cutoff) {
    entry.abortCutoffMessageSid = cutoff?.messageSid;
    entry.abortCutoffTimestamp = cutoff?.timestamp;
}
function toNumericMessageSid(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed || !/^\d+$/.test(trimmed)) {
        return undefined;
    }
    try {
        return BigInt(trimmed);
    }
    catch {
        return undefined;
    }
}
function shouldSkipMessageByAbortCutoff(params) {
    const cutoffSid = (0, string_coerce_js_1.normalizeOptionalString)(params.cutoffMessageSid);
    const currentSid = (0, string_coerce_js_1.normalizeOptionalString)(params.messageSid);
    if (cutoffSid && currentSid) {
        const cutoffNumeric = toNumericMessageSid(cutoffSid);
        const currentNumeric = toNumericMessageSid(currentSid);
        if (cutoffNumeric !== undefined && currentNumeric !== undefined) {
            return currentNumeric <= cutoffNumeric;
        }
        if (currentSid === cutoffSid) {
            return true;
        }
    }
    if (typeof params.cutoffTimestamp === "number" &&
        Number.isFinite(params.cutoffTimestamp) &&
        typeof params.timestamp === "number" &&
        Number.isFinite(params.timestamp)) {
        return params.timestamp <= params.cutoffTimestamp;
    }
    return false;
}
function shouldPersistAbortCutoff(params) {
    const commandSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.commandSessionKey);
    const targetSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.targetSessionKey);
    if (!commandSessionKey || !targetSessionKey) {
        return true;
    }
    // Native targeted /stop can run from a slash/session-control key while the
    // actual target session uses different message id/timestamp spaces.
    // Persist cutoff only when command source and target are the same session.
    return commandSessionKey === targetSessionKey;
}
