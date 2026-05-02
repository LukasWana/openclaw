"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleTasksCommand = void 0;
exports.buildTasksText = buildTasksText;
exports.buildTasksReply = buildTasksReply;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const globals_js_1 = require("../../globals.js");
const format_duration_ts_1 = require("../../infra/format-time/format-duration.ts");
const format_relative_ts_1 = require("../../infra/format-time/format-relative.ts");
const task_status_access_js_1 = require("../../tasks/task-status-access.js");
const task_status_js_1 = require("../../tasks/task-status.js");
const MAX_VISIBLE_TASKS = 5;
const TASK_STATUS_ICONS = {
    queued: "🟡",
    running: "🟢",
    succeeded: "✅",
    failed: "🔴",
    timed_out: "⏱️",
    cancelled: "⚪️",
    lost: "⚠️",
};
const TASK_RUNTIME_LABELS = {
    subagent: "Subagent",
    acp: "ACP",
    cli: "CLI",
    cron: "Cron",
};
function formatTaskHeadline(snapshot) {
    if (snapshot.totalCount === 0) {
        return "All clear - nothing linked to this session right now.";
    }
    return `Current session: ${snapshot.activeCount} active · ${snapshot.totalCount} total`;
}
function formatAgentFallbackLine(agentId) {
    const snapshot = (0, task_status_js_1.buildTaskStatusSnapshot)((0, task_status_access_js_1.listTasksForAgentIdForStatus)(agentId));
    if (snapshot.totalCount === 0) {
        return undefined;
    }
    return `Agent-local: ${snapshot.activeCount} active · ${snapshot.totalCount} total`;
}
function formatTaskTiming(task) {
    if (task.status === "running") {
        const startedAt = task.startedAt ?? task.createdAt;
        return `elapsed ${(0, format_duration_ts_1.formatDurationCompact)(Date.now() - startedAt, { spaced: true }) ?? "0s"}`;
    }
    if (task.status === "queued") {
        return `queued ${(0, format_relative_ts_1.formatTimeAgo)(Date.now() - task.createdAt)}`;
    }
    const endedAt = task.endedAt ?? task.lastEventAt ?? task.createdAt;
    return `finished ${(0, format_relative_ts_1.formatTimeAgo)(Date.now() - endedAt)}`;
}
function formatTaskDetail(task) {
    return (0, task_status_js_1.formatTaskStatusDetail)(task);
}
function formatVisibleTask(task, index) {
    const title = (0, task_status_js_1.formatTaskStatusTitle)(task);
    const status = task.status.replaceAll("_", " ");
    const timing = formatTaskTiming(task);
    const detail = formatTaskDetail(task);
    const meta = [TASK_RUNTIME_LABELS[task.runtime], status, timing].filter(Boolean).join(" · ");
    const lines = [`${index + 1}. ${TASK_STATUS_ICONS[task.status]} ${title}`, `   ${meta}`];
    if (detail) {
        lines.push(`   ${detail}`);
    }
    return lines.join("\n");
}
function buildTasksText(params) {
    const sessionSnapshot = (0, task_status_js_1.buildTaskStatusSnapshot)((0, task_status_access_js_1.listTasksForSessionKeyForStatus)(params.sessionKey));
    const lines = ["📋 Tasks", formatTaskHeadline(sessionSnapshot)];
    if (sessionSnapshot.totalCount > 0) {
        const visible = sessionSnapshot.visible.slice(0, MAX_VISIBLE_TASKS);
        lines.push("");
        for (const [index, task] of visible.entries()) {
            lines.push(formatVisibleTask(task, index));
            if (index < visible.length - 1) {
                lines.push("");
            }
        }
        const hiddenCount = sessionSnapshot.visible.length - visible.length;
        if (hiddenCount > 0) {
            lines.push("", `+${hiddenCount} more recent task${hiddenCount === 1 ? "" : "s"}`);
        }
        return lines.join("\n");
    }
    const agentFallback = formatAgentFallbackLine(params.agentId);
    if (agentFallback) {
        lines.push(agentFallback);
    }
    return lines.join("\n");
}
async function buildTasksReply(params) {
    const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: params.sessionKey,
        config: params.cfg,
    });
    return {
        text: buildTasksText({
            sessionKey: params.sessionKey,
            agentId,
        }),
    };
}
const handleTasksCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (normalized !== "/tasks" && !normalized.startsWith("/tasks ")) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /tasks from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    if (normalized !== "/tasks") {
        return {
            shouldContinue: false,
            reply: { text: "Usage: /tasks" },
        };
    }
    return {
        shouldContinue: false,
        reply: await buildTasksReply(params),
    };
};
exports.handleTasksCommand = handleTasksCommand;
