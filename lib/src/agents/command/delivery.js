"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeAgentCommandReplyPayloads = normalizeAgentCommandReplyPayloads;
exports.deliverAgentCommandResult = deliverAgentCommandResult;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const normalize_reply_js_1 = require("../../auto-reply/reply/normalize-reply.js");
const index_js_1 = require("../../channels/plugins/index.js");
const reply_prefix_js_1 = require("../../channels/reply-prefix.js");
const outbound_send_deps_js_1 = require("../../cli/outbound-send-deps.js");
const agent_delivery_js_1 = require("../../infra/outbound/agent-delivery.js");
const channel_selection_js_1 = require("../../infra/outbound/channel-selection.js");
const deliver_js_1 = require("../../infra/outbound/deliver.js");
const envelope_js_1 = require("../../infra/outbound/envelope.js");
const payloads_js_1 = require("../../infra/outbound/payloads.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const lanes_js_1 = require("../lanes.js");
const NESTED_LOG_PREFIX = "[agent:nested]";
function formatNestedLogPrefix(opts, sessionKey) {
    const parts = [NESTED_LOG_PREFIX];
    const session = sessionKey ?? opts.sessionKey ?? opts.sessionId;
    if (session) {
        parts.push(`session=${session}`);
    }
    if (opts.runId) {
        parts.push(`run=${opts.runId}`);
    }
    const channel = opts.messageChannel ?? opts.channel;
    if (channel) {
        parts.push(`channel=${channel}`);
    }
    if (opts.to) {
        parts.push(`to=${opts.to}`);
    }
    if (opts.accountId) {
        parts.push(`account=${opts.accountId}`);
    }
    return parts.join(" ");
}
function logNestedOutput(runtime, opts, output, sessionKey) {
    const prefix = formatNestedLogPrefix(opts, sessionKey);
    for (const line of output.split(/\r?\n/)) {
        if (!line) {
            continue;
        }
        runtime.log(`${prefix} ${line}`);
    }
}
function normalizeAgentCommandReplyPayloads(params) {
    const payloads = params.payloads ?? [];
    if (payloads.length === 0) {
        return [];
    }
    const channel = params.deliveryChannel && !(0, message_channel_js_1.isInternalMessageChannel)(params.deliveryChannel)
        ? ((0, index_js_1.normalizeChannelId)(params.deliveryChannel) ?? params.deliveryChannel)
        : undefined;
    if (!channel) {
        return payloads;
    }
    const applyChannelTransforms = params.applyChannelTransforms ?? true;
    const deliveryPlugin = applyChannelTransforms ? (0, index_js_1.getChannelPlugin)(channel) : undefined;
    const sessionKey = params.outboundSession?.key ?? params.opts.sessionKey;
    const agentId = params.outboundSession?.agentId ??
        (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey,
            config: params.cfg,
        });
    const replyPrefix = (0, reply_prefix_js_1.createReplyPrefixContext)({
        cfg: params.cfg,
        agentId,
        channel,
        accountId: params.accountId,
    });
    const modelUsed = params.result.meta.agentMeta?.model;
    const providerUsed = params.result.meta.agentMeta?.provider;
    if (providerUsed && modelUsed) {
        replyPrefix.onModelSelected({
            provider: providerUsed,
            model: modelUsed,
            thinkLevel: undefined,
        });
    }
    const responsePrefixContext = replyPrefix.responsePrefixContextProvider();
    const transformReplyPayload = deliveryPlugin?.messaging?.transformReplyPayload
        ? (payload) => deliveryPlugin.messaging?.transformReplyPayload?.({
            payload,
            cfg: params.cfg,
            accountId: params.accountId,
        }) ?? payload
        : undefined;
    const normalizedPayloads = [];
    for (const payload of payloads) {
        const normalized = (0, normalize_reply_js_1.normalizeReplyPayload)(payload, {
            responsePrefix: replyPrefix.responsePrefix,
            applyChannelTransforms,
            responsePrefixContext,
            transformReplyPayload,
        });
        if (normalized) {
            normalizedPayloads.push(normalized);
        }
    }
    return normalizedPayloads;
}
async function deliverAgentCommandResult(params) {
    const { cfg, deps, runtime, opts, outboundSession, sessionEntry, payloads, result } = params;
    const effectiveSessionKey = outboundSession?.key ?? opts.sessionKey;
    const deliver = opts.deliver === true;
    const bestEffortDeliver = opts.bestEffortDeliver === true;
    const turnSourceChannel = opts.runContext?.messageChannel ?? opts.messageChannel;
    const turnSourceTo = opts.runContext?.currentChannelId ?? opts.to;
    const turnSourceAccountId = opts.runContext?.accountId ?? opts.accountId;
    const turnSourceThreadId = opts.runContext?.currentThreadTs ?? opts.threadId;
    const deliveryPlan = (0, agent_delivery_js_1.resolveAgentDeliveryPlan)({
        sessionEntry,
        requestedChannel: opts.replyChannel ?? opts.channel,
        explicitTo: opts.replyTo ?? opts.to,
        explicitThreadId: opts.threadId,
        accountId: opts.replyAccountId ?? opts.accountId,
        wantsDelivery: deliver,
        turnSourceChannel,
        turnSourceTo,
        turnSourceAccountId,
        turnSourceThreadId,
    });
    let deliveryChannel = deliveryPlan.resolvedChannel;
    const explicitChannelHint = (opts.replyChannel ?? opts.channel)?.trim();
    if (deliver && (0, message_channel_js_1.isInternalMessageChannel)(deliveryChannel) && !explicitChannelHint) {
        try {
            const selection = await (0, channel_selection_js_1.resolveMessageChannelSelection)({ cfg });
            deliveryChannel = selection.channel;
        }
        catch {
            // Keep the internal channel marker; error handling below reports the failure.
        }
    }
    const effectiveDeliveryPlan = deliveryChannel === deliveryPlan.resolvedChannel
        ? deliveryPlan
        : {
            ...deliveryPlan,
            resolvedChannel: deliveryChannel,
        };
    // Channel docking: delivery channels are resolved via plugin registry.
    const deliveryPlugin = deliver && !(0, message_channel_js_1.isInternalMessageChannel)(deliveryChannel)
        ? (0, index_js_1.getChannelPlugin)((0, index_js_1.normalizeChannelId)(deliveryChannel) ?? deliveryChannel)
        : undefined;
    const isDeliveryChannelKnown = (0, message_channel_js_1.isInternalMessageChannel)(deliveryChannel) || Boolean(deliveryPlugin);
    const targetMode = opts.deliveryTargetMode ??
        effectiveDeliveryPlan.deliveryTargetMode ??
        (opts.to ? "explicit" : "implicit");
    const resolvedAccountId = effectiveDeliveryPlan.resolvedAccountId;
    const resolved = deliver && isDeliveryChannelKnown && deliveryChannel
        ? (0, agent_delivery_js_1.resolveAgentOutboundTarget)({
            cfg,
            plan: effectiveDeliveryPlan,
            targetMode,
            validateExplicitTarget: true,
        })
        : {
            resolvedTarget: null,
            resolvedTo: effectiveDeliveryPlan.resolvedTo,
            targetMode,
        };
    const resolvedTarget = resolved.resolvedTarget;
    const deliveryTarget = resolved.resolvedTo;
    const resolvedThreadId = deliveryPlan.resolvedThreadId ?? opts.threadId;
    const replyTransport = deliveryPlugin?.threading?.resolveReplyTransport?.({
        cfg,
        accountId: resolvedAccountId,
        threadId: resolvedThreadId,
    }) ?? null;
    const resolvedReplyToId = replyTransport?.replyToId ?? undefined;
    const resolvedThreadTarget = replyTransport && Object.hasOwn(replyTransport, "threadId")
        ? (replyTransport.threadId ?? null)
        : (resolvedThreadId ?? null);
    const logDeliveryError = (err) => {
        const message = `Delivery failed (${deliveryChannel}${deliveryTarget ? ` to ${deliveryTarget}` : ""}): ${String(err)}`;
        runtime.error?.(message);
        if (!runtime.error) {
            runtime.log(message);
        }
    };
    if (deliver) {
        if ((0, message_channel_js_1.isInternalMessageChannel)(deliveryChannel)) {
            const err = new Error("delivery channel is required: pass --channel/--reply-channel or use a main session with a previous channel");
            if (!bestEffortDeliver) {
                throw err;
            }
            logDeliveryError(err);
        }
        else if (!isDeliveryChannelKnown) {
            const err = new Error(`Unknown channel: ${deliveryChannel}`);
            if (!bestEffortDeliver) {
                throw err;
            }
            logDeliveryError(err);
        }
        else if (resolvedTarget && !resolvedTarget.ok) {
            if (!bestEffortDeliver) {
                throw resolvedTarget.error;
            }
            logDeliveryError(resolvedTarget.error);
        }
    }
    const normalizedReplyPayloads = normalizeAgentCommandReplyPayloads({
        cfg,
        opts,
        outboundSession,
        payloads,
        result,
        deliveryChannel,
        accountId: resolvedAccountId,
        applyChannelTransforms: deliver,
    });
    const outboundPayloadPlan = (0, payloads_js_1.createOutboundPayloadPlan)(normalizedReplyPayloads);
    const normalizedPayloads = (0, payloads_js_1.projectOutboundPayloadPlanForJson)(outboundPayloadPlan);
    if (opts.json) {
        runtime.log(JSON.stringify((0, envelope_js_1.buildOutboundResultEnvelope)({
            payloads: normalizedPayloads,
            meta: result.meta,
        }), null, 2));
        if (!deliver) {
            return { payloads: normalizedPayloads, meta: result.meta };
        }
    }
    if (!payloads || payloads.length === 0) {
        runtime.log("No reply from agent.");
        return { payloads: [], meta: result.meta };
    }
    const deliveryPayloads = (0, payloads_js_1.projectOutboundPayloadPlanForOutbound)(outboundPayloadPlan);
    const logPayload = (payload) => {
        if (opts.json) {
            return;
        }
        const output = (0, payloads_js_1.formatOutboundPayloadLog)(payload);
        if (!output) {
            return;
        }
        if (opts.lane === lanes_js_1.AGENT_LANE_NESTED) {
            logNestedOutput(runtime, opts, output, effectiveSessionKey);
            return;
        }
        runtime.log(output);
    };
    if (!deliver) {
        for (const payload of deliveryPayloads) {
            logPayload(payload);
        }
    }
    if (deliver && deliveryChannel && !(0, message_channel_js_1.isInternalMessageChannel)(deliveryChannel)) {
        if (deliveryTarget) {
            await (0, deliver_js_1.deliverOutboundPayloads)({
                cfg,
                channel: deliveryChannel,
                to: deliveryTarget,
                accountId: resolvedAccountId,
                payloads: deliveryPayloads,
                session: outboundSession,
                replyToId: resolvedReplyToId ?? null,
                threadId: resolvedThreadTarget ?? null,
                bestEffort: bestEffortDeliver,
                onError: (err) => logDeliveryError(err),
                onPayload: logPayload,
                deps: (0, outbound_send_deps_js_1.createOutboundSendDeps)(deps),
            });
        }
    }
    return { payloads: normalizedPayloads, meta: result.meta };
}
