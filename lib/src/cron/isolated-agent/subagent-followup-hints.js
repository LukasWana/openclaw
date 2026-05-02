"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLikelyInterimCronMessage = isLikelyInterimCronMessage;
exports.expectsSubagentFollowup = expectsSubagentFollowup;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const SUBAGENT_FOLLOWUP_HINTS = [
    "subagent spawned",
    "spawned a subagent",
    "auto-announce when done",
    "both subagents are running",
    "wait for them to report back",
];
const INTERIM_CRON_HINTS = [
    "on it",
    "pulling everything together",
    "give me a few",
    "give me a few min",
    "few minutes",
    "let me compile",
    "i'll gather",
    "i will gather",
    "working on it",
    "retrying now",
    "should be about",
    "should have your summary",
    "it'll auto-announce when done",
    "it will auto-announce when done",
    ...SUBAGENT_FOLLOWUP_HINTS,
];
function normalizeHintText(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value).replace(/\s+/g, " ");
}
function isLikelyInterimCronMessage(value) {
    const normalized = normalizeHintText(value);
    if (!normalized) {
        // Empty text after payload filtering means the agent either returned
        // NO_REPLY (deliberately silent) or produced no deliverable content.
        // Do not treat this as an interim acknowledgement that needs a rerun.
        return false;
    }
    const words = normalized.split(" ").filter(Boolean).length;
    return words <= 45 && INTERIM_CRON_HINTS.some((hint) => normalized.includes(hint));
}
function expectsSubagentFollowup(value) {
    const normalized = normalizeHintText(value);
    return Boolean(normalized && SUBAGENT_FOLLOWUP_HINTS.some((hint) => normalized.includes(hint)));
}
