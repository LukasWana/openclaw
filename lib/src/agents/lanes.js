"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGENT_LANE_SUBAGENT = exports.AGENT_LANE_NESTED = void 0;
exports.resolveNestedAgentLane = resolveNestedAgentLane;
exports.AGENT_LANE_NESTED = "nested" /* CommandLane.Nested */;
exports.AGENT_LANE_SUBAGENT = "subagent" /* CommandLane.Subagent */;
function resolveNestedAgentLane(lane) {
    const trimmed = lane?.trim();
    // Nested agent runs should not inherit the cron execution lane. Cron jobs
    // already occupy that lane while they dispatch inner work.
    if (!trimmed || trimmed === "cron") {
        return exports.AGENT_LANE_NESTED;
    }
    return trimmed;
}
