"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startGatewayEventSubscriptions = startGatewayEventSubscriptions;
const agent_events_js_1 = require("../infra/agent-events.js");
const heartbeat_events_js_1 = require("../infra/heartbeat-events.js");
const session_lifecycle_events_js_1 = require("../sessions/session-lifecycle-events.js");
const transcript_events_js_1 = require("../sessions/transcript-events.js");
const server_chat_js_1 = require("./server-chat.js");
const server_session_events_js_1 = require("./server-session-events.js");
function startGatewayEventSubscriptions(params) {
    const agentUnsub = params.minimalTestGateway
        ? null
        : (0, agent_events_js_1.onAgentEvent)((0, server_chat_js_1.createAgentEventHandler)({
            broadcast: params.broadcast,
            broadcastToConnIds: params.broadcastToConnIds,
            nodeSendToSession: params.nodeSendToSession,
            agentRunSeq: params.agentRunSeq,
            chatRunState: params.chatRunState,
            resolveSessionKeyForRun: params.resolveSessionKeyForRun,
            clearAgentRunContext: params.clearAgentRunContext,
            toolEventRecipients: params.toolEventRecipients,
            sessionEventSubscribers: params.sessionEventSubscribers,
            isChatSendRunActive: (runId) => params.chatAbortControllers.has(runId),
        }));
    const heartbeatUnsub = params.minimalTestGateway
        ? null
        : (0, heartbeat_events_js_1.onHeartbeatEvent)((evt) => {
            params.broadcast("heartbeat", evt, { dropIfSlow: true });
        });
    const transcriptUnsub = params.minimalTestGateway
        ? null
        : (0, transcript_events_js_1.onSessionTranscriptUpdate)((0, server_session_events_js_1.createTranscriptUpdateBroadcastHandler)({
            broadcastToConnIds: params.broadcastToConnIds,
            sessionEventSubscribers: params.sessionEventSubscribers,
            sessionMessageSubscribers: params.sessionMessageSubscribers,
        }));
    const lifecycleUnsub = params.minimalTestGateway
        ? null
        : (0, session_lifecycle_events_js_1.onSessionLifecycleEvent)((0, server_session_events_js_1.createLifecycleEventBroadcastHandler)({
            broadcastToConnIds: params.broadcastToConnIds,
            sessionEventSubscribers: params.sessionEventSubscribers,
        }));
    return {
        agentUnsub,
        heartbeatUnsub,
        transcriptUnsub,
        lifecycleUnsub,
    };
}
