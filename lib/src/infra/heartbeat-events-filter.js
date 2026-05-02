"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCronEventPrompt = buildCronEventPrompt;
exports.buildExecEventPrompt = buildExecEventPrompt;
exports.isExecCompletionEvent = isExecCompletionEvent;
exports.isCronSystemEvent = isCronSystemEvent;
const tokens_js_1 = require("../auto-reply/tokens.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
// Build a dynamic prompt for cron events by embedding the actual event content.
// This ensures the model sees the reminder text directly instead of relying on
// "shown in the system messages above" which may not be visible in context.
function buildCronEventPrompt(pendingEvents, opts) {
    const deliverToUser = opts?.deliverToUser ?? true;
    const eventText = pendingEvents.join("\n").trim();
    if (!eventText) {
        if (!deliverToUser) {
            return ("A scheduled cron event was triggered, but no event content was found. " +
                "Handle this internally and reply HEARTBEAT_OK when nothing needs user-facing follow-up.");
        }
        return ("A scheduled cron event was triggered, but no event content was found. " +
            "Reply HEARTBEAT_OK.");
    }
    if (!deliverToUser) {
        return ("A scheduled reminder has been triggered. The reminder content is:\n\n" +
            eventText +
            "\n\nHandle this reminder internally. Do not relay it to the user unless explicitly requested.");
    }
    return ("A scheduled reminder has been triggered. The reminder content is:\n\n" +
        eventText +
        "\n\nPlease relay this reminder to the user in a helpful and friendly way.");
}
function buildExecEventPrompt(opts) {
    const deliverToUser = opts?.deliverToUser ?? true;
    if (!deliverToUser) {
        return ("An async command you ran earlier has completed. The result is shown in the system messages above. " +
            "Handle the result internally. Do not relay it to the user unless explicitly requested.");
    }
    return ("An async command you ran earlier has completed. The result is shown in the system messages above. " +
        "Please relay the command output to the user in a helpful way. If the command succeeded, share the relevant output. " +
        "If it failed, explain what went wrong.");
}
const HEARTBEAT_OK_PREFIX = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(tokens_js_1.HEARTBEAT_TOKEN);
// Detect heartbeat-specific noise so cron reminders don't trigger on non-reminder events.
function isHeartbeatAckEvent(evt) {
    const trimmed = evt.trim();
    if (!trimmed) {
        return false;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (!lower.startsWith(HEARTBEAT_OK_PREFIX)) {
        return false;
    }
    const suffix = lower.slice(HEARTBEAT_OK_PREFIX.length);
    if (suffix.length === 0) {
        return true;
    }
    return !/[a-z0-9_]/.test(suffix[0]);
}
function isHeartbeatNoiseEvent(evt) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(evt);
    if (!lower) {
        return false;
    }
    return (isHeartbeatAckEvent(lower) ||
        lower.includes("heartbeat poll") ||
        lower.includes("heartbeat wake"));
}
function isExecCompletionEvent(evt) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(evt).trimStart();
    return (/^exec finished(?::|\s*\()/.test(normalized) ||
        /^exec (completed|failed) \([a-z0-9_-]{1,64}, (code -?\d+|signal [^)]+)\)( :: .*)?$/.test(normalized));
}
// Returns true when a system event should be treated as real cron reminder content.
function isCronSystemEvent(evt) {
    if (!evt.trim()) {
        return false;
    }
    return !isHeartbeatNoiseEvent(evt) && !isExecCompletionEvent(evt);
}
