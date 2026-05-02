"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeHeartbeatWakeReason = normalizeHeartbeatWakeReason;
exports.resolveHeartbeatReasonKind = resolveHeartbeatReasonKind;
exports.isHeartbeatEventDrivenReason = isHeartbeatEventDrivenReason;
exports.isHeartbeatActionWakeReason = isHeartbeatActionWakeReason;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function trimReason(reason) {
    return (0, string_coerce_js_1.normalizeOptionalString)(reason) ?? "";
}
function normalizeHeartbeatWakeReason(reason) {
    const trimmed = trimReason(reason);
    return trimmed.length > 0 ? trimmed : "requested";
}
function resolveHeartbeatReasonKind(reason) {
    const trimmed = trimReason(reason);
    if (trimmed === "retry") {
        return "retry";
    }
    if (trimmed === "interval") {
        return "interval";
    }
    if (trimmed === "manual") {
        return "manual";
    }
    if (trimmed === "exec-event") {
        return "exec-event";
    }
    if (trimmed === "wake") {
        return "wake";
    }
    if (trimmed.startsWith("acp:spawn:")) {
        return "wake";
    }
    if (trimmed.startsWith("cron:")) {
        return "cron";
    }
    if (trimmed.startsWith("hook:")) {
        return "hook";
    }
    return "other";
}
function isHeartbeatEventDrivenReason(reason) {
    const kind = resolveHeartbeatReasonKind(reason);
    return kind === "exec-event" || kind === "cron" || kind === "wake" || kind === "hook";
}
function isHeartbeatActionWakeReason(reason) {
    const kind = resolveHeartbeatReasonKind(reason);
    return kind === "manual" || kind === "exec-event" || kind === "hook";
}
