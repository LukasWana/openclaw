"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendHandlers = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const index_js_1 = require("../../channels/plugins/index.js");
const message_action_dispatch_js_1 = require("../../channels/plugins/message-action-dispatch.js");
const deps_js_1 = require("../../cli/deps.js");
const config_js_1 = require("../../config/config.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const channel_resolution_js_1 = require("../../infra/outbound/channel-resolution.js");
const channel_selection_js_1 = require("../../infra/outbound/channel-selection.js");
const deliver_js_1 = require("../../infra/outbound/deliver.js");
const outbound_session_js_1 = require("../../infra/outbound/outbound-session.js");
const payloads_js_1 = require("../../infra/outbound/payloads.js");
const session_context_js_1 = require("../../infra/outbound/session-context.js");
const target_resolver_js_1 = require("../../infra/outbound/target-resolver.js");
const targets_js_1 = require("../../infra/outbound/targets.js");
const tool_payload_js_1 = require("../../infra/outbound/tool-payload.js");
const polls_js_1 = require("../../polls.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_2 = require("../protocol/index.js");
const method_scopes_js_1 = require("../method-scopes.js");
const ws_log_js_1 = require("../ws-log.js");
const inflightByContext = new WeakMap();
const getInflightMap = (context) => {
    let inflight = inflightByContext.get(context);
    if (!inflight) {
        inflight = new Map();
        inflightByContext.set(context, inflight);
    }
    return inflight;
};
async function resolveRequestedChannel(params) {
    const channelInput = (0, string_coerce_js_1.readStringValue)(params.requestChannel);
    const normalizedChannel = channelInput ? (0, index_js_1.normalizeChannelId)(channelInput) : null;
    if (channelInput && !normalizedChannel) {
        const normalizedInput = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channelInput) ?? "";
        if (params.rejectWebchatAsInternalOnly && normalizedInput === "webchat") {
            return {
                error: (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, "unsupported channel: webchat (internal-only). Use `chat.send` for WebChat UI messages or choose a deliverable channel."),
            };
        }
        return {
            error: (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, params.unsupportedMessage(channelInput)),
        };
    }
    const cfg = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: (0, config_js_1.loadConfig)(),
        env: process.env,
    }).config;
    let channel = normalizedChannel;
    if (!channel) {
        try {
            channel = (await (0, channel_selection_js_1.resolveMessageChannelSelection)({ cfg })).channel;
        }
        catch (err) {
            return { error: (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, String(err)) };
        }
    }
    return { cfg, channel };
}
function resolveGatewayOutboundTarget(params) {
    const resolved = (0, targets_js_1.resolveOutboundTarget)({
        channel: params.channel,
        to: params.to,
        cfg: params.cfg,
        accountId: params.accountId,
        mode: "explicit",
    });
    if (!resolved.ok) {
        return {
            ok: false,
            error: (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, String(resolved.error)),
        };
    }
    return { ok: true, to: resolved.to };
}
function buildGatewayDeliveryPayload(params) {
    const payload = {
        runId: params.runId,
        messageId: params.result.messageId,
        channel: params.channel,
    };
    if ("chatId" in params.result) {
        payload.chatId = params.result.chatId;
    }
    if ("channelId" in params.result) {
        payload.channelId = params.result.channelId;
    }
    if ("toJid" in params.result) {
        payload.toJid = params.result.toJid;
    }
    if ("conversationId" in params.result) {
        payload.conversationId = params.result.conversationId;
    }
    if ("pollId" in params.result) {
        payload.pollId = params.result.pollId;
    }
    return payload;
}
function cacheGatewayDedupeSuccess(params) {
    params.context.dedupe.set(params.dedupeKey, {
        ts: Date.now(),
        ok: true,
        payload: params.payload,
    });
}
function cacheGatewayDedupeFailure(params) {
    params.context.dedupe.set(params.dedupeKey, {
        ts: Date.now(),
        ok: false,
        error: params.error,
    });
}
exports.sendHandlers = {
    "message.action": async ({ params, respond, context, client }) => {
        const p = params;
        if (!(0, index_js_2.validateMessageActionParams)(p)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid message.action params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateMessageActionParams.errors)}`));
            return;
        }
        const request = p;
        // Owner status is an authorization signal used to unlock owner-only
        // channel actions and owner-only tool policy. The legitimate propagation
        // path is the trusted runtime forwarding a real channel-sender ownership
        // bit through the gateway RPC — but that wire value must not be honored
        // for callers who are not already full operators. Per SECURITY.md,
        // shared-secret bearer and admin-scoped callers get the full default
        // operator scope set (including `operator.admin`); those callers are
        // trusted to forward `senderIsOwner`. Narrowly-scoped callers
        // (e.g. `operator.write`-only, including the gateway-forwarding
        // least-privilege path) are not trusted to assert ownership, so their
        // wire value is forced to `false` to prevent a non-admin scoped caller
        // from unlocking owner-only channel actions by setting
        // `senderIsOwner: true` on the request.
        const callerScopes = client?.connect?.scopes ?? [];
        const callerIsFullOperator = Array.isArray(callerScopes) && callerScopes.includes(method_scopes_js_1.ADMIN_SCOPE);
        const senderIsOwner = callerIsFullOperator && request.senderIsOwner === true;
        const idem = request.idempotencyKey;
        const dedupeKey = `message.action:${idem}`;
        const cached = context.dedupe.get(dedupeKey);
        if (cached) {
            respond(cached.ok, cached.payload, cached.error, {
                cached: true,
            });
            return;
        }
        const inflightMap = getInflightMap(context);
        const inflight = inflightMap.get(dedupeKey);
        if (inflight) {
            const result = await inflight;
            const meta = result.meta ? { ...result.meta, cached: true } : { cached: true };
            respond(result.ok, result.payload, result.error, meta);
            return;
        }
        const resolvedChannel = await resolveRequestedChannel({
            requestChannel: request.channel,
            unsupportedMessage: (input) => `unsupported channel: ${input}`,
            rejectWebchatAsInternalOnly: true,
        });
        if ("error" in resolvedChannel) {
            respond(false, undefined, resolvedChannel.error);
            return;
        }
        const { cfg, channel } = resolvedChannel;
        const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({ channel, cfg });
        if (!plugin?.actions?.handleAction) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `Channel ${channel} does not support action ${request.action}.`));
            return;
        }
        const work = (async () => {
            try {
                const handled = await (0, message_action_dispatch_js_1.dispatchChannelMessageAction)({
                    channel,
                    action: request.action,
                    cfg,
                    params: request.params,
                    accountId: (0, string_coerce_js_1.normalizeOptionalString)(request.accountId) ?? undefined,
                    requesterSenderId: (0, string_coerce_js_1.normalizeOptionalString)(request.requesterSenderId) ?? undefined,
                    senderIsOwner,
                    sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(request.sessionKey) ?? undefined,
                    sessionId: (0, string_coerce_js_1.normalizeOptionalString)(request.sessionId) ?? undefined,
                    agentId: (0, string_coerce_js_1.normalizeOptionalString)(request.agentId) ?? undefined,
                    toolContext: request.toolContext,
                    dryRun: false,
                });
                if (!handled) {
                    const error = (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `Message action ${request.action} not supported for channel ${channel}.`);
                    cacheGatewayDedupeFailure({ context, dedupeKey, error });
                    return { ok: false, error, meta: { channel } };
                }
                const payload = (0, tool_payload_js_1.extractToolPayload)(handled);
                cacheGatewayDedupeSuccess({ context, dedupeKey, payload });
                return {
                    ok: true,
                    payload,
                    meta: { channel },
                };
            }
            catch (err) {
                const error = (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, String(err));
                cacheGatewayDedupeFailure({ context, dedupeKey, error });
                return { ok: false, error, meta: { channel, error: (0, ws_log_js_1.formatForLog)(err) } };
            }
        })();
        inflightMap.set(dedupeKey, work);
        try {
            const result = await work;
            respond(result.ok, result.payload, result.error, result.meta);
        }
        finally {
            inflightMap.delete(dedupeKey);
        }
    },
    send: async ({ params, respond, context, client }) => {
        const p = params;
        if (!(0, index_js_2.validateSendParams)(p)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid send params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateSendParams.errors)}`));
            return;
        }
        const request = p;
        const idem = request.idempotencyKey;
        const dedupeKey = `send:${idem}`;
        const cached = context.dedupe.get(dedupeKey);
        if (cached) {
            respond(cached.ok, cached.payload, cached.error, {
                cached: true,
            });
            return;
        }
        const inflightMap = getInflightMap(context);
        const inflight = inflightMap.get(dedupeKey);
        if (inflight) {
            const result = await inflight;
            const meta = result.meta ? { ...result.meta, cached: true } : { cached: true };
            respond(result.ok, result.payload, result.error, meta);
            return;
        }
        const to = (0, string_coerce_js_1.normalizeOptionalString)(request.to) ?? "";
        const message = (0, string_coerce_js_1.normalizeOptionalString)(request.message) ?? "";
        const mediaUrl = (0, string_coerce_js_1.normalizeOptionalString)(request.mediaUrl);
        const mediaUrls = Array.isArray(request.mediaUrls)
            ? request.mediaUrls
                .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry))
                .filter((entry) => Boolean(entry))
            : undefined;
        if (!message && !mediaUrl && (mediaUrls?.length ?? 0) === 0) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, "invalid send params: text or media is required"));
            return;
        }
        const resolvedChannel = await resolveRequestedChannel({
            requestChannel: request.channel,
            unsupportedMessage: (input) => `unsupported channel: ${input}`,
            rejectWebchatAsInternalOnly: true,
        });
        if ("error" in resolvedChannel) {
            respond(false, undefined, resolvedChannel.error);
            return;
        }
        const { cfg, channel } = resolvedChannel;
        const accountId = (0, string_coerce_js_1.normalizeOptionalString)(request.accountId);
        const threadId = (0, string_coerce_js_1.normalizeOptionalString)(request.threadId);
        const outboundChannel = channel;
        const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({ channel, cfg });
        if (!plugin) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `unsupported channel: ${channel}`));
            return;
        }
        const work = (async () => {
            try {
                const resolvedTarget = resolveGatewayOutboundTarget({
                    channel: outboundChannel,
                    to,
                    cfg,
                    accountId,
                });
                if (!resolvedTarget.ok) {
                    return {
                        ok: false,
                        error: resolvedTarget.error,
                        meta: { channel },
                    };
                }
                const idLikeTarget = await (0, target_resolver_js_1.maybeResolveIdLikeTarget)({
                    cfg,
                    channel,
                    input: resolvedTarget.to,
                    accountId,
                });
                const deliveryTarget = idLikeTarget?.to ?? resolvedTarget.to;
                const outboundDeps = context.deps ? (0, deps_js_1.createOutboundSendDeps)(context.deps) : undefined;
                const outboundPayloads = [{ text: message, mediaUrl, mediaUrls }];
                const outboundPayloadPlan = (0, payloads_js_1.createOutboundPayloadPlan)(outboundPayloads);
                const mirrorProjection = (0, payloads_js_1.projectOutboundPayloadPlanForMirror)(outboundPayloadPlan);
                const mirrorText = mirrorProjection.text;
                const mirrorMediaUrls = mirrorProjection.mediaUrls;
                const providedSessionKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(request.sessionKey);
                const explicitAgentId = (0, string_coerce_js_1.normalizeOptionalString)(request.agentId);
                const sessionAgentId = providedSessionKey
                    ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: providedSessionKey, config: cfg })
                    : undefined;
                const defaultAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({ config: cfg });
                const effectiveAgentId = explicitAgentId ?? sessionAgentId ?? defaultAgentId;
                const derivedRoute = await (0, outbound_session_js_1.resolveOutboundSessionRoute)({
                    cfg,
                    channel,
                    agentId: effectiveAgentId,
                    accountId,
                    target: deliveryTarget,
                    currentSessionKey: providedSessionKey,
                    resolvedTarget: idLikeTarget,
                    threadId,
                });
                const outboundRoute = derivedRoute
                    ? providedSessionKey
                        ? {
                            ...derivedRoute,
                            sessionKey: providedSessionKey,
                            baseSessionKey: providedSessionKey,
                        }
                        : derivedRoute
                    : null;
                if (outboundRoute) {
                    await (0, outbound_session_js_1.ensureOutboundSessionEntry)({
                        cfg,
                        channel,
                        accountId,
                        route: outboundRoute,
                    });
                }
                const outboundSessionKey = outboundRoute?.sessionKey ?? providedSessionKey;
                const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
                    cfg,
                    agentId: effectiveAgentId,
                    sessionKey: outboundSessionKey,
                });
                const results = await (0, deliver_js_1.deliverOutboundPayloads)({
                    cfg,
                    channel: outboundChannel,
                    to: deliveryTarget,
                    accountId,
                    payloads: outboundPayloads,
                    session: outboundSession,
                    gifPlayback: request.gifPlayback,
                    threadId: threadId ?? null,
                    deps: outboundDeps,
                    gatewayClientScopes: client?.connect?.scopes ?? [],
                    mirror: outboundSessionKey
                        ? {
                            sessionKey: outboundSessionKey,
                            agentId: effectiveAgentId,
                            text: mirrorText || message,
                            mediaUrls: mirrorMediaUrls.length > 0 ? mirrorMediaUrls : undefined,
                            idempotencyKey: idem,
                        }
                        : undefined,
                });
                const result = results.at(-1);
                if (!result) {
                    throw new Error("No delivery result");
                }
                const payload = buildGatewayDeliveryPayload({ runId: idem, channel, result });
                cacheGatewayDedupeSuccess({ context, dedupeKey, payload });
                return {
                    ok: true,
                    payload,
                    meta: { channel },
                };
            }
            catch (err) {
                const error = (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, String(err));
                cacheGatewayDedupeFailure({ context, dedupeKey, error });
                return { ok: false, error, meta: { channel, error: (0, ws_log_js_1.formatForLog)(err) } };
            }
        })();
        inflightMap.set(dedupeKey, work);
        try {
            const result = await work;
            respond(result.ok, result.payload, result.error, result.meta);
        }
        finally {
            inflightMap.delete(dedupeKey);
        }
    },
    poll: async ({ params, respond, context, client }) => {
        const p = params;
        if (!(0, index_js_2.validatePollParams)(p)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid poll params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validatePollParams.errors)}`));
            return;
        }
        const request = p;
        const idem = request.idempotencyKey;
        const cached = context.dedupe.get(`poll:${idem}`);
        if (cached) {
            respond(cached.ok, cached.payload, cached.error, {
                cached: true,
            });
            return;
        }
        const to = request.to.trim();
        const resolvedChannel = await resolveRequestedChannel({
            requestChannel: request.channel,
            unsupportedMessage: (input) => `unsupported poll channel: ${input}`,
        });
        if ("error" in resolvedChannel) {
            respond(false, undefined, resolvedChannel.error);
            return;
        }
        const { cfg, channel } = resolvedChannel;
        const plugin = (0, channel_resolution_js_1.resolveOutboundChannelPlugin)({ channel, cfg });
        const outbound = plugin?.outbound;
        if (typeof request.durationSeconds === "number" &&
            outbound?.supportsPollDurationSeconds !== true) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `durationSeconds is not supported for ${channel} polls`));
            return;
        }
        if (typeof request.isAnonymous === "boolean" && outbound?.supportsAnonymousPolls !== true) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `isAnonymous is not supported for ${channel} polls`));
            return;
        }
        const poll = {
            question: request.question,
            options: request.options,
            maxSelections: request.maxSelections,
            durationSeconds: request.durationSeconds,
            durationHours: request.durationHours,
        };
        const threadId = (0, string_coerce_js_1.normalizeOptionalString)(request.threadId);
        const accountId = (0, string_coerce_js_1.normalizeOptionalString)(request.accountId);
        try {
            if (!outbound?.sendPoll) {
                respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `unsupported poll channel: ${channel}`));
                return;
            }
            const resolvedTarget = resolveGatewayOutboundTarget({
                channel: channel,
                to,
                cfg,
                accountId,
            });
            if (!resolvedTarget.ok) {
                respond(false, undefined, resolvedTarget.error);
                return;
            }
            const normalized = outbound.pollMaxOptions
                ? (0, polls_js_1.normalizePollInput)(poll, { maxOptions: outbound.pollMaxOptions })
                : (0, polls_js_1.normalizePollInput)(poll);
            const result = await outbound.sendPoll({
                cfg,
                to: resolvedTarget.to,
                poll: normalized,
                accountId,
                threadId,
                silent: request.silent,
                isAnonymous: request.isAnonymous,
                gatewayClientScopes: client?.connect?.scopes ?? [],
            });
            const payload = buildGatewayDeliveryPayload({ runId: idem, channel, result });
            cacheGatewayDedupeSuccess({
                context,
                dedupeKey: `poll:${idem}`,
                payload,
            });
            respond(true, payload, undefined, { channel });
        }
        catch (err) {
            const error = (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, String(err));
            cacheGatewayDedupeFailure({
                context,
                dedupeKey: `poll:${idem}`,
                error,
            });
            respond(false, undefined, error, {
                channel,
                error: (0, ws_log_js_1.formatForLog)(err),
            });
        }
    },
};
