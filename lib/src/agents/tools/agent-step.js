"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.readLatestAssistantReply = void 0;
exports.runAgentStep = runAgentStep;
const node_crypto_1 = __importDefault(require("node:crypto"));
const call_js_1 = require("../../gateway/call.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const lanes_js_1 = require("../lanes.js");
const run_wait_js_1 = require("../run-wait.js");
var run_wait_js_2 = require("../run-wait.js");
Object.defineProperty(exports, "readLatestAssistantReply", { enumerable: true, get: function () { return run_wait_js_2.readLatestAssistantReply; } });
const defaultAgentStepDeps = {
    callGateway: call_js_1.callGateway,
};
let agentStepDeps = defaultAgentStepDeps;
async function runAgentStep(params) {
    const stepIdem = node_crypto_1.default.randomUUID();
    const response = await agentStepDeps.callGateway({
        method: "agent",
        params: {
            message: params.message,
            sessionKey: params.sessionKey,
            idempotencyKey: stepIdem,
            deliver: false,
            channel: params.channel ?? message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            lane: params.lane ?? lanes_js_1.AGENT_LANE_NESTED,
            extraSystemPrompt: params.extraSystemPrompt,
            inputProvenance: {
                kind: "inter_session",
                sourceSessionKey: params.sourceSessionKey,
                sourceChannel: params.sourceChannel,
                sourceTool: params.sourceTool ?? "sessions_send",
            },
        },
        timeoutMs: 10000,
    });
    const stepRunId = typeof response?.runId === "string" && response.runId ? response.runId : "";
    const resolvedRunId = stepRunId || stepIdem;
    const result = await (0, run_wait_js_1.waitForAgentRunAndReadUpdatedAssistantReply)({
        runId: resolvedRunId,
        sessionKey: params.sessionKey,
        timeoutMs: Math.min(params.timeoutMs, 60000),
    });
    if (result.status !== "ok") {
        return undefined;
    }
    return result.replyText;
}
exports.__testing = {
    setDepsForTest(overrides) {
        agentStepDeps = overrides
            ? {
                ...defaultAgentStepDeps,
                ...overrides,
            }
            : defaultAgentStepDeps;
    },
};
