"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeRequiredName = normalizeRequiredName;
exports.normalizeOptionalAgentId = normalizeOptionalAgentId;
exports.inferLegacyName = inferLegacyName;
exports.normalizePayloadToSystemText = normalizePayloadToSystemText;
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
function normalizeRequiredName(raw) {
    if (typeof raw !== "string") {
        throw new Error("cron job name is required");
    }
    const name = raw.trim();
    if (!name) {
        throw new Error("cron job name is required");
    }
    return name;
}
function truncateText(input, maxLen) {
    if (input.length <= maxLen) {
        return input;
    }
    return `${(0, utils_js_1.truncateUtf16Safe)(input, Math.max(0, maxLen - 1)).trimEnd()}…`;
}
function normalizeOptionalAgentId(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(raw);
    if (!trimmed) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAgentId)(trimmed);
}
function inferLegacyName(job) {
    const text = job?.payload?.kind === "systemEvent" && typeof job.payload.text === "string"
        ? job.payload.text
        : job?.payload?.kind === "agentTurn" && typeof job.payload.message === "string"
            ? job.payload.message
            : "";
    const firstLine = text
        .split("\n")
        .map((l) => l.trim())
        .find(Boolean) ?? "";
    if (firstLine) {
        return truncateText(firstLine, 60);
    }
    const kind = typeof job?.schedule?.kind === "string" ? job.schedule.kind : "";
    if (kind === "cron" && typeof job?.schedule?.expr === "string") {
        return `Cron: ${truncateText(job.schedule.expr, 52)}`;
    }
    if (kind === "every" && typeof job?.schedule?.everyMs === "number") {
        return `Every: ${job.schedule.everyMs}ms`;
    }
    if (kind === "at") {
        return "One-shot";
    }
    return "Cron job";
}
function normalizePayloadToSystemText(payload) {
    if (payload.kind === "systemEvent") {
        return payload.text.trim();
    }
    return payload.message.trim();
}
