"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH = exports.DEFAULT_SUBAGENT_MAX_CONCURRENT = exports.DEFAULT_AGENT_MAX_CONCURRENT = void 0;
exports.resolveAgentMaxConcurrent = resolveAgentMaxConcurrent;
exports.resolveSubagentMaxConcurrent = resolveSubagentMaxConcurrent;
exports.DEFAULT_AGENT_MAX_CONCURRENT = 4;
exports.DEFAULT_SUBAGENT_MAX_CONCURRENT = 8;
// Keep depth-1 subagents as leaves unless config explicitly opts into nesting.
exports.DEFAULT_SUBAGENT_MAX_SPAWN_DEPTH = 1;
function resolveAgentMaxConcurrent(cfg) {
    const raw = cfg?.agents?.defaults?.maxConcurrent;
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.max(1, Math.floor(raw));
    }
    return exports.DEFAULT_AGENT_MAX_CONCURRENT;
}
function resolveSubagentMaxConcurrent(cfg) {
    const raw = cfg?.agents?.defaults?.subagents?.maxConcurrent;
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.max(1, Math.floor(raw));
    }
    return exports.DEFAULT_SUBAGENT_MAX_CONCURRENT;
}
