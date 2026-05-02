"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isReplySkip = exports.isAnnounceSkip = exports.REPLY_SKIP_TOKEN = exports.ANNOUNCE_SKIP_TOKEN = void 0;
exports.resolveAnnounceTargetFromKey = resolveAnnounceTargetFromKey;
exports.buildAgentToAgentMessageContext = buildAgentToAgentMessageContext;
exports.buildAgentToAgentReplyContext = buildAgentToAgentReplyContext;
exports.buildAgentToAgentAnnounceContext = buildAgentToAgentAnnounceContext;
exports.resolvePingPongTurns = resolvePingPongTurns;
const index_js_1 = require("../../channels/plugins/index.js");
const session_conversation_js_1 = require("../../channels/plugins/session-conversation.js");
const registry_js_1 = require("../../channels/registry.js");
const sessions_send_tokens_js_1 = require("./sessions-send-tokens.js");
var sessions_send_tokens_js_2 = require("./sessions-send-tokens.js");
Object.defineProperty(exports, "ANNOUNCE_SKIP_TOKEN", { enumerable: true, get: function () { return sessions_send_tokens_js_2.ANNOUNCE_SKIP_TOKEN; } });
Object.defineProperty(exports, "REPLY_SKIP_TOKEN", { enumerable: true, get: function () { return sessions_send_tokens_js_2.REPLY_SKIP_TOKEN; } });
Object.defineProperty(exports, "isAnnounceSkip", { enumerable: true, get: function () { return sessions_send_tokens_js_2.isAnnounceSkip; } });
Object.defineProperty(exports, "isReplySkip", { enumerable: true, get: function () { return sessions_send_tokens_js_2.isReplySkip; } });
const DEFAULT_PING_PONG_TURNS = 5;
const MAX_PING_PONG_TURNS = 5;
function resolveAnnounceTargetFromKey(sessionKey) {
    const parsed = (0, session_conversation_js_1.resolveSessionConversationRef)(sessionKey);
    if (!parsed) {
        return null;
    }
    const normalizedChannel = (0, index_js_1.normalizeChannelId)(parsed.channel) ?? (0, registry_js_1.normalizeChannelId)(parsed.channel);
    const channel = normalizedChannel ?? parsed.channel;
    const plugin = normalizedChannel ? (0, index_js_1.getChannelPlugin)(normalizedChannel) : null;
    const genericTarget = parsed.kind === "channel" ? `channel:${parsed.id}` : `group:${parsed.id}`;
    const normalized = plugin?.messaging?.resolveSessionTarget?.({
        kind: parsed.kind,
        id: parsed.id,
        threadId: parsed.threadId,
    }) ?? plugin?.messaging?.normalizeTarget?.(genericTarget);
    return {
        channel,
        to: normalized ?? (normalizedChannel ? genericTarget : parsed.id),
        threadId: parsed.threadId,
    };
}
function buildAgentSessionLines(params) {
    return [
        params.requesterSessionKey
            ? `Agent 1 (requester) session: ${params.requesterSessionKey}.`
            : undefined,
        params.requesterChannel
            ? `Agent 1 (requester) channel: ${params.requesterChannel}.`
            : undefined,
        `Agent 2 (target) session: ${params.targetSessionKey}.`,
        params.targetChannel ? `Agent 2 (target) channel: ${params.targetChannel}.` : undefined,
    ].filter((line) => Boolean(line));
}
function buildAgentToAgentMessageContext(params) {
    const lines = ["Agent-to-agent message context:", ...buildAgentSessionLines(params)].filter(Boolean);
    return lines.join("\n");
}
function buildAgentToAgentReplyContext(params) {
    const currentLabel = params.currentRole === "requester" ? "Agent 1 (requester)" : "Agent 2 (target)";
    const lines = [
        "Agent-to-agent reply step:",
        `Current agent: ${currentLabel}.`,
        `Turn ${params.turn} of ${params.maxTurns}.`,
        ...buildAgentSessionLines(params),
        `If you want to stop the ping-pong, reply exactly "${sessions_send_tokens_js_1.REPLY_SKIP_TOKEN}".`,
    ].filter(Boolean);
    return lines.join("\n");
}
function buildAgentToAgentAnnounceContext(params) {
    const lines = [
        "Agent-to-agent announce step:",
        ...buildAgentSessionLines(params),
        `Original request: ${params.originalMessage}`,
        params.roundOneReply
            ? `Round 1 reply: ${params.roundOneReply}`
            : "Round 1 reply: (not available).",
        params.latestReply ? `Latest reply: ${params.latestReply}` : "Latest reply: (not available).",
        `If you want to remain silent, reply exactly "${sessions_send_tokens_js_1.ANNOUNCE_SKIP_TOKEN}".`,
        "Any other reply will be posted to the target channel.",
        "After this reply, the agent-to-agent conversation is over.",
    ].filter(Boolean);
    return lines.join("\n");
}
function resolvePingPongTurns(cfg) {
    const raw = cfg?.session?.agentToAgent?.maxPingPongTurns;
    const fallback = DEFAULT_PING_PONG_TURNS;
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return fallback;
    }
    const rounded = Math.floor(raw);
    return Math.max(0, Math.min(MAX_PING_PONG_TURNS, rounded));
}
