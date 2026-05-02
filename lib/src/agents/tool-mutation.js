"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLikelyMutatingToolName = isLikelyMutatingToolName;
exports.isMutatingToolCall = isMutatingToolCall;
exports.buildToolActionFingerprint = buildToolActionFingerprint;
exports.buildToolMutationState = buildToolMutationState;
exports.isSameToolMutationAction = isSameToolMutationAction;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tool_display_record_js_1 = require("./tool-display-record.js");
const MUTATING_TOOL_NAMES = new Set([
    "write",
    "edit",
    "apply_patch",
    "exec",
    "bash",
    "process",
    "message",
    "sessions_spawn",
    "sessions_send",
    "cron",
    "gateway",
    "canvas",
    "nodes",
    "session_status",
]);
const READ_ONLY_ACTIONS = new Set([
    "get",
    "list",
    "read",
    "status",
    "show",
    "fetch",
    "search",
    "query",
    "view",
    "poll",
    "log",
    "inspect",
    "check",
    "probe",
]);
const PROCESS_MUTATING_ACTIONS = new Set(["write", "send_keys", "submit", "paste", "kill"]);
const MESSAGE_MUTATING_ACTIONS = new Set([
    "send",
    "reply",
    "thread_reply",
    "threadreply",
    "edit",
    "delete",
    "react",
    "pin",
    "unpin",
]);
function normalizeActionName(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value)?.replace(/[\s-]+/g, "_");
    return normalized || undefined;
}
function normalizeFingerprintValue(value) {
    if (typeof value === "string") {
        const normalized = value.trim();
        return normalized ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized) : undefined;
    }
    if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(String(value));
    }
    return undefined;
}
function appendFingerprintAlias(parts, record, label, keys) {
    for (const key of keys) {
        const value = normalizeFingerprintValue(record?.[key]);
        if (!value) {
            continue;
        }
        parts.push(`${label}=${value}`);
        return true;
    }
    return false;
}
function isLikelyMutatingToolName(toolName) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(toolName);
    if (!normalized) {
        return false;
    }
    return (MUTATING_TOOL_NAMES.has(normalized) ||
        normalized.endsWith("_actions") ||
        normalized.startsWith("message_") ||
        normalized.includes("send"));
}
function isMutatingToolCall(toolName, args) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(toolName);
    const record = (0, tool_display_record_js_1.asRecord)(args);
    const action = normalizeActionName(record?.action);
    switch (normalized) {
        case "write":
        case "edit":
        case "apply_patch":
        case "exec":
        case "bash":
        case "sessions_send":
            return true;
        case "process":
            return action != null && PROCESS_MUTATING_ACTIONS.has(action);
        case "message":
            return ((action != null && MESSAGE_MUTATING_ACTIONS.has(action)) ||
                typeof record?.content === "string" ||
                typeof record?.message === "string");
        case "subagents":
            return action === "kill" || action === "steer";
        case "session_status":
            return typeof record?.model === "string" && record.model.trim().length > 0;
        default: {
            if (normalized === "cron" || normalized === "gateway" || normalized === "canvas") {
                return action == null || !READ_ONLY_ACTIONS.has(action);
            }
            if (normalized === "nodes") {
                return action == null || action !== "list";
            }
            if (normalized.endsWith("_actions")) {
                return action == null || !READ_ONLY_ACTIONS.has(action);
            }
            if (normalized.startsWith("message_") || normalized.includes("send")) {
                return true;
            }
            return false;
        }
    }
}
function buildToolActionFingerprint(toolName, args, meta) {
    if (!isMutatingToolCall(toolName, args)) {
        return undefined;
    }
    const normalizedTool = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(toolName);
    const record = (0, tool_display_record_js_1.asRecord)(args);
    const action = normalizeActionName(record?.action);
    const parts = [`tool=${normalizedTool}`];
    if (action) {
        parts.push(`action=${action}`);
    }
    let hasStableTarget = false;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "path", [
            "path",
            "file_path",
            "filePath",
            "filepath",
            "file",
        ]) || hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "oldpath", ["oldPath", "old_path"]) || hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "newpath", ["newPath", "new_path"]) || hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "to", ["to", "target"]) || hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "messageid", ["messageId", "message_id"]) ||
            hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "sessionkey", ["sessionKey", "session_key"]) ||
            hasStableTarget;
    hasStableTarget =
        appendFingerprintAlias(parts, record, "jobid", ["jobId", "job_id"]) || hasStableTarget;
    hasStableTarget = appendFingerprintAlias(parts, record, "id", ["id"]) || hasStableTarget;
    hasStableTarget = appendFingerprintAlias(parts, record, "model", ["model"]) || hasStableTarget;
    const normalizedMeta = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(meta?.trim().replace(/\s+/g, " "));
    // Meta text often carries volatile details (for example "N chars").
    // Prefer stable arg-derived keys for matching; only fall back to meta
    // when no stable target key is available.
    if (normalizedMeta && !hasStableTarget) {
        parts.push(`meta=${normalizedMeta}`);
    }
    return parts.join("|");
}
function buildToolMutationState(toolName, args, meta) {
    const actionFingerprint = buildToolActionFingerprint(toolName, args, meta);
    return {
        mutatingAction: actionFingerprint != null,
        actionFingerprint,
    };
}
function isSameToolMutationAction(existing, next) {
    if (existing.actionFingerprint != null || next.actionFingerprint != null) {
        // For mutating flows, fail closed: only clear when both fingerprints exist and match.
        return (existing.actionFingerprint != null &&
            next.actionFingerprint != null &&
            existing.actionFingerprint === next.actionFingerprint);
    }
    return existing.toolName === next.toolName && (existing.meta ?? "") === (next.meta ?? "");
}
