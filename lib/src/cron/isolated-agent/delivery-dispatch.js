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
exports.matchesMessagingToolDeliveryTarget = matchesMessagingToolDeliveryTarget;
exports.resolveCronDeliveryBestEffort = resolveCronDeliveryBestEffort;
exports.resetCompletedDirectCronDeliveriesForTests = resetCompletedDirectCronDeliveriesForTests;
exports.getCompletedDirectCronDeliveriesCountForTests = getCompletedDirectCronDeliveriesCountForTests;
exports.dispatchCronDelivery = dispatchCronDelivery;
const tokens_js_1 = require("../../auto-reply/tokens.js");
const main_session_js_1 = require("../../config/sessions/main-session.js");
const backoff_js_1 = require("../../infra/backoff.js");
const errors_js_1 = require("../../infra/errors.js");
const target_normalization_js_1 = require("../../infra/outbound/target-normalization.js");
const payload_js_1 = require("../../interactive/payload.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const jobs_js_1 = require("../service/jobs.js");
const helpers_js_1 = require("./helpers.js");
const subagent_followup_hints_js_1 = require("./subagent-followup-hints.js");
function normalizeDeliveryTarget(channel, to) {
    const toTrimmed = to.trim();
    return (0, target_normalization_js_1.normalizeTargetForProvider)(channel, toTrimmed) ?? toTrimmed;
}
function normalizeSilentReplyText(text) {
    if (!text) {
        return { text, strippedTrailingSilentToken: false };
    }
    if ((0, tokens_js_1.isSilentReplyText)(text, tokens_js_1.SILENT_REPLY_TOKEN)) {
        return { text: undefined, strippedTrailingSilentToken: false };
    }
    let next = text;
    const hasLeadingSilentToken = (0, tokens_js_1.startsWithSilentToken)(next, tokens_js_1.SILENT_REPLY_TOKEN);
    if (hasLeadingSilentToken) {
        next = (0, tokens_js_1.stripLeadingSilentToken)(next, tokens_js_1.SILENT_REPLY_TOKEN);
    }
    let strippedTrailingSilentToken = false;
    if (hasLeadingSilentToken || next.toLowerCase().includes(tokens_js_1.SILENT_REPLY_TOKEN.toLowerCase())) {
        const trimmedBefore = next.trim();
        const stripped = (0, tokens_js_1.stripSilentToken)(next, tokens_js_1.SILENT_REPLY_TOKEN);
        strippedTrailingSilentToken = stripped !== trimmedBefore;
        next = stripped;
    }
    if (!next.trim() || (0, tokens_js_1.isSilentReplyText)(next, tokens_js_1.SILENT_REPLY_TOKEN)) {
        return { text: undefined, strippedTrailingSilentToken };
    }
    return { text: next, strippedTrailingSilentToken };
}
function matchesMessagingToolDeliveryTarget(target, delivery) {
    if (!delivery.channel || !delivery.to || !target.to) {
        return false;
    }
    const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(delivery.channel);
    const provider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(target.provider);
    if (provider && provider !== "message" && provider !== channel) {
        return false;
    }
    if (target.accountId && delivery.accountId && target.accountId !== delivery.accountId) {
        return false;
    }
    // Strip :topic:NNN from message targets and normalize Feishu/Lark prefixes on
    // both sides so cron duplicate suppression compares canonical IDs.
    const normalizedTargetTo = normalizeDeliveryTarget(channel, target.to.replace(/:topic:\d+$/, ""));
    const normalizedDeliveryTo = normalizeDeliveryTarget(channel, delivery.to);
    return normalizedTargetTo === normalizedDeliveryTo;
}
function resolveCronDeliveryBestEffort(job) {
    return job.delivery?.bestEffort === true;
}
const TRANSIENT_DIRECT_CRON_DELIVERY_ERROR_PATTERNS = [
    /\berrorcode=unavailable\b/i,
    /\bstatus\s*[:=]\s*"?unavailable\b/i,
    /\bUNAVAILABLE\b/,
    /no active .* listener/i,
    /gateway not connected/i,
    /gateway closed \(1006/i,
    /gateway timeout/i,
    /\b(econnreset|econnrefused|etimedout|enotfound|ehostunreach|network error)\b/i,
];
const PERMANENT_DIRECT_CRON_DELIVERY_ERROR_PATTERNS = [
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
const STALE_CRON_DELIVERY_MAX_START_DELAY_MS = 3 * 60 * 60000;
let gatewayCallRuntimePromise;
let deliveryOutboundRuntimePromise;
let deliverySubagentRegistryRuntimePromise;
let deliveryLoggerRuntimePromise;
let subagentFollowupRuntimePromise;
const COMPLETED_DIRECT_CRON_DELIVERIES = new Map();
async function loadGatewayCallRuntime() {
    gatewayCallRuntimePromise ?? (gatewayCallRuntimePromise = Promise.resolve().then(() => __importStar(require("../../gateway/call.runtime.js"))));
    return await gatewayCallRuntimePromise;
}
async function loadDeliveryOutboundRuntime() {
    deliveryOutboundRuntimePromise ?? (deliveryOutboundRuntimePromise = Promise.resolve().then(() => __importStar(require("./delivery-outbound.runtime.js"))));
    return await deliveryOutboundRuntimePromise;
}
async function loadDeliverySubagentRegistryRuntime() {
    deliverySubagentRegistryRuntimePromise ?? (deliverySubagentRegistryRuntimePromise = Promise.resolve().then(() => __importStar(require("./delivery-subagent-registry.runtime.js"))));
    return await deliverySubagentRegistryRuntimePromise;
}
async function loadDeliveryLoggerRuntime() {
    deliveryLoggerRuntimePromise ?? (deliveryLoggerRuntimePromise = Promise.resolve().then(() => __importStar(require("./delivery-logger.runtime.js"))));
    return await deliveryLoggerRuntimePromise;
}
async function loadSubagentFollowupRuntime() {
    subagentFollowupRuntimePromise ?? (subagentFollowupRuntimePromise = Promise.resolve().then(() => __importStar(require("./subagent-followup.runtime.js"))));
    return await subagentFollowupRuntimePromise;
}
async function logCronDeliveryWarn(message) {
    const { logWarn } = await loadDeliveryLoggerRuntime();
    logWarn(message);
}
async function logCronDeliveryError(message) {
    const { logError } = await loadDeliveryLoggerRuntime();
    logError(message);
}
function logCronDeliveryErrorDeferred(message) {
    void loadDeliveryLoggerRuntime().then(({ logError }) => {
        logError(message);
    });
}
function cloneDeliveryResults(results) {
    return results.map((result) => ({
        ...result,
        ...(result.meta ? { meta: { ...result.meta } } : {}),
    }));
}
function pruneCompletedDirectCronDeliveries(now) {
    const ttlMs = process.env.OPENCLAW_TEST_FAST === "1" ? 60000 : 24 * 60 * 60 * 1000;
    for (const [key, entry] of COMPLETED_DIRECT_CRON_DELIVERIES) {
        if (now - entry.ts >= ttlMs) {
            COMPLETED_DIRECT_CRON_DELIVERIES.delete(key);
        }
    }
    const maxEntries = 2000;
    if (COMPLETED_DIRECT_CRON_DELIVERIES.size <= maxEntries) {
        return;
    }
    const entries = [...COMPLETED_DIRECT_CRON_DELIVERIES.entries()].toSorted((a, b) => a[1].ts - b[1].ts);
    const toDelete = COMPLETED_DIRECT_CRON_DELIVERIES.size - maxEntries;
    for (let i = 0; i < toDelete; i += 1) {
        const oldest = entries[i];
        if (!oldest) {
            break;
        }
        COMPLETED_DIRECT_CRON_DELIVERIES.delete(oldest[0]);
    }
}
function resolveCronDeliveryScheduledAtMs(params) {
    const scheduledAt = params.job.state?.nextRunAtMs;
    return (0, jobs_js_1.hasScheduledNextRunAtMs)(scheduledAt) ? scheduledAt : params.runStartedAt;
}
function resolveCronDeliveryStartDelayMs(params) {
    return params.runStartedAt - resolveCronDeliveryScheduledAtMs(params);
}
function isStaleCronDelivery(params) {
    return resolveCronDeliveryStartDelayMs(params) > STALE_CRON_DELIVERY_MAX_START_DELAY_MS;
}
function rememberCompletedDirectCronDelivery(idempotencyKey, results) {
    const now = Date.now();
    COMPLETED_DIRECT_CRON_DELIVERIES.set(idempotencyKey, {
        ts: now,
        results: cloneDeliveryResults(results),
    });
    pruneCompletedDirectCronDeliveries(now);
}
function getCompletedDirectCronDelivery(idempotencyKey) {
    const now = Date.now();
    pruneCompletedDirectCronDeliveries(now);
    const cached = COMPLETED_DIRECT_CRON_DELIVERIES.get(idempotencyKey);
    if (!cached) {
        return undefined;
    }
    return cloneDeliveryResults(cached.results);
}
function buildDirectCronDeliveryIdempotencyKey(params) {
    const threadId = params.delivery.threadId == null || params.delivery.threadId === ""
        ? ""
        : String(params.delivery.threadId);
    const accountId = params.delivery.accountId?.trim() ?? "";
    const normalizedTo = normalizeDeliveryTarget(params.delivery.channel, params.delivery.to);
    return `cron-direct-delivery:v1:${params.runSessionId}:${params.delivery.channel}:${accountId}:${normalizedTo}:${threadId}`;
}
function shouldQueueCronAwareness(job, deliveryBestEffort) {
    // Keep issue #52136 scoped to isolated runs. Session-bound cron jobs keep
    // their existing behavior, and best-effort sends may only partially deliver.
    return job.sessionTarget === "isolated" && !deliveryBestEffort;
}
function resolveCronAwarenessMainSessionKey(params) {
    return params.cfg.session?.scope === "global"
        ? (0, main_session_js_1.resolveMainSessionKey)(params.cfg)
        : (0, main_session_js_1.resolveAgentMainSessionKey)({ cfg: params.cfg, agentId: params.agentId });
}
async function queueCronAwarenessSystemEvent(params) {
    const text = params.deliveryPayloads
        ? (0, helpers_js_1.pickLastNonEmptyTextFromPayloads)(params.deliveryPayloads)
        : ((0, string_coerce_js_1.normalizeOptionalString)(params.outputText) ??
            (0, string_coerce_js_1.normalizeOptionalString)(params.synthesizedText));
    if (!text) {
        return;
    }
    try {
        const { enqueueSystemEvent } = await loadDeliveryOutboundRuntime();
        enqueueSystemEvent(text, {
            sessionKey: resolveCronAwarenessMainSessionKey({
                cfg: params.cfg,
                agentId: params.agentId,
            }),
            contextKey: params.deliveryIdempotencyKey,
            trusted: false,
        });
    }
    catch (err) {
        await logCronDeliveryWarn(`[cron:${params.jobId}] failed to queue isolated cron awareness for the main session: ${(0, errors_js_1.formatErrorMessage)(err)}`);
    }
}
function resetCompletedDirectCronDeliveriesForTests() {
    COMPLETED_DIRECT_CRON_DELIVERIES.clear();
}
function getCompletedDirectCronDeliveriesCountForTests() {
    return COMPLETED_DIRECT_CRON_DELIVERIES.size;
}
function summarizeDirectCronDeliveryError(error) {
    if (error instanceof Error) {
        return error.message || "error";
    }
    if (typeof error === "string") {
        return error;
    }
    try {
        return JSON.stringify(error) || String(error);
    }
    catch {
        return String(error);
    }
}
function isTransientDirectCronDeliveryError(error) {
    const message = summarizeDirectCronDeliveryError(error);
    if (!message) {
        return false;
    }
    if (PERMANENT_DIRECT_CRON_DELIVERY_ERROR_PATTERNS.some((re) => re.test(message))) {
        return false;
    }
    return TRANSIENT_DIRECT_CRON_DELIVERY_ERROR_PATTERNS.some((re) => re.test(message));
}
function resolveDirectCronRetryDelaysMs() {
    return process.env.NODE_ENV === "test" && process.env.OPENCLAW_TEST_FAST === "1"
        ? [0, 0, 0]
        : [5000, 10000, 20000];
}
async function retryTransientDirectCronDelivery(params) {
    const retryDelaysMs = resolveDirectCronRetryDelaysMs();
    let retryIndex = 0;
    for (;;) {
        if (params.signal?.aborted) {
            throw new Error("cron delivery aborted");
        }
        try {
            return await params.run();
        }
        catch (err) {
            const delayMs = retryDelaysMs[retryIndex];
            if (delayMs == null || !isTransientDirectCronDeliveryError(err) || params.signal?.aborted) {
                throw err;
            }
            const nextAttempt = retryIndex + 2;
            const maxAttempts = retryDelaysMs.length + 1;
            await logCronDeliveryWarn(`[cron:${params.jobId}] transient direct announce delivery failure, retrying ${nextAttempt}/${maxAttempts} in ${Math.round(delayMs / 1000)}s: ${summarizeDirectCronDeliveryError(err)}`);
            retryIndex += 1;
            await (0, backoff_js_1.sleepWithAbort)(delayMs, params.signal);
        }
    }
}
async function dispatchCronDelivery(params) {
    const skipMessagingToolDelivery = params.skipMessagingToolDelivery === true;
    let summary = params.summary;
    let outputText = params.outputText;
    let synthesizedText = params.synthesizedText;
    let deliveryPayloads = params.deliveryPayloads;
    // Shared callers can treat a matching message-tool send as the completed
    // delivery path. Cron-owned callers keep this false so direct cron delivery
    // remains the only source of delivered state.
    let delivered = skipMessagingToolDelivery;
    let deliveryAttempted = skipMessagingToolDelivery;
    const failDeliveryTarget = (error) => params.withRunSession({
        status: "error",
        error,
        errorKind: "delivery-target",
        summary,
        outputText,
        deliveryAttempted,
        ...params.telemetry,
    });
    const cleanupDirectCronSessionIfNeeded = async () => {
        if (!params.job.deleteAfterRun) {
            return;
        }
        try {
            const { callGateway } = await loadGatewayCallRuntime();
            await callGateway({
                method: "sessions.delete",
                params: {
                    key: params.agentSessionKey,
                    deleteTranscript: true,
                    emitLifecycleHooks: false,
                },
                timeoutMs: 10000,
            });
        }
        catch {
            // Best-effort; direct delivery result should still be returned.
        }
    };
    const finishSilentReplyDelivery = async () => {
        deliveryAttempted = true;
        await cleanupDirectCronSessionIfNeeded();
        return params.withRunSession({
            status: "ok",
            summary,
            outputText,
            delivered: false,
            deliveryAttempted: true,
            ...params.telemetry,
        });
    };
    const deliverViaDirect = async (delivery, options) => {
        const { buildOutboundSessionContext, createOutboundSendDeps, deliverOutboundPayloads, resolveAgentOutboundIdentity, } = await loadDeliveryOutboundRuntime();
        const identity = resolveAgentOutboundIdentity(params.cfgWithAgentDefaults, params.agentId);
        const deliveryIdempotencyKey = buildDirectCronDeliveryIdempotencyKey({
            runSessionId: params.runSessionId,
            delivery,
        });
        try {
            const rawPayloads = deliveryPayloads.length > 0
                ? deliveryPayloads
                : synthesizedText
                    ? [{ text: synthesizedText }]
                    : [];
            const payloadsForDelivery = rawPayloads
                .map((p) => {
                if (!p.text) {
                    return p;
                }
                const normalized = normalizeSilentReplyText(p.text);
                return {
                    ...p,
                    text: normalized.strippedTrailingSilentToken ? undefined : normalized.text,
                };
            })
                .filter((p) => (0, payload_js_1.hasReplyPayloadContent)(p, { trimText: true }));
            if (payloadsForDelivery.length === 0) {
                return await finishSilentReplyDelivery();
            }
            if (params.isAborted()) {
                return params.withRunSession({
                    status: "error",
                    error: params.abortReason(),
                    deliveryAttempted,
                    ...params.telemetry,
                });
            }
            if (params.deliveryRequested &&
                isStaleCronDelivery({
                    job: params.job,
                    runStartedAt: params.runStartedAt,
                })) {
                deliveryAttempted = true;
                const nowMs = Date.now();
                const scheduledAtMs = resolveCronDeliveryScheduledAtMs({
                    job: params.job,
                    runStartedAt: params.runStartedAt,
                });
                const startDelayMs = resolveCronDeliveryStartDelayMs({
                    job: params.job,
                    runStartedAt: params.runStartedAt,
                });
                await logCronDeliveryWarn(`[cron:${params.job.id}] skipping stale delivery scheduled at ${new Date(scheduledAtMs).toISOString()}, started ${Math.round(startDelayMs / 60000)}m late, current age ${Math.round((nowMs - scheduledAtMs) / 60000)}m`);
                return params.withRunSession({
                    status: "ok",
                    summary,
                    outputText,
                    deliveryAttempted,
                    delivered: false,
                    ...params.telemetry,
                });
            }
            deliveryAttempted = true;
            const cachedResults = getCompletedDirectCronDelivery(deliveryIdempotencyKey);
            if (cachedResults) {
                // Cached entries are only recorded after a successful non-empty delivery.
                delivered = true;
                return null;
            }
            const deliverySession = buildOutboundSessionContext({
                cfg: params.cfgWithAgentDefaults,
                agentId: params.agentId,
                sessionKey: params.agentSessionKey,
            });
            // Track bestEffort partial failures so we can log them and avoid
            // marking the job as delivered when payloads were silently dropped.
            let hadPartialFailure = false;
            const onError = params.deliveryBestEffort
                ? (err, _payload) => {
                    hadPartialFailure = true;
                    logCronDeliveryErrorDeferred(`[cron:${params.job.id}] delivery payload failed (bestEffort): ${(0, errors_js_1.formatErrorMessage)(err)}`);
                }
                : undefined;
            const runDelivery = async () => await deliverOutboundPayloads({
                cfg: params.cfgWithAgentDefaults,
                channel: delivery.channel,
                to: delivery.to,
                accountId: delivery.accountId,
                threadId: delivery.threadId,
                payloads: payloadsForDelivery,
                session: deliverySession,
                identity,
                bestEffort: params.deliveryBestEffort,
                deps: createOutboundSendDeps(params.deps),
                abortSignal: params.abortSignal,
                onError,
                // Isolated cron direct delivery uses its own transient retry loop.
                // Keep all attempts out of the write-ahead delivery queue so a
                // late-successful first send cannot leave behind a failed queue
                // entry that replays on the next restart.
                // See: https://github.com/openclaw/openclaw/issues/40545
                skipQueue: true,
            });
            const deliveryResults = options?.retryTransient
                ? await retryTransientDirectCronDelivery({
                    jobId: params.job.id,
                    signal: params.abortSignal,
                    run: runDelivery,
                })
                : await runDelivery();
            // Only mark delivered when ALL payloads succeeded (no partial failure).
            delivered = deliveryResults.length > 0 && !hadPartialFailure;
            // Intentionally leave partial success uncached: replay may duplicate the
            // successful subset, but caching it here would permanently drop the
            // failed payloads by converting the replay into delivered=true.
            if (delivered && shouldQueueCronAwareness(params.job, params.deliveryBestEffort)) {
                await queueCronAwarenessSystemEvent({
                    cfg: params.cfgWithAgentDefaults,
                    jobId: params.job.id,
                    agentId: params.agentId,
                    deliveryIdempotencyKey,
                    outputText,
                    synthesizedText,
                    deliveryPayloads: payloadsForDelivery,
                });
            }
            if (delivered) {
                rememberCompletedDirectCronDelivery(deliveryIdempotencyKey, deliveryResults);
            }
            return null;
        }
        catch (err) {
            if (!params.deliveryBestEffort) {
                return params.withRunSession({
                    status: "error",
                    summary,
                    outputText,
                    error: String(err),
                    deliveryAttempted,
                    ...params.telemetry,
                });
            }
            await logCronDeliveryError(`[cron:${params.job.id}] delivery failed (bestEffort): ${(0, errors_js_1.formatErrorMessage)(err)}`);
            return null;
        }
    };
    const finalizeTextDelivery = async (delivery) => {
        if (!synthesizedText) {
            return null;
        }
        const initialSynthesizedText = synthesizedText.trim();
        const expectedSubagentFollowup = (0, subagent_followup_hints_js_1.expectsSubagentFollowup)(initialSynthesizedText);
        const subagentRegistryRuntime = await loadDeliverySubagentRegistryRuntime();
        let activeSubagentRuns = subagentRegistryRuntime.countActiveDescendantRuns(params.agentSessionKey);
        const shouldCheckCompletedDescendants = activeSubagentRuns === 0 && (0, subagent_followup_hints_js_1.isLikelyInterimCronMessage)(initialSynthesizedText);
        const needsSubagentFollowupRuntime = shouldCheckCompletedDescendants || activeSubagentRuns > 0 || expectedSubagentFollowup;
        const subagentFollowupRuntime = needsSubagentFollowupRuntime
            ? await loadSubagentFollowupRuntime()
            : undefined;
        // Also check for already-completed descendants. If the subagent finished
        // before delivery-dispatch runs, activeSubagentRuns is 0 and
        // expectedSubagentFollowup may be false (e.g. cron said "on it" which
        // doesn't match the narrow hint list). We still need to use the
        // descendant's output instead of the interim cron text.
        const completedDescendantReply = shouldCheckCompletedDescendants
            ? await subagentFollowupRuntime?.readDescendantSubagentFallbackReply({
                sessionKey: params.agentSessionKey,
                runStartedAt: params.runStartedAt,
            })
            : undefined;
        const hadDescendants = activeSubagentRuns > 0 || Boolean(completedDescendantReply);
        if (activeSubagentRuns > 0 || expectedSubagentFollowup) {
            let finalReply = await subagentFollowupRuntime?.waitForDescendantSubagentSummary({
                sessionKey: params.agentSessionKey,
                initialReply: initialSynthesizedText,
                timeoutMs: params.timeoutMs,
                observedActiveDescendants: activeSubagentRuns > 0 || expectedSubagentFollowup,
            });
            activeSubagentRuns = subagentRegistryRuntime.countActiveDescendantRuns(params.agentSessionKey);
            if (!finalReply && activeSubagentRuns === 0) {
                finalReply = await subagentFollowupRuntime?.readDescendantSubagentFallbackReply({
                    sessionKey: params.agentSessionKey,
                    runStartedAt: params.runStartedAt,
                });
            }
            if (finalReply && activeSubagentRuns === 0) {
                outputText = finalReply;
                summary = (0, helpers_js_1.pickSummaryFromOutput)(finalReply) ?? summary;
                synthesizedText = finalReply;
                deliveryPayloads = [{ text: finalReply }];
            }
        }
        else if (completedDescendantReply) {
            // Descendants already finished before we got here. Use their output
            // directly instead of the cron agent's interim text.
            outputText = completedDescendantReply;
            summary = (0, helpers_js_1.pickSummaryFromOutput)(completedDescendantReply) ?? summary;
            synthesizedText = completedDescendantReply;
            deliveryPayloads = [{ text: completedDescendantReply }];
        }
        if (activeSubagentRuns > 0) {
            // Parent orchestration is still in progress; avoid announcing a partial
            // update to the main requester. Mark deliveryAttempted so the timer does
            // not fire a redundant enqueueSystemEvent fallback (double-announce bug).
            deliveryAttempted = true;
            return params.withRunSession({
                status: "ok",
                summary,
                outputText,
                deliveryAttempted,
                ...params.telemetry,
            });
        }
        if (hadDescendants &&
            synthesizedText.trim() === initialSynthesizedText &&
            (0, subagent_followup_hints_js_1.isLikelyInterimCronMessage)(initialSynthesizedText) &&
            !(0, tokens_js_1.isSilentReplyText)(initialSynthesizedText, tokens_js_1.SILENT_REPLY_TOKEN)) {
            // Descendants existed but no post-orchestration synthesis arrived AND
            // no descendant fallback reply was available. Suppress stale parent
            // text like "on it, pulling everything together". Mark deliveryAttempted
            // so the timer does not fire a redundant enqueueSystemEvent fallback.
            deliveryAttempted = true;
            return params.withRunSession({
                status: "ok",
                summary,
                outputText,
                deliveryAttempted,
                ...params.telemetry,
            });
        }
        const normalizedSynthesizedText = normalizeSilentReplyText(synthesizedText);
        if (normalizedSynthesizedText.text === undefined ||
            normalizedSynthesizedText.strippedTrailingSilentToken) {
            return await finishSilentReplyDelivery();
        }
        synthesizedText = normalizedSynthesizedText.text;
        outputText = synthesizedText;
        if (params.isAborted()) {
            return params.withRunSession({
                status: "error",
                error: params.abortReason(),
                deliveryAttempted,
                ...params.telemetry,
            });
        }
        try {
            return await deliverViaDirect(delivery, { retryTransient: true });
        }
        finally {
            await cleanupDirectCronSessionIfNeeded();
        }
    };
    if (params.deliveryRequested && !params.skipHeartbeatDelivery && !skipMessagingToolDelivery) {
        if (!params.resolvedDelivery.ok) {
            if (!params.deliveryBestEffort) {
                return {
                    result: failDeliveryTarget(params.resolvedDelivery.error.message),
                    delivered,
                    deliveryAttempted,
                    summary,
                    outputText,
                    synthesizedText,
                    deliveryPayloads,
                };
            }
            await logCronDeliveryWarn(`[cron:${params.job.id}] ${params.resolvedDelivery.error.message}`);
            return {
                result: params.withRunSession({
                    status: "ok",
                    summary,
                    outputText,
                    deliveryAttempted,
                    ...params.telemetry,
                }),
                delivered,
                deliveryAttempted,
                summary,
                outputText,
                synthesizedText,
                deliveryPayloads,
            };
        }
        // Finalize descendant/subagent output first for text-only cron runs, then
        // send through the real outbound adapter so delivered=true always reflects
        // an actual channel send instead of internal announce routing.
        const useDirectDelivery = params.deliveryPayloadHasStructuredContent || params.resolvedDelivery.threadId != null;
        if (useDirectDelivery) {
            const directResult = await deliverViaDirect(params.resolvedDelivery);
            if (directResult) {
                return {
                    result: directResult,
                    delivered,
                    deliveryAttempted,
                    summary,
                    outputText,
                    synthesizedText,
                    deliveryPayloads,
                };
            }
        }
        else {
            const finalizedTextResult = await finalizeTextDelivery(params.resolvedDelivery);
            if (finalizedTextResult) {
                return {
                    result: finalizedTextResult,
                    delivered,
                    deliveryAttempted,
                    summary,
                    outputText,
                    synthesizedText,
                    deliveryPayloads,
                };
            }
        }
    }
    return {
        delivered,
        deliveryAttempted,
        summary,
        outputText,
        synthesizedText,
        deliveryPayloads,
    };
}
