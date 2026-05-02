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
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMessage = sendMessage;
exports.sendPoll = sendPoll;
const polls_js_1 = require("../../polls.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const channel_resolution_js_1 = require("./channel-resolution.js");
const channel_selection_js_1 = require("./channel-selection.js");
const deliver_js_1 = require("./deliver.js");
const payloads_js_1 = require("./payloads.js");
const session_context_js_1 = require("./session-context.js");
const targets_js_1 = require("./targets.js");
let messageConfigRuntimePromise = null;
let messageGatewayRuntimePromise = null;
function loadMessageConfigRuntime() {
    messageConfigRuntimePromise ?? (messageConfigRuntimePromise = Promise.resolve().then(() => __importStar(require("./message.config.runtime.js"))));
    return messageConfigRuntimePromise;
}
function loadMessageGatewayRuntime() {
    messageGatewayRuntimePromise ?? (messageGatewayRuntimePromise = Promise.resolve().then(() => __importStar(require("./message.gateway.runtime.js"))));
    return messageGatewayRuntimePromise;
}
function buildMessagePollResult(params) {
    return {
        channel: params.channel,
        to: params.to,
        question: params.normalized.question,
        options: params.normalized.options,
        maxSelections: params.normalized.maxSelections,
        durationSeconds: params.normalized.durationSeconds ?? null,
        durationHours: params.normalized.durationHours ?? null,
        via: "gateway",
        ...(params.dryRun ? { dryRun: true } : { result: params.result }),
    };
}
async function resolveRequiredChannel(params) {
    return (await (0, channel_selection_js_1.resolveMessageChannelSelection)({
        cfg: params.cfg,
        channel: params.channel,
    })).channel;
}
function resolveRequiredPlugin(channel, cfg) {
    const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({ channel, cfg });
    if (!plugin) {
        throw new Error(`Unknown channel: ${channel}`);
    }
    return plugin;
}
function resolveGatewayOptions(opts) {
    // Security: backend callers (tools/agents) must not accept user-controlled gateway URLs.
    // Use config-derived gateway target only.
    const url = opts?.mode === message_channel_js_1.GATEWAY_CLIENT_MODES.BACKEND ||
        opts?.clientName === message_channel_js_1.GATEWAY_CLIENT_NAMES.GATEWAY_CLIENT
        ? undefined
        : opts?.url;
    return {
        url,
        token: opts?.token,
        timeoutMs: typeof opts?.timeoutMs === "number" && Number.isFinite(opts.timeoutMs)
            ? Math.max(1, Math.floor(opts.timeoutMs))
            : 10000,
        clientName: opts?.clientName ?? message_channel_js_1.GATEWAY_CLIENT_NAMES.CLI,
        clientDisplayName: opts?.clientDisplayName,
        mode: opts?.mode ?? message_channel_js_1.GATEWAY_CLIENT_MODES.CLI,
    };
}
async function callMessageGateway(params) {
    const { callGatewayLeastPrivilege } = await loadMessageGatewayRuntime();
    const gateway = resolveGatewayOptions(params.gateway);
    return await callGatewayLeastPrivilege({
        url: gateway.url,
        token: gateway.token,
        method: params.method,
        params: params.params,
        timeoutMs: gateway.timeoutMs,
        clientName: gateway.clientName,
        clientDisplayName: gateway.clientDisplayName,
        mode: gateway.mode,
    });
}
async function resolveMessageConfig(cfg) {
    if (cfg) {
        return cfg;
    }
    const { loadConfig } = await loadMessageConfigRuntime();
    return loadConfig();
}
async function resolveGatewayIdempotencyKey(idempotencyKey) {
    if (idempotencyKey) {
        return idempotencyKey;
    }
    const { randomIdempotencyKey } = await loadMessageGatewayRuntime();
    return randomIdempotencyKey();
}
async function sendMessage(params) {
    const cfg = await resolveMessageConfig(params.cfg);
    const channel = await resolveRequiredChannel({ cfg, channel: params.channel });
    const plugin = resolveRequiredPlugin(channel, cfg);
    const deliveryMode = plugin.outbound?.deliveryMode ?? "direct";
    const outboundPlan = (0, payloads_js_1.createOutboundPayloadPlan)([
        {
            text: params.content,
            mediaUrl: params.mediaUrl,
            mediaUrls: params.mediaUrls,
        },
    ]);
    const normalizedPayloads = (0, payloads_js_1.projectOutboundPayloadPlanForDelivery)(outboundPlan);
    const mirrorProjection = (0, payloads_js_1.projectOutboundPayloadPlanForMirror)(outboundPlan);
    const mirrorText = mirrorProjection.text;
    const mirrorMediaUrls = mirrorProjection.mediaUrls;
    const primaryMediaUrl = mirrorMediaUrls[0] ?? params.mediaUrl ?? null;
    if (params.dryRun) {
        return {
            channel,
            to: params.to,
            via: deliveryMode === "gateway" ? "gateway" : "direct",
            mediaUrl: primaryMediaUrl,
            mediaUrls: mirrorMediaUrls.length ? mirrorMediaUrls : undefined,
            dryRun: true,
        };
    }
    if (deliveryMode !== "gateway") {
        const outboundChannel = channel;
        const resolvedTarget = (0, targets_js_1.resolveOutboundTarget)({
            channel: outboundChannel,
            to: params.to,
            cfg,
            accountId: params.accountId,
            mode: "explicit",
        });
        if (!resolvedTarget.ok) {
            throw resolvedTarget.error;
        }
        const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
            cfg,
            agentId: params.agentId,
            sessionKey: params.requesterSessionKey ?? params.mirror?.sessionKey,
            requesterAccountId: params.requesterAccountId ?? params.accountId,
            requesterSenderId: params.requesterSenderId,
            requesterSenderName: params.requesterSenderName,
            requesterSenderUsername: params.requesterSenderUsername,
            requesterSenderE164: params.requesterSenderE164,
        });
        const results = await (0, deliver_js_1.deliverOutboundPayloads)({
            cfg,
            channel: outboundChannel,
            to: resolvedTarget.to,
            session: outboundSession,
            accountId: params.accountId,
            payloads: normalizedPayloads,
            replyToId: params.replyToId,
            threadId: params.threadId,
            gifPlayback: params.gifPlayback,
            forceDocument: params.forceDocument,
            deps: params.deps,
            bestEffort: params.bestEffort,
            abortSignal: params.abortSignal,
            silent: params.silent,
            mirror: params.mirror
                ? {
                    ...params.mirror,
                    text: mirrorText || params.content,
                    mediaUrls: mirrorMediaUrls.length ? mirrorMediaUrls : undefined,
                    idempotencyKey: params.mirror.idempotencyKey ?? params.idempotencyKey,
                }
                : undefined,
        });
        return {
            channel,
            to: params.to,
            via: "direct",
            mediaUrl: primaryMediaUrl,
            mediaUrls: mirrorMediaUrls.length ? mirrorMediaUrls : undefined,
            result: results.at(-1),
        };
    }
    const result = await callMessageGateway({
        gateway: params.gateway,
        method: "send",
        params: {
            to: params.to,
            message: params.content,
            mediaUrl: params.mediaUrl,
            mediaUrls: mirrorMediaUrls.length ? mirrorMediaUrls : params.mediaUrls,
            gifPlayback: params.gifPlayback,
            accountId: params.accountId,
            agentId: params.agentId,
            channel,
            sessionKey: params.mirror?.sessionKey,
            idempotencyKey: await resolveGatewayIdempotencyKey(params.idempotencyKey),
        },
    });
    return {
        channel,
        to: params.to,
        via: "gateway",
        mediaUrl: primaryMediaUrl,
        mediaUrls: mirrorMediaUrls.length ? mirrorMediaUrls : undefined,
        result,
    };
}
async function sendPoll(params) {
    const cfg = await resolveMessageConfig(params.cfg);
    const channel = await resolveRequiredChannel({ cfg, channel: params.channel });
    const pollInput = {
        question: params.question,
        options: params.options,
        maxSelections: params.maxSelections,
        durationSeconds: params.durationSeconds,
        durationHours: params.durationHours,
    };
    const plugin = resolveRequiredPlugin(channel, cfg);
    const outbound = plugin?.outbound;
    if (!outbound?.sendPoll) {
        throw new Error(`Unsupported poll channel: ${channel}`);
    }
    const normalized = outbound.pollMaxOptions
        ? (0, polls_js_1.normalizePollInput)(pollInput, { maxOptions: outbound.pollMaxOptions })
        : (0, polls_js_1.normalizePollInput)(pollInput);
    if (params.dryRun) {
        return buildMessagePollResult({
            channel,
            to: params.to,
            normalized,
            dryRun: true,
        });
    }
    const result = await callMessageGateway({
        gateway: params.gateway,
        method: "poll",
        params: {
            to: params.to,
            question: normalized.question,
            options: normalized.options,
            maxSelections: normalized.maxSelections,
            durationSeconds: normalized.durationSeconds,
            durationHours: normalized.durationHours,
            threadId: params.threadId,
            silent: params.silent,
            isAnonymous: params.isAnonymous,
            channel,
            accountId: params.accountId,
            idempotencyKey: await resolveGatewayIdempotencyKey(params.idempotencyKey),
        },
    });
    return buildMessagePollResult({
        channel,
        to: params.to,
        normalized,
        result,
    });
}
