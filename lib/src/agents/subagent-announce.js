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
exports.__testing = exports.captureSubagentCompletionReply = exports.buildSubagentSystemPrompt = void 0;
exports.runSubagentAnnounceFlow = runSubagentAnnounceFlow;
const tokens_js_1 = require("../auto-reply/tokens.js");
const runtime_js_1 = require("../runtime.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const announce_idempotency_js_1 = require("./announce-idempotency.js");
const internal_events_js_1 = require("./internal-events.js");
const subagent_announce_delivery_js_1 = require("./subagent-announce-delivery.js");
const subagent_announce_origin_js_1 = require("./subagent-announce-origin.js");
const subagent_announce_output_js_1 = require("./subagent-announce-output.js");
const subagent_announce_runtime_js_1 = require("./subagent-announce.runtime.js");
const subagent_depth_js_1 = require("./subagent-depth.js");
const sessions_send_tokens_js_1 = require("./tools/sessions-send-tokens.js");
const defaultSubagentAnnounceDeps = {
    callGateway: subagent_announce_runtime_js_1.callGateway,
    loadConfig: subagent_announce_runtime_js_1.loadConfig,
    loadSubagentRegistryRuntime,
};
let subagentAnnounceDeps = defaultSubagentAnnounceDeps;
let subagentRegistryRuntimePromise = null;
function loadSubagentRegistryRuntime() {
    subagentRegistryRuntimePromise ?? (subagentRegistryRuntimePromise = Promise.resolve().then(() => __importStar(require("./subagent-announce.registry.runtime.js"))));
    return subagentRegistryRuntimePromise;
}
var subagent_system_prompt_js_1 = require("./subagent-system-prompt.js");
Object.defineProperty(exports, "buildSubagentSystemPrompt", { enumerable: true, get: function () { return subagent_system_prompt_js_1.buildSubagentSystemPrompt; } });
var subagent_announce_output_js_2 = require("./subagent-announce-output.js");
Object.defineProperty(exports, "captureSubagentCompletionReply", { enumerable: true, get: function () { return subagent_announce_output_js_2.captureSubagentCompletionReply; } });
function buildAnnounceReplyInstruction(params) {
    if (params.requesterIsSubagent) {
        return `Convert this completion into a concise internal orchestration update for your parent agent in your own words. Keep this internal context private (don't mention system/log/stats/session details or announce type). If this result is duplicate or no update is needed, reply ONLY: ${tokens_js_1.SILENT_REPLY_TOKEN}.`;
    }
    if (params.expectsCompletionMessage) {
        return `A completed ${params.announceType} is ready for user delivery. Convert the result above into your normal assistant voice and send that user-facing update now. Keep this internal context private (don't mention system/log/stats/session details or announce type).`;
    }
    return `A completed ${params.announceType} is ready for user delivery. Convert the result above into your normal assistant voice and send that user-facing update now. Keep this internal context private (don't mention system/log/stats/session details or announce type), and do not copy the internal event text verbatim. Reply ONLY: ${tokens_js_1.SILENT_REPLY_TOKEN} if this exact result was already delivered to the user in this same turn.`;
}
function buildAnnounceSteerMessage(events) {
    return ((0, internal_events_js_1.formatAgentInternalEventsForPrompt)(events) ||
        "A background task finished. Process the completion update now.");
}
function hasUsableSessionEntry(entry) {
    if (!entry || typeof entry !== "object") {
        return false;
    }
    const sessionId = entry.sessionId;
    return typeof sessionId !== "string" || sessionId.trim() !== "";
}
function buildDescendantWakeMessage(params) {
    return [
        "[Subagent Context] Your prior run ended while waiting for descendant subagent completions.",
        "[Subagent Context] All pending descendants for that run have now settled.",
        "[Subagent Context] Continue your workflow using these results. Spawn more subagents if needed, otherwise send your final answer.",
        "",
        `Task: ${params.taskLabel}`,
        "",
        params.findings,
    ].join("\n");
}
const WAKE_RUN_SUFFIX = ":wake";
function stripWakeRunSuffixes(runId) {
    let next = runId.trim();
    while (next.endsWith(WAKE_RUN_SUFFIX)) {
        next = next.slice(0, -WAKE_RUN_SUFFIX.length);
    }
    return next || runId.trim();
}
function isWakeContinuationRun(runId) {
    const trimmed = runId.trim();
    if (!trimmed) {
        return false;
    }
    return stripWakeRunSuffixes(trimmed) !== trimmed;
}
function stripAndClassifyReply(text) {
    let result = text;
    let didStrip = false;
    const hasLeadingSilentToken = (0, tokens_js_1.startsWithSilentToken)(result, tokens_js_1.SILENT_REPLY_TOKEN);
    if (hasLeadingSilentToken) {
        result = (0, tokens_js_1.stripLeadingSilentToken)(result, tokens_js_1.SILENT_REPLY_TOKEN);
        didStrip = true;
    }
    if (hasLeadingSilentToken || result.toLowerCase().includes(tokens_js_1.SILENT_REPLY_TOKEN.toLowerCase())) {
        result = (0, tokens_js_1.stripSilentToken)(result, tokens_js_1.SILENT_REPLY_TOKEN);
        didStrip = true;
    }
    if (didStrip &&
        (!result.trim() || (0, tokens_js_1.isSilentReplyText)(result, tokens_js_1.SILENT_REPLY_TOKEN) || (0, sessions_send_tokens_js_1.isAnnounceSkip)(result))) {
        return null;
    }
    return result;
}
async function wakeSubagentRunAfterDescendants(params) {
    if (params.signal?.aborted) {
        return false;
    }
    const childEntry = (0, subagent_announce_delivery_js_1.loadSessionEntryByKey)(params.childSessionKey);
    if (!hasUsableSessionEntry(childEntry)) {
        return false;
    }
    const cfg = subagentAnnounceDeps.loadConfig();
    const announceTimeoutMs = (0, subagent_announce_delivery_js_1.resolveSubagentAnnounceTimeoutMs)(cfg);
    const wakeMessage = buildDescendantWakeMessage({
        findings: params.findings,
        taskLabel: params.taskLabel,
    });
    let wakeRunId = "";
    try {
        const wakeResponse = await (0, subagent_announce_delivery_js_1.runAnnounceDeliveryWithRetry)({
            operation: "descendant wake agent call",
            signal: params.signal,
            run: async () => await subagentAnnounceDeps.callGateway({
                method: "agent",
                params: {
                    sessionKey: params.childSessionKey,
                    message: wakeMessage,
                    deliver: false,
                    inputProvenance: {
                        kind: "inter_session",
                        sourceSessionKey: params.childSessionKey,
                        sourceChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                        sourceTool: "subagent_announce",
                    },
                    idempotencyKey: (0, announce_idempotency_js_1.buildAnnounceIdempotencyKey)(`${params.announceId}:wake`),
                },
                timeoutMs: announceTimeoutMs,
            }),
        });
        wakeRunId = (0, string_coerce_js_1.normalizeOptionalString)(wakeResponse?.runId) ?? "";
    }
    catch {
        return false;
    }
    if (!wakeRunId) {
        return false;
    }
    const { replaceSubagentRunAfterSteer } = await loadSubagentRegistryRuntime();
    return replaceSubagentRunAfterSteer({
        previousRunId: params.runId,
        nextRunId: wakeRunId,
        preserveFrozenResultFallback: true,
    });
}
async function runSubagentAnnounceFlow(params) {
    let didAnnounce = false;
    const expectsCompletionMessage = params.expectsCompletionMessage === true;
    const announceType = params.announceType ?? "subagent task";
    let shouldDeleteChildSession = params.cleanup === "delete";
    try {
        let targetRequesterSessionKey = params.requesterSessionKey;
        let targetRequesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(params.requesterOrigin);
        const childSessionId = (() => {
            const entry = (0, subagent_announce_delivery_js_1.loadSessionEntryByKey)(params.childSessionKey);
            return typeof entry?.sessionId === "string" && entry.sessionId.trim()
                ? entry.sessionId.trim()
                : undefined;
        })();
        const settleTimeoutMs = Math.min(Math.max(params.timeoutMs, 1), 120000);
        let reply = params.roundOneReply;
        let outcome = params.outcome;
        if (childSessionId && (0, subagent_announce_runtime_js_1.isEmbeddedPiRunActive)(childSessionId)) {
            const settled = await (0, subagent_announce_runtime_js_1.waitForEmbeddedPiRunEnd)(childSessionId, settleTimeoutMs);
            if (!settled && (0, subagent_announce_runtime_js_1.isEmbeddedPiRunActive)(childSessionId)) {
                shouldDeleteChildSession = false;
                return false;
            }
        }
        if (!reply && params.waitForCompletion !== false) {
            const wait = await (0, subagent_announce_output_js_1.waitForSubagentRunOutcome)(params.childRunId, settleTimeoutMs);
            const applied = (0, subagent_announce_output_js_1.applySubagentWaitOutcome)({
                wait,
                outcome,
                startedAt: params.startedAt,
                endedAt: params.endedAt,
            });
            outcome = applied.outcome;
            params.startedAt = applied.startedAt;
            params.endedAt = applied.endedAt;
        }
        if (!outcome) {
            outcome = { status: "unknown" };
        }
        let requesterDepth = (0, subagent_depth_js_1.getSubagentDepthFromSessionStore)(targetRequesterSessionKey);
        const requesterIsInternalSession = () => requesterDepth >= 1 || (0, session_key_utils_js_1.isCronSessionKey)(targetRequesterSessionKey);
        let childCompletionFindings;
        let subagentRegistryRuntime;
        try {
            subagentRegistryRuntime = await subagentAnnounceDeps.loadSubagentRegistryRuntime();
            if (requesterDepth >= 1 &&
                subagentRegistryRuntime.shouldIgnorePostCompletionAnnounceForSession(targetRequesterSessionKey)) {
                return true;
            }
            const pendingChildDescendantRuns = Math.max(0, subagentRegistryRuntime.countPendingDescendantRuns(params.childSessionKey));
            if (pendingChildDescendantRuns > 0 && announceType !== "cron job") {
                shouldDeleteChildSession = false;
                return false;
            }
            if (typeof subagentRegistryRuntime.listSubagentRunsForRequester === "function") {
                const directChildren = subagentRegistryRuntime.listSubagentRunsForRequester(params.childSessionKey, {
                    requesterRunId: params.childRunId,
                });
                if (Array.isArray(directChildren) && directChildren.length > 0) {
                    childCompletionFindings = (0, subagent_announce_output_js_1.buildChildCompletionFindings)((0, subagent_announce_output_js_1.dedupeLatestChildCompletionRows)((0, subagent_announce_output_js_1.filterCurrentDirectChildCompletionRows)(directChildren, {
                        requesterSessionKey: params.childSessionKey,
                        getLatestSubagentRunByChildSessionKey: subagentRegistryRuntime.getLatestSubagentRunByChildSessionKey,
                    })));
                }
            }
        }
        catch {
            // Best-effort only.
        }
        const announceId = (0, announce_idempotency_js_1.buildAnnounceIdFromChildRun)({
            childSessionKey: params.childSessionKey,
            childRunId: params.childRunId,
        });
        const childRunAlreadyWoken = isWakeContinuationRun(params.childRunId);
        if (params.wakeOnDescendantSettle === true &&
            childCompletionFindings?.trim() &&
            !childRunAlreadyWoken) {
            const wakeAnnounceId = (0, announce_idempotency_js_1.buildAnnounceIdFromChildRun)({
                childSessionKey: params.childSessionKey,
                childRunId: stripWakeRunSuffixes(params.childRunId),
            });
            const woke = await wakeSubagentRunAfterDescendants({
                runId: params.childRunId,
                childSessionKey: params.childSessionKey,
                taskLabel: params.label || params.task || "task",
                findings: childCompletionFindings,
                announceId: wakeAnnounceId,
                signal: params.signal,
            });
            if (woke) {
                shouldDeleteChildSession = false;
                return true;
            }
        }
        if (!childCompletionFindings) {
            const fallbackReply = (0, string_coerce_js_1.normalizeOptionalString)(params.fallbackReply);
            const fallbackIsSilent = Boolean(fallbackReply) &&
                ((0, sessions_send_tokens_js_1.isAnnounceSkip)(fallbackReply) || (0, tokens_js_1.isSilentReplyText)(fallbackReply, tokens_js_1.SILENT_REPLY_TOKEN));
            if (!reply) {
                reply = await (0, subagent_announce_output_js_1.readSubagentOutput)(params.childSessionKey, outcome);
            }
            if (!reply?.trim()) {
                reply = await (0, subagent_announce_output_js_1.readLatestSubagentOutputWithRetry)({
                    sessionKey: params.childSessionKey,
                    maxWaitMs: params.timeoutMs,
                    outcome,
                });
            }
            if (!reply?.trim() && fallbackReply && !fallbackIsSilent) {
                reply = fallbackReply;
            }
            // A worker can finish just after the first wait request timed out.
            // If we already have real completion content, do one cached recheck so
            // the final completion event prefers the authoritative terminal state.
            // This is best-effort; if the recheck fails, keep the known timeout
            // outcome instead of dropping the announcement entirely.
            if (outcome?.status === "timeout" && reply?.trim() && params.waitForCompletion !== false) {
                try {
                    const rechecked = await (0, subagent_announce_output_js_1.waitForSubagentRunOutcome)(params.childRunId, 0);
                    const applied = (0, subagent_announce_output_js_1.applySubagentWaitOutcome)({
                        wait: rechecked,
                        outcome,
                        startedAt: params.startedAt,
                        endedAt: params.endedAt,
                    });
                    outcome = applied.outcome;
                    params.startedAt = applied.startedAt;
                    params.endedAt = applied.endedAt;
                }
                catch {
                    // Best-effort recheck; keep the existing timeout outcome on failure.
                }
            }
            if ((0, sessions_send_tokens_js_1.isAnnounceSkip)(reply) || (0, tokens_js_1.isSilentReplyText)(reply, tokens_js_1.SILENT_REPLY_TOKEN)) {
                if (fallbackReply && !fallbackIsSilent) {
                    const cleaned = stripAndClassifyReply(fallbackReply);
                    if (cleaned === null) {
                        return true;
                    }
                    reply = cleaned;
                }
                else {
                    return true;
                }
            }
            else if (reply) {
                const cleaned = stripAndClassifyReply(reply);
                if (cleaned === null) {
                    if (fallbackReply && !fallbackIsSilent) {
                        const cleanedFallback = stripAndClassifyReply(fallbackReply);
                        if (cleanedFallback === null) {
                            return true;
                        }
                        reply = cleanedFallback;
                    }
                    else {
                        return true;
                    }
                }
                else {
                    reply = cleaned;
                }
            }
        }
        if (!outcome) {
            outcome = { status: "unknown" };
        }
        // Build status label
        const statusLabel = outcome.status === "ok"
            ? "completed successfully"
            : outcome.status === "timeout"
                ? "timed out"
                : outcome.status === "error"
                    ? `failed: ${outcome.error || "unknown error"}`
                    : "finished with unknown status";
        const taskLabel = params.label || params.task || "task";
        const announceSessionId = childSessionId || "unknown";
        const findings = childCompletionFindings || reply || "(no output)";
        let requesterIsSubagent = requesterIsInternalSession();
        if (requesterIsSubagent) {
            const { isSubagentSessionRunActive, resolveRequesterForChildSession, shouldIgnorePostCompletionAnnounceForSession, } = subagentRegistryRuntime ?? (await loadSubagentRegistryRuntime());
            if (!isSubagentSessionRunActive(targetRequesterSessionKey)) {
                if (shouldIgnorePostCompletionAnnounceForSession(targetRequesterSessionKey)) {
                    return true;
                }
                const parentSessionEntry = (0, subagent_announce_delivery_js_1.loadSessionEntryByKey)(targetRequesterSessionKey);
                const parentSessionAlive = hasUsableSessionEntry(parentSessionEntry);
                if (!parentSessionAlive) {
                    const fallback = resolveRequesterForChildSession(targetRequesterSessionKey);
                    if (!fallback?.requesterSessionKey) {
                        shouldDeleteChildSession = false;
                        return false;
                    }
                    targetRequesterSessionKey = fallback.requesterSessionKey;
                    targetRequesterOrigin =
                        (0, delivery_context_js_1.normalizeDeliveryContext)(fallback.requesterOrigin) ?? targetRequesterOrigin;
                    requesterDepth = (0, subagent_depth_js_1.getSubagentDepthFromSessionStore)(targetRequesterSessionKey);
                    requesterIsSubagent = requesterIsInternalSession();
                }
            }
        }
        const replyInstruction = buildAnnounceReplyInstruction({
            requesterIsSubagent,
            announceType,
            expectsCompletionMessage,
        });
        const statsLine = await (0, subagent_announce_output_js_1.buildCompactAnnounceStatsLine)({
            sessionKey: params.childSessionKey,
            startedAt: params.startedAt,
            endedAt: params.endedAt,
        });
        const internalEvents = [
            {
                type: "task_completion",
                source: announceType === "cron job" ? "cron" : "subagent",
                childSessionKey: params.childSessionKey,
                childSessionId: announceSessionId,
                announceType,
                taskLabel,
                status: outcome.status,
                statusLabel,
                result: findings,
                statsLine,
                replyInstruction,
            },
        ];
        const triggerMessage = buildAnnounceSteerMessage(internalEvents);
        // Send to the requester session. For nested subagents this is an internal
        // follow-up injection (deliver=false) so the orchestrator receives it.
        let directOrigin = targetRequesterOrigin;
        if (!requesterIsSubagent) {
            const { entry } = (0, subagent_announce_delivery_js_1.loadRequesterSessionEntry)(targetRequesterSessionKey);
            directOrigin = (0, subagent_announce_origin_js_1.resolveAnnounceOrigin)(entry, targetRequesterOrigin);
        }
        const completionDirectOrigin = expectsCompletionMessage && !requesterIsSubagent
            ? await (0, subagent_announce_delivery_js_1.resolveSubagentCompletionOrigin)({
                childSessionKey: params.childSessionKey,
                requesterSessionKey: targetRequesterSessionKey,
                requesterOrigin: directOrigin,
                childRunId: params.childRunId,
                spawnMode: params.spawnMode,
                expectsCompletionMessage,
            })
            : targetRequesterOrigin;
        const directIdempotencyKey = (0, announce_idempotency_js_1.buildAnnounceIdempotencyKey)(announceId);
        const delivery = await (0, subagent_announce_delivery_js_1.deliverSubagentAnnouncement)({
            requesterSessionKey: targetRequesterSessionKey,
            announceId,
            triggerMessage,
            steerMessage: triggerMessage,
            internalEvents,
            summaryLine: taskLabel,
            requesterSessionOrigin: targetRequesterOrigin,
            requesterOrigin: expectsCompletionMessage && !requesterIsSubagent
                ? completionDirectOrigin
                : targetRequesterOrigin,
            completionDirectOrigin,
            directOrigin,
            sourceSessionKey: params.childSessionKey,
            sourceChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            sourceTool: "subagent_announce",
            targetRequesterSessionKey,
            requesterIsSubagent,
            expectsCompletionMessage: expectsCompletionMessage,
            bestEffortDeliver: params.bestEffortDeliver,
            directIdempotencyKey,
            signal: params.signal,
        });
        didAnnounce = delivery.delivered;
        if (!delivery.delivered && delivery.path === "direct" && delivery.error) {
            runtime_js_1.defaultRuntime.error?.(`Subagent completion direct announce failed for run ${params.childRunId}: ${delivery.error}`);
        }
    }
    catch (err) {
        runtime_js_1.defaultRuntime.error?.(`Subagent announce failed: ${String(err)}`);
        // Best-effort follow-ups; ignore failures to avoid breaking the caller response.
    }
    finally {
        // Patch label after all writes complete
        if (params.label) {
            try {
                await subagentAnnounceDeps.callGateway({
                    method: "sessions.patch",
                    params: { key: params.childSessionKey, label: params.label },
                    timeoutMs: 10000,
                });
            }
            catch {
                // Best-effort
            }
        }
        if (shouldDeleteChildSession) {
            try {
                await subagentAnnounceDeps.callGateway({
                    method: "sessions.delete",
                    params: {
                        key: params.childSessionKey,
                        deleteTranscript: true,
                        emitLifecycleHooks: params.spawnMode === "session",
                    },
                    timeoutMs: 10000,
                });
            }
            catch {
                // ignore
            }
        }
    }
    return didAnnounce;
}
exports.__testing = {
    setDepsForTest(overrides) {
        subagentAnnounceDeps = overrides
            ? {
                ...defaultSubagentAnnounceDeps,
                ...overrides,
            }
            : defaultSubagentAnnounceDeps;
    },
};
