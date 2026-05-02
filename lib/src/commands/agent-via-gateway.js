"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.agentViaGatewayCommand = agentViaGatewayCommand;
exports.agentCliCommand = agentCliCommand;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const command_format_js_1 = require("../cli/command-format.js");
const progress_js_1 = require("../cli/progress.js");
const config_js_1 = require("../config/config.js");
const call_js_1 = require("../gateway/call.js");
const client_info_js_1 = require("../gateway/protocol/client-info.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const agent_js_1 = require("./agent.js");
const session_js_1 = require("./agent/session.js");
const NO_GATEWAY_TIMEOUT_MS = 2147000000;
function parseTimeoutSeconds(opts) {
    const raw = opts.timeout !== undefined
        ? Number.parseInt(opts.timeout, 10)
        : (opts.cfg.agents?.defaults?.timeoutSeconds ?? 600);
    if (Number.isNaN(raw) || raw < 0) {
        throw new Error("--timeout must be a non-negative integer (seconds; 0 means no timeout)");
    }
    return raw;
}
function formatPayloadForLog(payload) {
    const parts = (0, reply_payload_1.resolveSendableOutboundReplyParts)({
        text: payload.text,
        mediaUrls: payload.mediaUrls,
        mediaUrl: typeof payload.mediaUrl === "string" ? payload.mediaUrl : undefined,
    });
    const lines = [];
    if (parts.text) {
        lines.push(parts.text.trimEnd());
    }
    for (const url of parts.mediaUrls) {
        lines.push(`MEDIA:${url}`);
    }
    return lines.join("\n").trimEnd();
}
async function agentViaGatewayCommand(opts, runtime) {
    const body = (opts.message ?? "").trim();
    if (!body) {
        throw new Error("Message (--message) is required");
    }
    if (!opts.to && !opts.sessionId && !opts.agent) {
        throw new Error("Pass --to <E.164>, --session-id, or --agent to choose a session");
    }
    const cfg = (0, config_js_1.loadConfig)();
    const agentIdRaw = opts.agent?.trim();
    const agentId = agentIdRaw ? (0, session_key_js_1.normalizeAgentId)(agentIdRaw) : undefined;
    if (agentId) {
        const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
        if (!knownAgents.includes(agentId)) {
            throw new Error(`Unknown agent id "${agentIdRaw}". Use "${(0, command_format_js_1.formatCliCommand)("openclaw agents list")}" to see configured agents.`);
        }
    }
    const timeoutSeconds = parseTimeoutSeconds({ cfg, timeout: opts.timeout });
    const gatewayTimeoutMs = timeoutSeconds === 0
        ? NO_GATEWAY_TIMEOUT_MS // no timeout (timer-safe max)
        : Math.max(10000, (timeoutSeconds + 30) * 1000);
    const sessionKey = (0, session_js_1.resolveSessionKeyForRequest)({
        cfg,
        agentId,
        to: opts.to,
        sessionId: opts.sessionId,
    }).sessionKey;
    const channel = (0, message_channel_js_1.normalizeMessageChannel)(opts.channel);
    const idempotencyKey = (0, string_coerce_js_1.normalizeOptionalString)(opts.runId) || (0, call_js_1.randomIdempotencyKey)();
    const response = await (0, progress_js_1.withProgress)({
        label: "Waiting for agent reply…",
        indeterminate: true,
        enabled: opts.json !== true,
    }, async () => await (0, call_js_1.callGateway)({
        method: "agent",
        params: {
            message: body,
            agentId,
            to: opts.to,
            replyTo: opts.replyTo,
            sessionId: opts.sessionId,
            sessionKey,
            thinking: opts.thinking,
            deliver: Boolean(opts.deliver),
            channel,
            replyChannel: opts.replyChannel,
            replyAccountId: opts.replyAccount,
            bestEffortDeliver: opts.bestEffortDeliver,
            timeout: timeoutSeconds,
            lane: opts.lane,
            extraSystemPrompt: opts.extraSystemPrompt,
            idempotencyKey,
        },
        expectFinal: true,
        timeoutMs: gatewayTimeoutMs,
        clientName: client_info_js_1.GATEWAY_CLIENT_NAMES.CLI,
        mode: client_info_js_1.GATEWAY_CLIENT_MODES.CLI,
    }));
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, response);
        return response;
    }
    const result = response?.result;
    const payloads = result?.payloads ?? [];
    if (payloads.length === 0) {
        runtime.log(response?.summary ? response.summary : "No reply from agent.");
        return response;
    }
    for (const payload of payloads) {
        const out = formatPayloadForLog(payload);
        if (out) {
            runtime.log(out);
        }
    }
    return response;
}
async function agentCliCommand(opts, runtime, deps) {
    const localOpts = {
        ...opts,
        agentId: opts.agent,
        replyAccountId: opts.replyAccount,
        cleanupBundleMcpOnRunEnd: opts.local === true,
    };
    if (opts.local === true) {
        return await (0, agent_js_1.agentCommand)(localOpts, runtime, deps);
    }
    try {
        return await agentViaGatewayCommand(opts, runtime);
    }
    catch (err) {
        runtime.error?.(`Gateway agent failed; falling back to embedded: ${String(err)}`);
        return await (0, agent_js_1.agentCommand)(localOpts, runtime, deps);
    }
}
