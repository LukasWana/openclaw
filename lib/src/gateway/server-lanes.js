"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyGatewayLaneConcurrency = applyGatewayLaneConcurrency;
const agent_limits_js_1 = require("../config/agent-limits.js");
const command_queue_js_1 = require("../process/command-queue.js");
function applyGatewayLaneConcurrency(cfg) {
    (0, command_queue_js_1.setCommandLaneConcurrency)("cron" /* CommandLane.Cron */, cfg.cron?.maxConcurrentRuns ?? 1);
    (0, command_queue_js_1.setCommandLaneConcurrency)("main" /* CommandLane.Main */, (0, agent_limits_js_1.resolveAgentMaxConcurrent)(cfg));
    (0, command_queue_js_1.setCommandLaneConcurrency)("subagent" /* CommandLane.Subagent */, (0, agent_limits_js_1.resolveSubagentMaxConcurrent)(cfg));
}
