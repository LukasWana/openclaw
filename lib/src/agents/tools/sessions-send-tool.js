"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionsSendTool = createSessionsSendTool;
const node_crypto_1 = __importDefault(require("node:crypto"));
const typebox_1 = require("@sinclair/typebox");
const call_js_1 = require("../../gateway/call.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const session_label_js_1 = require("../../sessions/session-label.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const lanes_js_1 = require("../lanes.js");
const run_wait_js_1 = require("../run-wait.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const sessions_send_helpers_js_1 = require("./sessions-send-helpers.js");
const sessions_send_tool_a2a_js_1 = require("./sessions-send-tool.a2a.js");
const SessionsSendToolSchema = typebox_1.Type.Object({
    sessionKey: typebox_1.Type.Optional(typebox_1.Type.String()),
    label: typebox_1.Type.Optional(typebox_1.Type.String({ minLength: 1, maxLength: session_label_js_1.SESSION_LABEL_MAX_LENGTH })),
    agentId: typebox_1.Type.Optional(typebox_1.Type.String({ minLength: 1, maxLength: 64 })),
    message: typebox_1.Type.String(),
    timeoutSeconds: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 0 })),
});
const SESSIONS_SEND_REPLY_HISTORY_LIMIT = 50;
async function startAgentRun(params) {
    try {
        const response = await params.callGateway({
            method: "agent",
            params: params.sendParams,
            timeoutMs: 10000,
        });
        return {
            ok: true,
            runId: typeof response?.runId === "string" && response.runId ? response.runId : params.runId,
        };
    }
    catch (err) {
        const messageText = err instanceof Error ? err.message : typeof err === "string" ? err : "error";
        return {
            ok: false,
            result: (0, common_js_1.jsonResult)({
                runId: params.runId,
                status: "error",
                error: messageText,
                sessionKey: params.sessionKey,
            }),
        };
    }
}
function createSessionsSendTool(opts) {
    return {
        label: "Session Send",
        name: "sessions_send",
        displaySummary: tool_description_presets_js_1.SESSIONS_SEND_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeSessionsSendTool)(),
        parameters: SessionsSendToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const gatewayCall = opts?.callGateway ?? call_js_1.callGateway;
            const message = (0, common_js_1.readStringParam)(params, "message", { required: true });
            const { cfg, mainKey, alias, effectiveRequesterKey, restrictToSpawned } = (0, sessions_helpers_js_1.resolveSessionToolContext)(opts);
            const a2aPolicy = (0, sessions_helpers_js_1.createAgentToAgentPolicy)(cfg);
            const sessionVisibility = (0, sessions_helpers_js_1.resolveEffectiveSessionToolsVisibility)({
                cfg,
                sandboxed: opts?.sandboxed === true,
            });
            const sessionKeyParam = (0, common_js_1.readStringParam)(params, "sessionKey");
            const labelParam = (0, string_coerce_js_1.normalizeOptionalString)((0, common_js_1.readStringParam)(params, "label"));
            const labelAgentIdParam = (0, string_coerce_js_1.normalizeOptionalString)((0, common_js_1.readStringParam)(params, "agentId"));
            if (sessionKeyParam && labelParam) {
                return (0, common_js_1.jsonResult)({
                    runId: node_crypto_1.default.randomUUID(),
                    status: "error",
                    error: "Provide either sessionKey or label (not both).",
                });
            }
            let sessionKey = sessionKeyParam;
            if (!sessionKey && labelParam) {
                const requesterAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(effectiveRequesterKey);
                const requestedAgentId = labelAgentIdParam
                    ? (0, session_key_js_1.normalizeAgentId)(labelAgentIdParam)
                    : undefined;
                if (restrictToSpawned && requestedAgentId && requestedAgentId !== requesterAgentId) {
                    return (0, common_js_1.jsonResult)({
                        runId: node_crypto_1.default.randomUUID(),
                        status: "forbidden",
                        error: "Sandboxed sessions_send label lookup is limited to this agent",
                    });
                }
                if (requesterAgentId && requestedAgentId && requestedAgentId !== requesterAgentId) {
                    if (!a2aPolicy.enabled) {
                        return (0, common_js_1.jsonResult)({
                            runId: node_crypto_1.default.randomUUID(),
                            status: "forbidden",
                            error: "Agent-to-agent messaging is disabled. Set tools.agentToAgent.enabled=true to allow cross-agent sends.",
                        });
                    }
                    if (!a2aPolicy.isAllowed(requesterAgentId, requestedAgentId)) {
                        return (0, common_js_1.jsonResult)({
                            runId: node_crypto_1.default.randomUUID(),
                            status: "forbidden",
                            error: "Agent-to-agent messaging denied by tools.agentToAgent.allow.",
                        });
                    }
                }
                const resolveParams = {
                    label: labelParam,
                    ...(requestedAgentId ? { agentId: requestedAgentId } : {}),
                    ...(restrictToSpawned ? { spawnedBy: effectiveRequesterKey } : {}),
                };
                let resolvedKey = "";
                try {
                    const resolved = await gatewayCall({
                        method: "sessions.resolve",
                        params: resolveParams,
                        timeoutMs: 10000,
                    });
                    resolvedKey = (0, string_coerce_js_1.normalizeOptionalString)(resolved?.key) ?? "";
                }
                catch (err) {
                    const msg = (0, errors_js_1.formatErrorMessage)(err);
                    if (restrictToSpawned) {
                        return (0, common_js_1.jsonResult)({
                            runId: node_crypto_1.default.randomUUID(),
                            status: "forbidden",
                            error: "Session not visible from this sandboxed agent session.",
                        });
                    }
                    return (0, common_js_1.jsonResult)({
                        runId: node_crypto_1.default.randomUUID(),
                        status: "error",
                        error: msg || `No session found with label: ${labelParam}`,
                    });
                }
                if (!resolvedKey) {
                    if (restrictToSpawned) {
                        return (0, common_js_1.jsonResult)({
                            runId: node_crypto_1.default.randomUUID(),
                            status: "forbidden",
                            error: "Session not visible from this sandboxed agent session.",
                        });
                    }
                    return (0, common_js_1.jsonResult)({
                        runId: node_crypto_1.default.randomUUID(),
                        status: "error",
                        error: `No session found with label: ${labelParam}`,
                    });
                }
                sessionKey = resolvedKey;
            }
            if (!sessionKey) {
                return (0, common_js_1.jsonResult)({
                    runId: node_crypto_1.default.randomUUID(),
                    status: "error",
                    error: "Either sessionKey or label is required",
                });
            }
            const resolvedSession = await (0, sessions_helpers_js_1.resolveSessionReference)({
                sessionKey,
                alias,
                mainKey,
                requesterInternalKey: effectiveRequesterKey,
                restrictToSpawned,
            });
            if (!resolvedSession.ok) {
                return (0, common_js_1.jsonResult)({
                    runId: node_crypto_1.default.randomUUID(),
                    status: resolvedSession.status,
                    error: resolvedSession.error,
                });
            }
            const visibleSession = await (0, sessions_helpers_js_1.resolveVisibleSessionReference)({
                resolvedSession,
                requesterSessionKey: effectiveRequesterKey,
                restrictToSpawned,
                visibilitySessionKey: sessionKey,
            });
            if (!visibleSession.ok) {
                return (0, common_js_1.jsonResult)({
                    runId: node_crypto_1.default.randomUUID(),
                    status: visibleSession.status,
                    error: visibleSession.error,
                    sessionKey: visibleSession.displayKey,
                });
            }
            // Normalize sessionKey/sessionId input into a canonical session key.
            const resolvedKey = visibleSession.key;
            const displayKey = visibleSession.displayKey;
            const timeoutSeconds = typeof params.timeoutSeconds === "number" && Number.isFinite(params.timeoutSeconds)
                ? Math.max(0, Math.floor(params.timeoutSeconds))
                : 30;
            const timeoutMs = timeoutSeconds * 1000;
            const announceTimeoutMs = timeoutSeconds === 0 ? 30000 : timeoutMs;
            const idempotencyKey = node_crypto_1.default.randomUUID();
            let runId = idempotencyKey;
            const visibilityGuard = await (0, sessions_helpers_js_1.createSessionVisibilityGuard)({
                action: "send",
                requesterSessionKey: effectiveRequesterKey,
                visibility: sessionVisibility,
                a2aPolicy,
            });
            const access = visibilityGuard.check(resolvedKey);
            if (!access.allowed) {
                return (0, common_js_1.jsonResult)({
                    runId: node_crypto_1.default.randomUUID(),
                    status: access.status,
                    error: access.error,
                    sessionKey: displayKey,
                });
            }
            // Capture the pre-run assistant snapshot before starting the nested run.
            // Fast in-process test doubles and short-circuit agent paths can finish
            // before we reach the post-run read, which would otherwise make the new
            // reply look like the baseline and hide it from the caller.
            const baselineReply = timeoutSeconds === 0
                ? undefined
                : await (0, run_wait_js_1.readLatestAssistantReplySnapshot)({
                    sessionKey: resolvedKey,
                    limit: SESSIONS_SEND_REPLY_HISTORY_LIMIT,
                    callGateway: gatewayCall,
                });
            const agentMessageContext = (0, sessions_send_helpers_js_1.buildAgentToAgentMessageContext)({
                requesterSessionKey: opts?.agentSessionKey,
                requesterChannel: opts?.agentChannel,
                targetSessionKey: displayKey,
            });
            const sendParams = {
                message,
                sessionKey: resolvedKey,
                idempotencyKey,
                deliver: false,
                channel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                lane: lanes_js_1.AGENT_LANE_NESTED,
                extraSystemPrompt: agentMessageContext,
                inputProvenance: {
                    kind: "inter_session",
                    sourceSessionKey: opts?.agentSessionKey,
                    sourceChannel: opts?.agentChannel,
                    sourceTool: "sessions_send",
                },
            };
            const requesterSessionKey = opts?.agentSessionKey;
            const requesterChannel = opts?.agentChannel;
            const maxPingPongTurns = (0, sessions_send_helpers_js_1.resolvePingPongTurns)(cfg);
            const delivery = { status: "pending", mode: "announce" };
            const startA2AFlow = (roundOneReply, waitRunId) => {
                void (0, sessions_send_tool_a2a_js_1.runSessionsSendA2AFlow)({
                    targetSessionKey: resolvedKey,
                    displayKey,
                    message,
                    announceTimeoutMs,
                    maxPingPongTurns,
                    requesterSessionKey,
                    requesterChannel,
                    roundOneReply,
                    waitRunId,
                });
            };
            if (timeoutSeconds === 0) {
                const start = await startAgentRun({
                    callGateway: gatewayCall,
                    runId,
                    sendParams,
                    sessionKey: displayKey,
                });
                if (!start.ok) {
                    return start.result;
                }
                runId = start.runId;
                startA2AFlow(undefined, runId);
                return (0, common_js_1.jsonResult)({
                    runId,
                    status: "accepted",
                    sessionKey: displayKey,
                    delivery,
                });
            }
            const start = await startAgentRun({
                callGateway: gatewayCall,
                runId,
                sendParams,
                sessionKey: displayKey,
            });
            if (!start.ok) {
                return start.result;
            }
            runId = start.runId;
            const result = await (0, run_wait_js_1.waitForAgentRunAndReadUpdatedAssistantReply)({
                runId,
                sessionKey: resolvedKey,
                timeoutMs,
                limit: SESSIONS_SEND_REPLY_HISTORY_LIMIT,
                baseline: baselineReply,
                callGateway: gatewayCall,
            });
            if (result.status === "timeout") {
                return (0, common_js_1.jsonResult)({
                    runId,
                    status: "timeout",
                    error: result.error,
                    sessionKey: displayKey,
                });
            }
            if (result.status === "error") {
                return (0, common_js_1.jsonResult)({
                    runId,
                    status: "error",
                    error: result.error ?? "agent error",
                    sessionKey: displayKey,
                });
            }
            const reply = result.replyText;
            startA2AFlow(reply ?? undefined);
            return (0, common_js_1.jsonResult)({
                runId,
                status: "ok",
                reply,
                sessionKey: displayKey,
                delivery,
            });
        },
    };
}
