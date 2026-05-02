"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSubagentsInfoAction = handleSubagentsInfoAction;
const subagent_registry_memory_js_1 = require("../../../agents/subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("../../../agents/subagent-registry-queries.js");
const subagent_registry_state_js_1 = require("../../../agents/subagent-registry-state.js");
const paths_js_1 = require("../../../config/sessions/paths.js");
const store_load_js_1 = require("../../../config/sessions/store-load.js");
const subagents_format_js_1 = require("../../../shared/subagents-format.js");
const task_owner_access_js_1 = require("../../../tasks/task-owner-access.js");
const task_status_js_1 = require("../../../tasks/task-status.js");
const subagents_utils_js_1 = require("../subagents-utils.js");
const shared_js_1 = require("./shared.js");
function handleSubagentsInfoAction(ctx) {
    const { params, requesterKey, runs, restTokens } = ctx;
    const target = restTokens[0];
    if (!target) {
        return (0, shared_js_1.stopWithText)("ℹ️ Usage: /subagents info <id|#>");
    }
    const targetResolution = (0, shared_js_1.resolveSubagentEntryForToken)(runs, target);
    if ("reply" in targetResolution) {
        return targetResolution.reply;
    }
    const run = targetResolution.entry;
    const { entry: sessionEntry } = (0, shared_js_1.loadSubagentSessionEntry)(params, run.childSessionKey, {
        loadSessionStore: store_load_js_1.loadSessionStore,
        resolveStorePath: paths_js_1.resolveStorePath,
    });
    const runtime = run.startedAt && Number.isFinite(run.startedAt)
        ? ((0, subagents_format_js_1.formatDurationCompact)((run.endedAt ?? Date.now()) - run.startedAt) ?? "n/a")
        : "n/a";
    const outcomeError = (0, task_status_js_1.sanitizeTaskStatusText)(run.outcome?.error, { errorContext: true });
    const outcome = run.outcome
        ? `${run.outcome.status}${outcomeError ? ` (${outcomeError})` : ""}`
        : "n/a";
    const linkedTask = (0, task_owner_access_js_1.findTaskByRunIdForOwner)({
        runId: run.runId,
        callerOwnerKey: requesterKey,
    });
    const taskText = (0, task_status_js_1.sanitizeTaskStatusText)(run.task) || "n/a";
    const progressText = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.progressSummary);
    const taskSummaryText = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.terminalSummary, {
        errorContext: true,
    });
    const taskErrorText = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.error, { errorContext: true });
    const lines = [
        "ℹ️ Subagent info",
        `Status: ${(0, shared_js_1.resolveDisplayStatus)(run, {
            pendingDescendants: (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)((0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns), run.childSessionKey),
        })}`,
        `Label: ${(0, subagents_utils_js_1.formatRunLabel)(run)}`,
        `Task: ${taskText}`,
        `Run: ${run.runId}`,
        linkedTask ? `TaskId: ${linkedTask.taskId}` : undefined,
        linkedTask ? `TaskStatus: ${linkedTask.status}` : undefined,
        `Session: ${run.childSessionKey}`,
        `SessionId: ${sessionEntry?.sessionId ?? "n/a"}`,
        `Transcript: ${sessionEntry?.sessionFile ?? "n/a"}`,
        `Runtime: ${runtime}`,
        `Created: ${(0, shared_js_1.formatTimestampWithAge)(run.createdAt)}`,
        `Started: ${(0, shared_js_1.formatTimestampWithAge)(run.startedAt)}`,
        `Ended: ${(0, shared_js_1.formatTimestampWithAge)(run.endedAt)}`,
        `Cleanup: ${run.cleanup}`,
        run.archiveAtMs ? `Archive: ${(0, shared_js_1.formatTimestampWithAge)(run.archiveAtMs)}` : undefined,
        run.cleanupHandled ? "Cleanup handled: yes" : undefined,
        `Outcome: ${outcome}`,
        progressText ? `Progress: ${progressText}` : undefined,
        taskSummaryText ? `Task summary: ${taskSummaryText}` : undefined,
        taskErrorText ? `Task error: ${taskErrorText}` : undefined,
        linkedTask ? `Delivery: ${linkedTask.deliveryStatus}` : undefined,
    ].filter(Boolean);
    return (0, shared_js_1.stopWithText)(lines.join("\n"));
}
