"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNSCHEDULED_REMINDER_NOTE = void 0;
exports.hasUnbackedReminderCommitment = hasUnbackedReminderCommitment;
exports.hasSessionRelatedCronJobs = hasSessionRelatedCronJobs;
exports.appendUnscheduledReminderNote = appendUnscheduledReminderNote;
const store_js_1 = require("../../cron/store.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
exports.UNSCHEDULED_REMINDER_NOTE = "Note: I did not schedule a reminder in this turn, so this will not trigger automatically.";
const REMINDER_COMMITMENT_PATTERNS = [
    /\b(?:i\s*['’]?ll|i will)\s+(?:make sure to\s+)?(?:remember|remind|ping|follow up|follow-up|check back|circle back)\b/i,
    /\b(?:i\s*['’]?ll|i will)\s+(?:set|create|schedule)\s+(?:a\s+)?reminder\b/i,
];
function hasUnbackedReminderCommitment(text) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(text);
    if (!normalized.trim()) {
        return false;
    }
    if (normalized.includes((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(exports.UNSCHEDULED_REMINDER_NOTE))) {
        return false;
    }
    return REMINDER_COMMITMENT_PATTERNS.some((pattern) => pattern.test(text));
}
/**
 * Returns true when the cron store has at least one enabled job that shares the
 * current session key. Used to suppress the "no reminder scheduled" guard note
 * when an existing cron (created in a prior turn) already covers the commitment.
 */
async function hasSessionRelatedCronJobs(params) {
    try {
        const storePath = (0, store_js_1.resolveCronStorePath)(params.cronStorePath);
        const store = await (0, store_js_1.loadCronStore)(storePath);
        if (store.jobs.length === 0) {
            return false;
        }
        if (params.sessionKey) {
            return store.jobs.some((job) => job.enabled && job.sessionKey === params.sessionKey);
        }
        return false;
    }
    catch {
        // If we cannot read the cron store, do not suppress the note.
        return false;
    }
}
function appendUnscheduledReminderNote(payloads) {
    let appended = false;
    return payloads.map((payload) => {
        if (appended || payload.isError || typeof payload.text !== "string") {
            return payload;
        }
        if (!hasUnbackedReminderCommitment(payload.text)) {
            return payload;
        }
        appended = true;
        const trimmed = payload.text.trimEnd();
        return {
            ...payload,
            text: `${trimmed}\n\n${exports.UNSCHEDULED_REMINDER_NOTE}`,
        };
    });
}
