"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TASK_STATUS_DETAIL_MAX_CHARS = exports.TASK_STATUS_TITLE_MAX_CHARS = exports.TASK_STATUS_RECENT_WINDOW_MS = void 0;
exports.sanitizeTaskStatusText = sanitizeTaskStatusText;
exports.formatTaskStatusTitleText = formatTaskStatusTitleText;
exports.formatTaskStatusTitle = formatTaskStatusTitle;
exports.formatTaskStatusDetail = formatTaskStatusDetail;
exports.buildTaskStatusSnapshot = buildTaskStatusSnapshot;
const internal_runtime_context_js_1 = require("../agents/internal-runtime-context.js");
const sanitize_user_facing_text_js_1 = require("../agents/pi-embedded-helpers/sanitize-user-facing-text.js");
const utils_js_1 = require("../utils.js");
const ACTIVE_TASK_STATUSES = new Set(["queued", "running"]);
const FAILURE_TASK_STATUSES = new Set(["failed", "timed_out", "lost"]);
exports.TASK_STATUS_RECENT_WINDOW_MS = 5 * 60000;
exports.TASK_STATUS_TITLE_MAX_CHARS = 80;
exports.TASK_STATUS_DETAIL_MAX_CHARS = 120;
function isActiveTask(task) {
    return ACTIVE_TASK_STATUSES.has(task.status);
}
function isFailureTask(task) {
    return FAILURE_TASK_STATUSES.has(task.status);
}
function resolveTaskReferenceAt(task) {
    if (isActiveTask(task)) {
        return task.lastEventAt ?? task.startedAt ?? task.createdAt;
    }
    return task.endedAt ?? task.lastEventAt ?? task.startedAt ?? task.createdAt;
}
function isExpiredTask(task, now) {
    return typeof task.cleanupAfter === "number" && task.cleanupAfter <= now;
}
function isRecentTerminalTask(task, now) {
    if (isActiveTask(task)) {
        return false;
    }
    return now - resolveTaskReferenceAt(task) <= exports.TASK_STATUS_RECENT_WINDOW_MS;
}
function truncateTaskStatusText(value, maxChars) {
    const trimmed = value.trim();
    if (trimmed.length <= maxChars) {
        return trimmed;
    }
    return `${(0, utils_js_1.truncateUtf16Safe)(trimmed, Math.max(0, maxChars - 1)).trimEnd()}…`;
}
function stripInlineLeakedInternalContext(value) {
    const beginIndex = value.indexOf(internal_runtime_context_js_1.INTERNAL_RUNTIME_CONTEXT_BEGIN);
    if (beginIndex !== -1 &&
        (value.includes(internal_runtime_context_js_1.INTERNAL_RUNTIME_CONTEXT_END) ||
            value.includes("OpenClaw runtime context (internal):") ||
            value.includes("[Internal task completion event]"))) {
        return value.slice(0, beginIndex);
    }
    const legacyHeaderIndex = value.indexOf("OpenClaw runtime context (internal):");
    if (legacyHeaderIndex !== -1 &&
        (value.includes("Keep internal details private.") ||
            value.includes("[Internal task completion event]"))) {
        return value.slice(0, legacyHeaderIndex);
    }
    return value;
}
function sanitizeTaskStatusValue(value, errorContext) {
    if (typeof value === "string") {
        const sanitized = (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(stripInlineLeakedInternalContext(value), {
            errorContext,
        })
            .replace(/\s+/g, " ")
            .trim();
        return sanitized || undefined;
    }
    if (Array.isArray(value)) {
        const next = value
            .map((entry) => sanitizeTaskStatusValue(entry, errorContext))
            .filter((entry) => entry !== undefined);
        return next.length > 0 ? next : undefined;
    }
    if (value && typeof value === "object") {
        const nextEntries = Object.entries(value)
            .map(([key, entry]) => [key, sanitizeTaskStatusValue(entry, errorContext)])
            .filter(([, entry]) => entry !== undefined);
        if (nextEntries.length === 0) {
            return undefined;
        }
        return Object.fromEntries(nextEntries);
    }
    return value;
}
function sanitizeTaskStatusText(value, opts) {
    const errorContext = opts?.errorContext ?? false;
    const sanitizedValue = sanitizeTaskStatusValue(value, errorContext);
    const raw = typeof sanitizedValue === "string"
        ? sanitizedValue
        : sanitizedValue == null
            ? ""
            : (JSON.stringify(sanitizedValue) ?? "");
    const sanitized = raw.replace(/\s+/g, " ").trim();
    if (!sanitized) {
        return "";
    }
    if (typeof opts?.maxChars === "number") {
        return truncateTaskStatusText(sanitized, opts.maxChars);
    }
    return sanitized;
}
function formatTaskStatusTitleText(value, fallback = "Background task") {
    return sanitizeTaskStatusText(value, { maxChars: exports.TASK_STATUS_TITLE_MAX_CHARS }) || fallback;
}
function formatTaskStatusTitle(task) {
    return formatTaskStatusTitleText(task.label?.trim() || task.task.trim());
}
function formatTaskStatusDetail(task) {
    if (task.status === "running" || task.status === "queued") {
        return (sanitizeTaskStatusText(task.progressSummary, { maxChars: exports.TASK_STATUS_DETAIL_MAX_CHARS }) ||
            undefined);
    }
    const sanitizedError = sanitizeTaskStatusText(task.error, {
        errorContext: true,
        maxChars: exports.TASK_STATUS_DETAIL_MAX_CHARS,
    });
    if (sanitizedError) {
        return sanitizedError;
    }
    return (sanitizeTaskStatusText(task.terminalSummary, {
        errorContext: true,
        maxChars: exports.TASK_STATUS_DETAIL_MAX_CHARS,
    }) || undefined);
}
function buildTaskStatusSnapshot(tasks, opts) {
    const now = opts?.now ?? Date.now();
    const visibleCandidates = tasks.filter((task) => !isExpiredTask(task, now));
    const active = visibleCandidates.filter(isActiveTask);
    const recentTerminal = visibleCandidates.filter((task) => isRecentTerminalTask(task, now));
    const visible = active.length > 0 ? [...active, ...recentTerminal] : recentTerminal;
    const focus = active[0] ?? recentTerminal.find((task) => isFailureTask(task)) ?? recentTerminal[0];
    return {
        latest: active[0] ?? recentTerminal[0],
        focus,
        visible,
        active,
        recentTerminal,
        activeCount: active.length,
        totalCount: visible.length,
        recentFailureCount: recentTerminal.filter(isFailureTask).length,
    };
}
