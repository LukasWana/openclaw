"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeQueueMode = normalizeQueueMode;
exports.normalizeQueueDropPolicy = normalizeQueueDropPolicy;
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
function normalizeQueueMode(raw) {
    const cleaned = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!cleaned) {
        return undefined;
    }
    if (cleaned === "queue" || cleaned === "queued") {
        return "steer";
    }
    if (cleaned === "interrupt" || cleaned === "interrupts" || cleaned === "abort") {
        return "interrupt";
    }
    if (cleaned === "steer" || cleaned === "steering") {
        return "steer";
    }
    if (cleaned === "followup" || cleaned === "follow-ups" || cleaned === "followups") {
        return "followup";
    }
    if (cleaned === "collect" || cleaned === "coalesce") {
        return "collect";
    }
    if (cleaned === "steer+backlog" || cleaned === "steer-backlog" || cleaned === "steer_backlog") {
        return "steer-backlog";
    }
    return undefined;
}
function normalizeQueueDropPolicy(raw) {
    const cleaned = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!cleaned) {
        return undefined;
    }
    if (cleaned === "old" || cleaned === "oldest") {
        return "old";
    }
    if (cleaned === "new" || cleaned === "newest") {
        return "new";
    }
    if (cleaned === "summarize" || cleaned === "summary") {
        return "summarize";
    }
    return undefined;
}
