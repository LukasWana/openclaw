"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGENT_INTERNAL_EVENT_STATUSES = exports.AGENT_INTERNAL_EVENT_SOURCES = exports.AGENT_INTERNAL_EVENT_TYPE_TASK_COMPLETION = void 0;
exports.AGENT_INTERNAL_EVENT_TYPE_TASK_COMPLETION = "task_completion";
exports.AGENT_INTERNAL_EVENT_SOURCES = [
    "subagent",
    "cron",
    "video_generation",
    "music_generation",
];
exports.AGENT_INTERNAL_EVENT_STATUSES = ["ok", "timeout", "error", "unknown"];
