"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.resolveAnnounceOrigin = void 0;
exports.resolveSubagentAnnounceTimeoutMs = resolveSubagentAnnounceTimeoutMs;
exports.isInternalAnnounceRequesterSession = isInternalAnnounceRequesterSession;
exports.runAnnounceDeliveryWithRetry = runAnnounceDeliveryWithRetry;
exports.resolveSubagentCompletionOrigin = resolveSubagentCompletionOrigin;
exports.loadRequesterSessionEntry = loadRequesterSessionEntry;
exports.loadSessionEntryByKey = loadSessionEntryByKey;
exports.deliverSubagentAnnouncement = deliverSubagentAnnouncement;
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const announce_idempotency_js_1 = require("./announce-idempotency.js");
const subagent_announce_delivery_runtime_js_1 = require("./subagent-announce-delivery.runtime.js");
const subagent_announce_dispatch_js_1 = require("./subagent-announce-dispatch.js");
const subagent_announce_origin_js_1 = require("./subagent-announce-origin.js");
const subagent_announce_queue_js_1 = require("./subagent-announce-queue.js");
const subagent_depth_js_1 = require("./subagent-depth.js");
const subagent_requester_store_key_js_1 = require("./subagent-requester-store-key.js");
var subagent_announce_origin_js_2 = require("./subagent-announce-origin.js");
Object.defineProperty(exports, "resolveAnnounceOrigin", { enumerable: true, get: function () { return subagent_announce_origin_js_2.resolveAnnounceOrigin; } });
const DEFAULT_SUBAGENT_ANNOUNCE_TIMEOUT_MS = 120000;
const MAX_TIMER_SAFE_TIMEOUT_MS = 2147000000;
const defaultSubagentAnnounceDeliveryDeps = {
    callGateway: subagent_announce_delivery_runtime_js_1.callGateway,
    loadConfig: subagent_announce_delivery_runtime_js_1.loadConfig,
};
let subagentAnnounceDeliveryDeps = defaultSubagentAnnounceDeliveryDeps;
function resolveDirectAnnounceTransientRetryDelaysMs() {
    return process.env.OPENCLAW_TEST_FAST === "1"
        ? [8, 16, 32]
        : [5000, 10000, 20000];
}
function resolveSubagentAnnounceTimeoutMs(cfg) {
    const configured = cfg.agents?.defaults?.subagents?.announceTimeoutMs;
    if (typeof configured !== "number" || !Number.isFinite(configured)) {
        return DEFAULT_SUBAGENT_ANNOUNCE_TIMEOUT_MS;
    }
    return Math.min(Math.max(1, Math.floor(configured)), MAX_TIMER_SAFE_TIMEOUT_MS);
}
function isInternalAnnounceRequesterSession(sessionKey) {
    return (0, subagent_depth_js_1.getSubagentDepthFromSessionStore)(sessionKey) >= 1 || (0, session_key_utils_js_1.isCronSessionKey)(sessionKey);
}
function summarizeDeliveryError(error) {
    if (error instanceof Error) {
        return error.message || "error";
    }
    if (typeof error === "string") {
        return error;
    }
    if (error === undefined || error === null) {
        return "unknown error";
    }
    try {
        return JSON.stringify(error);
    }
    catch {
        return "error";
    }
}
const TRANSIENT_ANNOUNCE_DELIVERY_ERROR_PATTERNS = [
    /\berrorcode=unavailable\b/i,
    /\bstatus\s*[:=]\s*"?unavailable\b/i,
    /\bUNAVAILABLE\b/,
    /no active .* listener/i,
    /gateway not connected/i,
    /gateway closed \(1006/i,
    /gateway timeout/i,
    /\b(econnreset|econnrefused|etimedout|enotfound|ehostunreach|network error)\b/i,
];
const PERMANENT_ANNOUNCE_DELIVERY_ERROR_PATTERNS = [
    /unsupported channel/i,
    /unknown channel/i,
    /chat not found/i,
    /user not found/i,
    /bot.*not.*member/i,
    /bot was blocked by the user/i,
    /forbidden: bot was kicked/i,
    /recipient is not a valid/i,
    /outbound not configured for channel/i,
];
function isTransientAnnounceDeliveryError(error) {
    const message = summarizeDeliveryError(error);
    if (!message) {
        return false;
    }
    if (PERMANENT_ANNOUNCE_DELIVERY_ERROR_PATTERNS.some((re) => re.test(message))) {
        return false;
    }
    return TRANSIENT_ANNOUNCE_DELIVERY_ERROR_PATTERNS.some((re) => re.test(message));
}
async function waitForAnnounceRetryDelay(ms, signal) {
    if (ms <= 0) {
        return;
    }
    if (!signal) {
        await new Promise((resolve) => setTimeout(resolve, ms));
        return;
    }
    if (signal.aborted) {
        return;
    }
    await new Promise((resolve) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            signal.removeEventListener("abort", onAbort);
            resolve();
        };
        signal.addEventListener("abort", onAbort, { once: true });
    });
}
async function runAnnounceDeliveryWithRetry(params) {
    const retryDelaysMs = resolveDirectAnnounceTransientRetryDelaysMs();
    let retryIndex = 0;
    for (;;) {
        if (params.signal?.aborted) {
            throw new Error("announce delivery aborted");
        }
        try {
            return await params.run();
        }
        catch (err) {
            const delayMs = retryDelaysMs[retryIndex];
            if (delayMs == null || !isTransientAnnounceDeliveryError(err) || params.signal?.aborted) {
                throw err;
            }
            const nextAttempt = retryIndex + 2;
            const maxAttempts = retryDelaysMs.length + 1;
            runtime_js_1.defaultRuntime.log(`[warn] Subagent announce ${params.operation} transient failure, retrying ${nextAttempt}/${maxAttempts} in ${Math.round(delayMs / 1000)}s: ${summarizeDeliveryError(err)}`);
            retryIndex += 1;
            await waitForAnnounceRetryDelay(delayMs, params.signal);
        }
    }
}
async function resolveSubagentCompletionOrigin(params) {
    const requesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.requesterOrigin);
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(requesterOrigin?.channel);
    const to = requesterOrigin?.to?.trim();
    const accountId = (0, session_key_js_1.normalizeAccountId)(requesterOrigin?.accountId);
    const threadId = requesterOrigin?.threadId != null && requesterOrigin.threadId !== ""
        ? String(requesterOrigin.threadId).trim()
        : undefined;
    const conversationId = threadId ||
        (0, subagent_announce_delivery_runtime_js_1.resolveConversationIdFromTargets)({
            targets: [to],
        }) ||
        "";
    const requesterConversation = channel && conversationId ? { channel, accountId, conversationId } : undefined;
    const route = (0, subagent_announce_delivery_runtime_js_1.createBoundDeliveryRouter)().resolveDestination({
        eventKind: "task_completion",
        targetSessionKey: params.childSessionKey,
        requester: requesterConversation,
        failClosed: false,
    });
    if (route.mode === "bound" && route.binding) {
        const boundTarget = (0, delivery_context_js_1.resolveConversationDeliveryTarget)({
            channel: route.binding.conversation.channel,
            conversationId: route.binding.conversation.conversationId,
            parentConversationId: route.binding.conversation.parentConversationId,
        });
        return (0, delivery_context_js_1.mergeDeliveryContext)({
            channel: route.binding.conversation.channel,
            accountId: route.binding.conversation.accountId,
            to: boundTarget.to,
            threadId: boundTarget.threadId ??
                (requesterOrigin?.threadId != null && requesterOrigin.threadId !== ""
                    ? String(requesterOrigin.threadId)
                    : undefined),
        }, requesterOrigin);
    }
    const hookRunner = (0, subagent_announce_delivery_runtime_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("subagent_delivery_target")) {
        return requesterOrigin;
    }
    try {
        const result = await hookRunner.runSubagentDeliveryTarget({
            childSessionKey: params.childSessionKey,
            requesterSessionKey: params.requesterSessionKey,
            requesterOrigin,
            childRunId: params.childRunId,
            spawnMode: params.spawnMode,
            expectsCompletionMessage: params.expectsCompletionMessage,
        }, {
            runId: params.childRunId,
            childSessionKey: params.childSessionKey,
            requesterSessionKey: params.requesterSessionKey,
        });
        const hookOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(result?.origin);
        if (!hookOrigin) {
            return requesterOrigin;
        }
        if (hookOrigin.channel && (0, message_channel_js_1.isInternalMessageChannel)(hookOrigin.channel)) {
            return requesterOrigin;
        }
        return (0, delivery_context_js_1.mergeDeliveryContext)(hookOrigin, requesterOrigin);
    }
    catch {
        return requesterOrigin;
    }
}
async function sendAnnounce(item) {
    const cfg = subagentAnnounceDeliveryDeps.loadConfig();
    const announceTimeoutMs = resolveSubagentAnnounceTimeoutMs(cfg);
    const requesterIsSubagent = isInternalAnnounceRequesterSession(item.sessionKey);
    const origin = item.origin;
    const threadId = origin?.threadId != null && origin.threadId !== "" ? String(origin.threadId) : undefined;
    const idempotencyKey = (0, announce_idempotency_js_1.buildAnnounceIdempotencyKey)((0, announce_idempotency_js_1.resolveQueueAnnounceId)({
        announceId: item.announceId,
        sessionKey: item.sessionKey,
        enqueuedAt: item.enqueuedAt,
    }));
    await subagentAnnounceDeliveryDeps.callGateway({
        method: "agent",
        params: {
            sessionKey: item.sessionKey,
            message: item.prompt,
            channel: requesterIsSubagent ? undefined : origin?.channel,
            accountId: requesterIsSubagent ? undefined : origin?.accountId,
            to: requesterIsSubagent ? undefined : origin?.to,
            threadId: requesterIsSubagent ? undefined : threadId,
            deliver: !requesterIsSubagent,
            internalEvents: item.internalEvents,
            inputProvenance: {
                kind: "inter_session",
                sourceSessionKey: item.sourceSessionKey,
                sourceChannel: item.sourceChannel ?? message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                sourceTool: item.sourceTool ?? "subagent_announce",
            },
            idempotencyKey,
        },
        timeoutMs: announceTimeoutMs,
    });
}
function loadRequesterSessionEntry(requesterSessionKey) {
    const cfg = subagentAnnounceDeliveryDeps.loadConfig();
    const canonicalKey = (0, subagent_requester_store_key_js_1.resolveRequesterStoreKey)(cfg, requesterSessionKey);
    const agentId = (0, subagent_announce_delivery_runtime_js_1.resolveAgentIdFromSessionKey)(canonicalKey);
    const storePath = (0, subagent_announce_delivery_runtime_js_1.resolveStorePath)(cfg.session?.store, { agentId });
    const store = (0, subagent_announce_delivery_runtime_js_1.loadSessionStore)(storePath);
    const entry = store[canonicalKey];
    return { cfg, entry, canonicalKey };
}
function loadSessionEntryByKey(sessionKey) {
    const cfg = subagentAnnounceDeliveryDeps.loadConfig();
    const agentId = (0, subagent_announce_delivery_runtime_js_1.resolveAgentIdFromSessionKey)(sessionKey);
    const storePath = (0, subagent_announce_delivery_runtime_js_1.resolveStorePath)(cfg.session?.store, { agentId });
    const store = (0, subagent_announce_delivery_runtime_js_1.loadSessionStore)(storePath);
    return store[sessionKey];
}
function buildAnnounceQueueKey(sessionKey, origin) {
    const accountId = (0, session_key_js_1.normalizeAccountId)(origin?.accountId);
    if (!accountId) {
        return sessionKey;
    }
    return `${sessionKey}:acct:${accountId}`;
}
async function maybeQueueSubagentAnnounce(params) {
    if (params.signal?.aborted) {
        return "none";
    }
    const { cfg, entry } = loadRequesterSessionEntry(params.requesterSessionKey);
    const canonicalKey = (0, subagent_requester_store_key_js_1.resolveRequesterStoreKey)(cfg, params.requesterSessionKey);
    const sessionId = entry?.sessionId;
    if (!sessionId) {
        return "none";
    }
    const queueSettings = (0, subagent_announce_delivery_runtime_js_1.resolveQueueSettings)({
        cfg,
        channel: entry?.channel ?? entry?.lastChannel ?? entry?.origin?.provider,
        sessionEntry: entry,
    });
    const isActive = (0, subagent_announce_delivery_runtime_js_1.isEmbeddedPiRunActive)(sessionId);
    const shouldSteer = queueSettings.mode === "steer" || queueSettings.mode === "steer-backlog";
    if (shouldSteer) {
        const steered = (0, subagent_announce_delivery_runtime_js_1.queueEmbeddedPiMessage)(sessionId, params.steerMessage);
        if (steered) {
            return "steered";
        }
    }
    const shouldFollowup = queueSettings.mode === "followup" ||
        queueSettings.mode === "collect" ||
        queueSettings.mode === "steer-backlog" ||
        queueSettings.mode === "interrupt";
    if (isActive && (shouldFollowup || queueSettings.mode === "steer")) {
        const origin = (0, subagent_announce_origin_js_1.resolveAnnounceOrigin)(entry, params.requesterOrigin);
        const didQueue = (0, subagent_announce_queue_js_1.enqueueAnnounce)({
            key: buildAnnounceQueueKey(canonicalKey, origin),
            item: {
                announceId: params.announceId,
                prompt: params.triggerMessage,
                summaryLine: params.summaryLine,
                internalEvents: params.internalEvents,
                enqueuedAt: Date.now(),
                sessionKey: canonicalKey,
                origin,
                sourceSessionKey: params.sourceSessionKey,
                sourceChannel: params.sourceChannel,
                sourceTool: params.sourceTool,
            },
            settings: queueSettings,
            send: sendAnnounce,
        });
        return didQueue ? "queued" : "dropped";
    }
    return "none";
}
async function sendSubagentAnnounceDirectly(params) {
    if (params.signal?.aborted) {
        return {
            delivered: false,
            path: "none",
        };
    }
    const cfg = subagentAnnounceDeliveryDeps.loadConfig();
    const announceTimeoutMs = resolveSubagentAnnounceTimeoutMs(cfg);
    const canonicalRequesterSessionKey = (0, subagent_requester_store_key_js_1.resolveRequesterStoreKey)(cfg, params.targetRequesterSessionKey);
    try {
        const completionDirectOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.completionDirectOrigin);
        const directOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.directOrigin);
        const requesterSessionOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.requesterSessionOrigin);
        // Merge completionDirectOrigin with directOrigin so that missing fields
        // (channel, to, accountId) fall back to the originating session's
        // lastChannel / lastTo. Without this, a completion origin that carries a
        // channel but not a `to` would prevent external delivery.
        const effectiveDirectOrigin = params.expectsCompletionMessage && completionDirectOrigin
            ? (0, delivery_context_js_1.mergeDeliveryContext)(completionDirectOrigin, directOrigin)
            : directOrigin;
        const sessionOnlyOrigin = effectiveDirectOrigin?.channel
            ? effectiveDirectOrigin
            : requesterSessionOrigin;
        const deliveryTarget = !params.requesterIsSubagent
            ? (0, subagent_announce_delivery_runtime_js_1.resolveExternalBestEffortDeliveryTarget)({
                channel: effectiveDirectOrigin?.channel,
                to: effectiveDirectOrigin?.to,
                accountId: effectiveDirectOrigin?.accountId,
                threadId: effectiveDirectOrigin?.threadId,
            })
            : { deliver: false };
        const normalizedSessionOnlyOriginChannel = !params.requesterIsSubagent
            ? (0, message_channel_js_1.normalizeMessageChannel)(sessionOnlyOrigin?.channel)
            : undefined;
        const sessionOnlyOriginChannel = normalizedSessionOnlyOriginChannel &&
            (0, message_channel_js_1.isGatewayMessageChannel)(normalizedSessionOnlyOriginChannel)
            ? normalizedSessionOnlyOriginChannel
            : undefined;
        if (params.signal?.aborted) {
            return {
                delivered: false,
                path: "none",
            };
        }
        await runAnnounceDeliveryWithRetry({
            operation: params.expectsCompletionMessage
                ? "completion direct announce agent call"
                : "direct announce agent call",
            signal: params.signal,
            run: async () => await subagentAnnounceDeliveryDeps.callGateway({
                method: "agent",
                params: {
                    sessionKey: canonicalRequesterSessionKey,
                    message: params.triggerMessage,
                    deliver: deliveryTarget.deliver,
                    bestEffortDeliver: params.bestEffortDeliver,
                    internalEvents: params.internalEvents,
                    channel: deliveryTarget.deliver ? deliveryTarget.channel : sessionOnlyOriginChannel,
                    accountId: deliveryTarget.deliver
                        ? deliveryTarget.accountId
                        : sessionOnlyOriginChannel
                            ? sessionOnlyOrigin?.accountId
                            : undefined,
                    to: deliveryTarget.deliver
                        ? deliveryTarget.to
                        : sessionOnlyOriginChannel
                            ? sessionOnlyOrigin?.to
                            : undefined,
                    threadId: deliveryTarget.deliver
                        ? deliveryTarget.threadId
                        : sessionOnlyOriginChannel
                            ? sessionOnlyOrigin?.threadId
                            : undefined,
                    inputProvenance: {
                        kind: "inter_session",
                        sourceSessionKey: params.sourceSessionKey,
                        sourceChannel: params.sourceChannel ?? message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                        sourceTool: params.sourceTool ?? "subagent_announce",
                    },
                    idempotencyKey: params.directIdempotencyKey,
                },
                expectFinal: true,
                timeoutMs: announceTimeoutMs,
            }),
        });
        return {
            delivered: true,
            path: "direct",
        };
    }
    catch (err) {
        return {
            delivered: false,
            path: "direct",
            error: summarizeDeliveryError(err),
        };
    }
}
async function deliverSubagentAnnouncement(params) {
    return await (0, subagent_announce_dispatch_js_1.runSubagentAnnounceDispatch)({
        expectsCompletionMessage: params.expectsCompletionMessage,
        signal: params.signal,
        queue: async () => await maybeQueueSubagentAnnounce({
            requesterSessionKey: params.requesterSessionKey,
            announceId: params.announceId,
            triggerMessage: params.triggerMessage,
            steerMessage: params.steerMessage,
            summaryLine: params.summaryLine,
            requesterOrigin: params.requesterOrigin,
            sourceSessionKey: params.sourceSessionKey,
            sourceChannel: params.sourceChannel,
            sourceTool: params.sourceTool,
            internalEvents: params.internalEvents,
            signal: params.signal,
        }),
        direct: async () => await sendSubagentAnnounceDirectly({
            targetRequesterSessionKey: params.targetRequesterSessionKey,
            triggerMessage: params.triggerMessage,
            internalEvents: params.internalEvents,
            directIdempotencyKey: params.directIdempotencyKey,
            completionDirectOrigin: params.completionDirectOrigin,
            directOrigin: params.directOrigin,
            requesterSessionOrigin: params.requesterSessionOrigin,
            sourceSessionKey: params.sourceSessionKey,
            sourceChannel: params.sourceChannel,
            sourceTool: params.sourceTool,
            requesterIsSubagent: params.requesterIsSubagent,
            expectsCompletionMessage: params.expectsCompletionMessage,
            signal: params.signal,
            bestEffortDeliver: params.bestEffortDeliver,
        }),
    });
}
exports.__testing = {
    setDepsForTest(overrides) {
        subagentAnnounceDeliveryDeps = overrides
            ? {
                ...defaultSubagentAnnounceDeliveryDeps,
                ...overrides,
            }
            : defaultSubagentAnnounceDeliveryDeps;
    },
};
