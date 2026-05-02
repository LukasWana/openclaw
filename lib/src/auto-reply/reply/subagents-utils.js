"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSubagentLabel = resolveSubagentLabel;
exports.formatRunLabel = formatRunLabel;
exports.formatRunStatus = formatRunStatus;
exports.sortSubagentRuns = sortSubagentRuns;
exports.resolveSubagentTargetFromRuns = resolveSubagentTargetFromRuns;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const task_status_js_1 = require("../../tasks/task-status.js");
const utils_js_1 = require("../../utils.js");
function resolveSubagentLabel(entry, fallback = "subagent") {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(entry.label) || (0, string_coerce_js_1.normalizeOptionalString)(entry.task) || "";
    return raw || fallback;
}
function formatRunLabel(entry, options) {
    const raw = (0, task_status_js_1.sanitizeTaskStatusText)(resolveSubagentLabel(entry)) || "subagent";
    const maxLength = options?.maxLength ?? 72;
    if (!Number.isFinite(maxLength) || maxLength <= 0) {
        return raw;
    }
    return raw.length > maxLength ? `${(0, utils_js_1.truncateUtf16Safe)(raw, maxLength).trimEnd()}…` : raw;
}
function formatRunStatus(entry) {
    if (!entry.endedAt) {
        return "running";
    }
    const status = entry.outcome?.status ?? "done";
    return status === "ok" ? "done" : status;
}
function sortSubagentRuns(runs) {
    return [...runs].toSorted((a, b) => {
        const aTime = a.startedAt ?? a.createdAt ?? 0;
        const bTime = b.startedAt ?? b.createdAt ?? 0;
        return bTime - aTime;
    });
}
function resolveSubagentTargetFromRuns(params) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(params.token);
    if (!trimmed) {
        return { error: params.errors.missingTarget };
    }
    const sorted = sortSubagentRuns(params.runs);
    const deduped = [];
    const seenChildSessionKeys = new Set();
    for (const entry of sorted) {
        if (seenChildSessionKeys.has(entry.childSessionKey)) {
            continue;
        }
        seenChildSessionKeys.add(entry.childSessionKey);
        deduped.push(entry);
    }
    if (trimmed === "last") {
        return { entry: deduped[0] };
    }
    const isActive = params.isActive ?? ((entry) => !entry.endedAt);
    const recentCutoff = Date.now() - params.recentWindowMinutes * 60000;
    const numericOrder = [
        ...deduped.filter((entry) => isActive(entry)),
        ...deduped.filter((entry) => !isActive(entry) && !!entry.endedAt && (entry.endedAt ?? 0) >= recentCutoff),
    ];
    if (/^\d+$/.test(trimmed)) {
        const idx = Number.parseInt(trimmed, 10);
        if (!Number.isFinite(idx) || idx <= 0 || idx > numericOrder.length) {
            return { error: params.errors.invalidIndex(trimmed) };
        }
        return { entry: numericOrder[idx - 1] };
    }
    if (trimmed.includes(":")) {
        const bySessionKey = deduped.find((entry) => entry.childSessionKey === trimmed);
        return bySessionKey
            ? { entry: bySessionKey }
            : { error: params.errors.unknownSession(trimmed) };
    }
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    const byExactLabel = deduped.filter((entry) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.label(entry)) === lowered);
    if (byExactLabel.length === 1) {
        return { entry: byExactLabel[0] };
    }
    if (byExactLabel.length > 1) {
        return { error: params.errors.ambiguousLabel(trimmed) };
    }
    const byLabelPrefix = deduped.filter((entry) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.label(entry)).startsWith(lowered));
    if (byLabelPrefix.length === 1) {
        return { entry: byLabelPrefix[0] };
    }
    if (byLabelPrefix.length > 1) {
        return { error: params.errors.ambiguousLabelPrefix(trimmed) };
    }
    const byRunIdPrefix = deduped.filter((entry) => entry.runId.startsWith(trimmed));
    if (byRunIdPrefix.length === 1) {
        return { entry: byRunIdPrefix[0] };
    }
    if (byRunIdPrefix.length > 1) {
        return { error: params.errors.ambiguousRunIdPrefix(trimmed) };
    }
    return { error: params.errors.unknownTarget(trimmed) };
}
