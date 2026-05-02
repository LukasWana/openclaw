"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.runSessionsSendA2AFlow = runSessionsSendA2AFlow;
const node_crypto_1 = __importDefault(require("node:crypto"));
const errors_js_1 = require("../../infra/errors.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const lanes_js_1 = require("../lanes.js");
const run_wait_js_1 = require("../run-wait.js");
const agent_step_js_1 = require("./agent-step.js");
const sessions_announce_target_js_1 = require("./sessions-announce-target.js");
const sessions_send_helpers_js_1 = require("./sessions-send-helpers.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/sessions-send");
const defaultSessionsSendA2ADeps = {
    callGateway: async (opts) => {
        const { callGateway } = await Promise.resolve().then(() => __importStar(require("../../gateway/call.js")));
        return callGateway(opts);
    },
};
let sessionsSendA2ADeps = defaultSessionsSendA2ADeps;
async function runSessionsSendA2AFlow(params) {
    const runContextId = params.waitRunId ?? "unknown";
    try {
        let primaryReply = params.roundOneReply;
        let latestReply = params.roundOneReply;
        if (!primaryReply && params.waitRunId) {
            const wait = await (0, run_wait_js_1.waitForAgentRun)({
                runId: params.waitRunId,
                timeoutMs: Math.min(params.announceTimeoutMs, 60000),
                callGateway: sessionsSendA2ADeps.callGateway,
            });
            if (wait.status === "ok") {
                primaryReply = await (0, run_wait_js_1.readLatestAssistantReply)({
                    sessionKey: params.targetSessionKey,
                });
                latestReply = primaryReply;
            }
        }
        if (!latestReply) {
            return;
        }
        const announceTarget = await (0, sessions_announce_target_js_1.resolveAnnounceTarget)({
            sessionKey: params.targetSessionKey,
            displayKey: params.displayKey,
        });
        const targetChannel = announceTarget?.channel ?? "unknown";
        if (params.maxPingPongTurns > 0 &&
            params.requesterSessionKey &&
            params.requesterSessionKey !== params.targetSessionKey) {
            let currentSessionKey = params.requesterSessionKey;
            let nextSessionKey = params.targetSessionKey;
            let incomingMessage = latestReply;
            for (let turn = 1; turn <= params.maxPingPongTurns; turn += 1) {
                const currentRole = currentSessionKey === params.requesterSessionKey ? "requester" : "target";
                const replyPrompt = (0, sessions_send_helpers_js_1.buildAgentToAgentReplyContext)({
                    requesterSessionKey: params.requesterSessionKey,
                    requesterChannel: params.requesterChannel,
                    targetSessionKey: params.displayKey,
                    targetChannel,
                    currentRole,
                    turn,
                    maxTurns: params.maxPingPongTurns,
                });
                const replyText = await (0, agent_step_js_1.runAgentStep)({
                    sessionKey: currentSessionKey,
                    message: incomingMessage,
                    extraSystemPrompt: replyPrompt,
                    timeoutMs: params.announceTimeoutMs,
                    lane: lanes_js_1.AGENT_LANE_NESTED,
                    sourceSessionKey: nextSessionKey,
                    sourceChannel: nextSessionKey === params.requesterSessionKey ? params.requesterChannel : targetChannel,
                    sourceTool: "sessions_send",
                });
                if (!replyText || (0, sessions_send_helpers_js_1.isReplySkip)(replyText)) {
                    break;
                }
                latestReply = replyText;
                incomingMessage = replyText;
                const swap = currentSessionKey;
                currentSessionKey = nextSessionKey;
                nextSessionKey = swap;
            }
        }
        const announcePrompt = (0, sessions_send_helpers_js_1.buildAgentToAgentAnnounceContext)({
            requesterSessionKey: params.requesterSessionKey,
            requesterChannel: params.requesterChannel,
            targetSessionKey: params.displayKey,
            targetChannel,
            originalMessage: params.message,
            roundOneReply: primaryReply,
            latestReply,
        });
        const announceReply = await (0, agent_step_js_1.runAgentStep)({
            sessionKey: params.targetSessionKey,
            message: "Agent-to-agent announce step.",
            extraSystemPrompt: announcePrompt,
            timeoutMs: params.announceTimeoutMs,
            lane: lanes_js_1.AGENT_LANE_NESTED,
            sourceSessionKey: params.requesterSessionKey,
            sourceChannel: params.requesterChannel,
            sourceTool: "sessions_send",
        });
        if (announceTarget && announceReply && announceReply.trim() && !(0, sessions_send_helpers_js_1.isAnnounceSkip)(announceReply)) {
            try {
                await sessionsSendA2ADeps.callGateway({
                    method: "send",
                    params: {
                        to: announceTarget.to,
                        message: announceReply.trim(),
                        channel: announceTarget.channel,
                        accountId: announceTarget.accountId,
                        threadId: announceTarget.threadId,
                        idempotencyKey: node_crypto_1.default.randomUUID(),
                    },
                    timeoutMs: 10000,
                });
            }
            catch (err) {
                log.warn("sessions_send announce delivery failed", {
                    runId: runContextId,
                    channel: announceTarget.channel,
                    to: announceTarget.to,
                    error: (0, errors_js_1.formatErrorMessage)(err),
                });
            }
        }
    }
    catch (err) {
        log.warn("sessions_send announce flow failed", {
            runId: runContextId,
            error: (0, errors_js_1.formatErrorMessage)(err),
        });
    }
}
exports.__testing = {
    setDepsForTest(overrides) {
        sessionsSendA2ADeps = overrides
            ? {
                ...defaultSessionsSendA2ADeps,
                ...overrides,
            }
            : defaultSessionsSendA2ADeps;
    },
};
