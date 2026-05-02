"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduleRestartSentinelWake = scheduleRestartSentinelWake;
exports.shouldWakeFromRestartSentinel = shouldWakeFromRestartSentinel;
const index_js_1 = require("../channels/plugins/index.js");
const sessions_js_1 = require("../config/sessions.js");
const thread_info_js_1 = require("../config/sessions/thread-info.js");
const errors_js_1 = require("../infra/errors.js");
const heartbeat_wake_js_1 = require("../infra/heartbeat-wake.js");
const deliver_js_1 = require("../infra/outbound/deliver.js");
const delivery_queue_js_1 = require("../infra/outbound/delivery-queue.js");
const session_context_js_1 = require("../infra/outbound/session-context.js");
const targets_js_1 = require("../infra/outbound/targets.js");
const restart_sentinel_js_1 = require("../infra/restart-sentinel.js");
const system_events_js_1 = require("../infra/system-events.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const delivery_context_shared_js_1 = require("../utils/delivery-context.shared.js");
const session_utils_js_1 = require("./session-utils.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/restart-sentinel");
const OUTBOUND_RETRY_DELAY_MS = 1000;
const OUTBOUND_MAX_ATTEMPTS = 45;
function hasRoutableDeliveryContext(context) {
    return Boolean(context?.channel && context?.to);
}
function enqueueRestartSentinelWake(message, sessionKey, deliveryContext) {
    (0, system_events_js_1.enqueueSystemEvent)(message, {
        sessionKey,
        ...(deliveryContext ? { deliveryContext } : {}),
    });
    (0, heartbeat_wake_js_1.requestHeartbeatNow)({ reason: "wake", sessionKey });
}
async function waitForOutboundRetry(delayMs) {
    await new Promise((resolve) => {
        const timer = setTimeout(resolve, delayMs);
        timer.unref?.();
    });
}
async function deliverRestartSentinelNotice(params) {
    const payloads = [{ text: params.message }];
    // Persist one recoverable notice across the whole retry loop so a transient
    // failure does not leave behind a stale duplicate queue entry.
    const queueId = await (0, delivery_queue_js_1.enqueueDelivery)({
        channel: params.channel,
        to: params.to,
        accountId: params.accountId,
        replyToId: params.replyToId,
        threadId: params.threadId,
        payloads,
        bestEffort: false,
    }).catch(() => null);
    for (let attempt = 1; attempt <= OUTBOUND_MAX_ATTEMPTS; attempt += 1) {
        try {
            const results = await (0, deliver_js_1.deliverOutboundPayloads)({
                cfg: params.cfg,
                channel: params.channel,
                to: params.to,
                accountId: params.accountId,
                replyToId: params.replyToId,
                threadId: params.threadId,
                payloads,
                session: params.session,
                deps: params.deps,
                bestEffort: false,
                skipQueue: true,
            });
            if (results.length > 0) {
                if (queueId) {
                    await (0, delivery_queue_js_1.ackDelivery)(queueId).catch(() => { });
                }
                return;
            }
            throw new Error("outbound delivery returned no results");
        }
        catch (err) {
            const retrying = attempt < OUTBOUND_MAX_ATTEMPTS;
            const suffix = retrying ? `; retrying in ${OUTBOUND_RETRY_DELAY_MS}ms` : "";
            log.warn(`${params.summary}: outbound delivery failed${suffix}: ${String(err)}`, {
                channel: params.channel,
                to: params.to,
                sessionKey: params.sessionKey,
                attempt,
                maxAttempts: OUTBOUND_MAX_ATTEMPTS,
            });
            if (!retrying) {
                if (queueId) {
                    await (0, delivery_queue_js_1.failDelivery)(queueId, (0, errors_js_1.formatErrorMessage)(err)).catch(() => {
                        // Best-effort queue bookkeeping.
                    });
                }
                return;
            }
            await waitForOutboundRetry(OUTBOUND_RETRY_DELAY_MS);
        }
    }
}
async function scheduleRestartSentinelWake(params) {
    const sentinel = await (0, restart_sentinel_js_1.consumeRestartSentinel)();
    if (!sentinel) {
        return;
    }
    const payload = sentinel.payload;
    const sessionKey = payload.sessionKey?.trim();
    const message = (0, restart_sentinel_js_1.formatRestartSentinelMessage)(payload);
    const summary = (0, restart_sentinel_js_1.summarizeRestartSentinel)(payload);
    const wakeDeliveryContext = (0, delivery_context_shared_js_1.mergeDeliveryContext)(payload.threadId != null
        ? { ...payload.deliveryContext, threadId: payload.threadId }
        : payload.deliveryContext, undefined);
    if (!sessionKey) {
        const mainSessionKey = (0, sessions_js_1.resolveMainSessionKeyFromConfig)();
        (0, system_events_js_1.enqueueSystemEvent)(message, { sessionKey: mainSessionKey });
        return;
    }
    const { baseSessionKey, threadId: sessionThreadId } = (0, thread_info_js_1.parseSessionThreadInfo)(sessionKey);
    const { cfg, entry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
    // Prefer delivery context from sentinel (captured at restart) over session store
    // Handles race condition where store wasn't flushed before restart
    const sentinelContext = payload.deliveryContext;
    let sessionDeliveryContext = (0, delivery_context_shared_js_1.deliveryContextFromSession)(entry);
    if (!hasRoutableDeliveryContext(sessionDeliveryContext) &&
        baseSessionKey &&
        baseSessionKey !== sessionKey) {
        const { entry: baseEntry } = (0, session_utils_js_1.loadSessionEntry)(baseSessionKey);
        sessionDeliveryContext = (0, delivery_context_shared_js_1.mergeDeliveryContext)(sessionDeliveryContext, (0, delivery_context_shared_js_1.deliveryContextFromSession)(baseEntry));
    }
    const origin = (0, delivery_context_shared_js_1.mergeDeliveryContext)(sentinelContext, sessionDeliveryContext);
    enqueueRestartSentinelWake(message, sessionKey, wakeDeliveryContext);
    const channelRaw = origin?.channel;
    const channel = channelRaw ? (0, index_js_1.normalizeChannelId)(channelRaw) : null;
    const to = origin?.to;
    if (!channel || !to) {
        return;
    }
    const resolved = (0, targets_js_1.resolveOutboundTarget)({
        channel,
        to,
        cfg,
        accountId: origin?.accountId,
        mode: "implicit",
    });
    if (!resolved.ok) {
        return;
    }
    const threadId = payload.threadId ??
        sessionThreadId ??
        (origin?.threadId != null ? String(origin.threadId) : undefined);
    const replyTransport = (0, index_js_1.getChannelPlugin)(channel)?.threading?.resolveReplyTransport?.({
        cfg,
        accountId: origin?.accountId,
        threadId,
    }) ?? null;
    const replyToId = replyTransport?.replyToId ?? undefined;
    const resolvedThreadId = replyTransport && Object.hasOwn(replyTransport, "threadId")
        ? replyTransport.threadId != null
            ? String(replyTransport.threadId)
            : undefined
        : threadId;
    const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
        cfg,
        sessionKey,
    });
    await deliverRestartSentinelNotice({
        deps: params.deps,
        cfg,
        sessionKey,
        summary,
        message,
        channel,
        to: resolved.to,
        accountId: origin?.accountId,
        replyToId,
        threadId: resolvedThreadId,
        session: outboundSession,
    });
}
function shouldWakeFromRestartSentinel() {
    return !process.env.VITEST && process.env.NODE_ENV !== "test";
}
