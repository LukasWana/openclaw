"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UPDATE_PLAN_TOOL_DISPLAY_SUMMARY = exports.SESSION_STATUS_TOOL_DISPLAY_SUMMARY = exports.SESSIONS_SPAWN_TOOL_DISPLAY_SUMMARY = exports.SESSIONS_SEND_TOOL_DISPLAY_SUMMARY = exports.SESSIONS_HISTORY_TOOL_DISPLAY_SUMMARY = exports.SESSIONS_LIST_TOOL_DISPLAY_SUMMARY = exports.CRON_TOOL_DISPLAY_SUMMARY = exports.PROCESS_TOOL_DISPLAY_SUMMARY = exports.EXEC_TOOL_DISPLAY_SUMMARY = void 0;
exports.describeSessionsListTool = describeSessionsListTool;
exports.describeSessionsHistoryTool = describeSessionsHistoryTool;
exports.describeSessionsSendTool = describeSessionsSendTool;
exports.describeSessionsSpawnTool = describeSessionsSpawnTool;
exports.describeSessionStatusTool = describeSessionStatusTool;
exports.describeUpdatePlanTool = describeUpdatePlanTool;
exports.EXEC_TOOL_DISPLAY_SUMMARY = "Run shell commands that start now.";
exports.PROCESS_TOOL_DISPLAY_SUMMARY = "Inspect and control running exec sessions.";
exports.CRON_TOOL_DISPLAY_SUMMARY = "Schedule cron jobs, reminders, and wake events.";
exports.SESSIONS_LIST_TOOL_DISPLAY_SUMMARY = "List visible sessions and optional recent messages.";
exports.SESSIONS_HISTORY_TOOL_DISPLAY_SUMMARY = "Read sanitized message history for a visible session.";
exports.SESSIONS_SEND_TOOL_DISPLAY_SUMMARY = "Send a message to another visible session.";
exports.SESSIONS_SPAWN_TOOL_DISPLAY_SUMMARY = "Spawn sub-agent or ACP sessions.";
exports.SESSION_STATUS_TOOL_DISPLAY_SUMMARY = "Show session status, usage, and model state.";
exports.UPDATE_PLAN_TOOL_DISPLAY_SUMMARY = "Track a short structured work plan.";
function describeSessionsListTool() {
    return [
        "List visible sessions with optional filters for kind, recent activity, and last messages.",
        "Use this to discover a target session before calling sessions_history or sessions_send.",
    ].join(" ");
}
function describeSessionsHistoryTool() {
    return [
        "Fetch sanitized message history for a visible session.",
        "Supports limits and optional tool messages; use this to inspect another session before replying, debugging, or resuming work.",
    ].join(" ");
}
function describeSessionsSendTool() {
    return [
        "Send a message into another visible session by sessionKey or label.",
        "Use this to delegate follow-up work to an existing session; waits for the target run and returns the updated assistant reply when available.",
    ].join(" ");
}
function describeSessionsSpawnTool() {
    return [
        'Spawn an isolated session with `runtime="subagent"` or `runtime="acp"`.',
        '`mode="run"` is one-shot and `mode="session"` is persistent or thread-bound.',
        "Subagents inherit the parent workspace directory automatically.",
        "Use this when the work should happen in a fresh child session instead of the current one.",
    ].join(" ");
}
function describeSessionStatusTool() {
    return [
        "Show a /status-equivalent session status card for the current or another visible session, including usage, time, cost when available, and linked background task context.",
        "Optional `model` sets a per-session model override; `model=default` resets overrides.",
        "Use this for questions like what model is active or how a session is configured.",
    ].join(" ");
}
function describeUpdatePlanTool() {
    return [
        "Update the current structured work plan for this run.",
        "Use this for non-trivial multi-step work so the plan stays current while execution continues.",
        "Keep steps short, mark at most one step as `in_progress`, and skip this tool for simple one-step tasks.",
    ].join(" ");
}
