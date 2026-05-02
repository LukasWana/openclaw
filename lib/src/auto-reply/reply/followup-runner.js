"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createFollowupRunner = createFollowupRunner;
const node_crypto_1 = __importDefault(require("node:crypto"));
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bootstrap_budget_js_1 = require("../../agents/bootstrap-budget.js");
const context_js_1 = require("../../agents/context.js");
const defaults_js_1 = require("../../agents/defaults.js");
const model_fallback_js_1 = require("../../agents/model-fallback.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const pi_embedded_js_1 = require("../../agents/pi-embedded.js");
const globals_js_1 = require("../../globals.js");
const agent_events_js_1 = require("../../infra/agent-events.js");
const errors_js_1 = require("../../infra/errors.js");
const runtime_js_1 = require("../../runtime.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const heartbeat_js_1 = require("../heartbeat.js");
const tokens_js_1 = require("../tokens.js");
const agent_runner_memory_js_1 = require("./agent-runner-memory.js");
const agent_runner_utils_js_1 = require("./agent-runner-utils.js");
const followup_delivery_js_1 = require("./followup-delivery.js");
const origin_routing_js_1 = require("./origin-routing.js");
const queue_js_1 = require("./queue.js");
const reply_run_registry_js_1 = require("./reply-run-registry.js");
const route_reply_js_1 = require("./route-reply.js");
const session_run_accounting_js_1 = require("./session-run-accounting.js");
const typing_mode_js_1 = require("./typing-mode.js");
function createFollowupRunner(params) {
    const { opts, typing, typingMode, sessionEntry, sessionStore, sessionKey, storePath, defaultModel, agentCfgContextTokens, } = params;
    const typingSignals = (0, typing_mode_js_1.createTypingSignaler)({
        typing,
        mode: typingMode,
        isHeartbeat: opts?.isHeartbeat === true,
    });
    /**
     * Sends followup payloads, routing to the originating channel if set.
     *
     * When originatingChannel/originatingTo are set on the queued run,
     * replies are routed directly to that provider instead of using the
     * session's current dispatcher. This ensures replies go back to
     * where the message originated.
     */
    const sendFollowupPayloads = async (payloads, queued) => {
        // Check if we should route to originating channel.
        const { originatingChannel, originatingTo } = queued;
        const runtimeConfig = (0, agent_runner_utils_js_1.resolveQueuedReplyRuntimeConfig)(queued.run.config);
        const shouldRouteToOriginating = (0, route_reply_js_1.isRoutableChannel)(originatingChannel) && originatingTo;
        if (!shouldRouteToOriginating && !opts?.onBlockReply) {
            (0, globals_js_1.logVerbose)("followup queue: no onBlockReply handler; dropping payloads");
            return;
        }
        for (const payload of payloads) {
            if (!payload || !(0, reply_payload_1.hasOutboundReplyContent)(payload)) {
                continue;
            }
            if ((0, tokens_js_1.isSilentReplyText)(payload.text, tokens_js_1.SILENT_REPLY_TOKEN) &&
                !(0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia) {
                continue;
            }
            await typingSignals.signalTextDelta(payload.text);
            // Route to originating channel if set, otherwise fall back to dispatcher.
            if (shouldRouteToOriginating) {
                const result = await (0, route_reply_js_1.routeReply)({
                    payload,
                    channel: originatingChannel,
                    to: originatingTo,
                    sessionKey: queued.run.sessionKey,
                    accountId: queued.originatingAccountId,
                    requesterSenderId: queued.run.senderId,
                    requesterSenderName: queued.run.senderName,
                    requesterSenderUsername: queued.run.senderUsername,
                    requesterSenderE164: queued.run.senderE164,
                    threadId: queued.originatingThreadId,
                    cfg: runtimeConfig,
                });
                if (!result.ok) {
                    const errorMsg = result.error ?? "unknown error";
                    (0, globals_js_1.logVerbose)(`followup queue: route-reply failed: ${errorMsg}`);
                    // Fall back to the caller-provided dispatcher only when the
                    // originating channel matches the session's message provider.
                    // In that case onBlockReply was created by the same channel's
                    // handler and delivers to the correct destination.  For true
                    // cross-channel routing (origin !== provider), falling back
                    // would send to the wrong channel, so we drop the payload.
                    const provider = (0, origin_routing_js_1.resolveOriginMessageProvider)({
                        provider: queued.run.messageProvider,
                    });
                    const origin = (0, origin_routing_js_1.resolveOriginMessageProvider)({
                        originatingChannel,
                    });
                    if (opts?.onBlockReply && origin && origin === provider) {
                        await opts.onBlockReply(payload);
                    }
                }
            }
            else if (opts?.onBlockReply) {
                await opts.onBlockReply(payload);
            }
        }
    };
    return async (queued) => {
        queued.run.config = await (0, agent_runner_utils_js_1.resolveQueuedReplyExecutionConfig)(queued.run.config, {
            originatingChannel: queued.originatingChannel,
            messageProvider: queued.run.messageProvider,
            originatingAccountId: queued.originatingAccountId,
            agentAccountId: queued.run.agentAccountId,
        });
        const replySessionKey = queued.run.sessionKey ?? sessionKey;
        const runtimeConfig = (0, agent_runner_utils_js_1.resolveQueuedReplyRuntimeConfig)(queued.run.config);
        const effectiveQueued = runtimeConfig === queued.run.config
            ? queued
            : { ...queued, run: { ...queued.run, config: runtimeConfig } };
        const run = effectiveQueued.run;
        const replyOperation = (0, reply_run_registry_js_1.createReplyOperation)({
            sessionId: run.sessionId,
            sessionKey: replySessionKey ?? "",
            resetTriggered: false,
            upstreamAbortSignal: opts?.abortSignal,
        });
        try {
            const runId = node_crypto_1.default.randomUUID();
            const shouldSurfaceToControlUi = (0, message_channel_js_1.isInternalMessageChannel)((0, origin_routing_js_1.resolveOriginMessageProvider)({
                originatingChannel: queued.originatingChannel,
                provider: run.messageProvider,
            }));
            if (run.sessionKey) {
                (0, agent_events_js_1.registerAgentRunContext)(runId, {
                    sessionKey: run.sessionKey,
                    verboseLevel: run.verboseLevel,
                    isControlUiVisible: shouldSurfaceToControlUi,
                });
            }
            let autoCompactionCount = 0;
            let runResult;
            let fallbackProvider = run.provider;
            let fallbackModel = run.model;
            let activeSessionEntry = (sessionKey ? sessionStore?.[sessionKey] : undefined) ?? sessionEntry;
            activeSessionEntry = await (0, agent_runner_memory_js_1.runPreflightCompactionIfNeeded)({
                cfg: runtimeConfig,
                followupRun: effectiveQueued,
                promptForEstimate: queued.prompt,
                defaultModel,
                agentCfgContextTokens,
                sessionEntry: activeSessionEntry,
                sessionStore,
                sessionKey,
                storePath,
                isHeartbeat: opts?.isHeartbeat === true,
                replyOperation,
            });
            let bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(activeSessionEntry?.systemPromptReport);
            replyOperation.setPhase("running");
            try {
                const fallbackResult = await (0, model_fallback_js_1.runWithModelFallback)({
                    cfg: runtimeConfig,
                    provider: run.provider,
                    model: run.model,
                    runId,
                    agentDir: run.agentDir,
                    fallbacksOverride: (0, agent_scope_js_1.resolveRunModelFallbacksOverride)({
                        cfg: runtimeConfig,
                        agentId: run.agentId,
                        sessionKey: run.sessionKey,
                    }),
                    run: async (provider, model, runOptions) => {
                        const authProfile = (0, agent_runner_utils_js_1.resolveRunAuthProfile)(run, provider);
                        let attemptCompactionCount = 0;
                        try {
                            const result = await (0, pi_embedded_js_1.runEmbeddedPiAgent)({
                                allowGatewaySubagentBinding: true,
                                replyOperation,
                                sessionId: run.sessionId,
                                sessionKey: run.sessionKey,
                                agentId: run.agentId,
                                trigger: "user",
                                messageChannel: queued.originatingChannel ?? undefined,
                                messageProvider: run.messageProvider,
                                agentAccountId: run.agentAccountId,
                                messageTo: queued.originatingTo,
                                messageThreadId: queued.originatingThreadId,
                                currentChannelId: queued.originatingTo,
                                currentThreadTs: queued.originatingThreadId != null
                                    ? String(queued.originatingThreadId)
                                    : undefined,
                                groupId: run.groupId,
                                groupChannel: run.groupChannel,
                                groupSpace: run.groupSpace,
                                senderId: run.senderId,
                                senderName: run.senderName,
                                senderUsername: run.senderUsername,
                                senderE164: run.senderE164,
                                senderIsOwner: run.senderIsOwner,
                                sessionFile: run.sessionFile,
                                agentDir: run.agentDir,
                                workspaceDir: run.workspaceDir,
                                config: runtimeConfig,
                                skillsSnapshot: run.skillsSnapshot,
                                prompt: queued.prompt,
                                extraSystemPrompt: run.extraSystemPrompt,
                                ownerNumbers: run.ownerNumbers,
                                enforceFinalTag: run.enforceFinalTag,
                                provider,
                                model,
                                ...authProfile,
                                thinkLevel: run.thinkLevel,
                                verboseLevel: run.verboseLevel,
                                reasoningLevel: run.reasoningLevel,
                                suppressToolErrorWarnings: opts?.suppressToolErrorWarnings,
                                execOverrides: run.execOverrides,
                                bashElevated: run.bashElevated,
                                timeoutMs: run.timeoutMs,
                                runId,
                                allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                                blockReplyBreak: run.blockReplyBreak,
                                bootstrapPromptWarningSignaturesSeen,
                                bootstrapPromptWarningSignature: bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1],
                                onAgentEvent: (evt) => {
                                    if (evt.stream !== "compaction") {
                                        return;
                                    }
                                    const phase = typeof evt.data.phase === "string" ? evt.data.phase : "";
                                    const completed = evt.data?.completed === true;
                                    if (phase === "end" && completed) {
                                        attemptCompactionCount += 1;
                                    }
                                },
                            });
                            bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                            const resultCompactionCount = Math.max(0, result.meta?.agentMeta?.compactionCount ?? 0);
                            attemptCompactionCount = Math.max(attemptCompactionCount, resultCompactionCount);
                            return result;
                        }
                        finally {
                            autoCompactionCount += attemptCompactionCount;
                        }
                    },
                });
                runResult = fallbackResult.result;
                fallbackProvider = fallbackResult.provider;
                fallbackModel = fallbackResult.model;
            }
            catch (err) {
                const message = (0, errors_js_1.formatErrorMessage)(err);
                replyOperation.fail("run_failed", err);
                runtime_js_1.defaultRuntime.error?.(`Followup agent failed before reply: ${message}`);
                return;
            }
            const usage = runResult.meta?.agentMeta?.usage;
            const promptTokens = runResult.meta?.agentMeta?.promptTokens;
            const modelUsed = runResult.meta?.agentMeta?.model ?? fallbackModel ?? defaultModel;
            const providerUsed = runResult.meta?.agentMeta?.provider ?? fallbackProvider ?? queued.run.provider;
            const contextTokensUsed = (0, context_js_1.resolveContextTokensForModel)({
                cfg: queued.run.config,
                provider: providerUsed,
                model: modelUsed,
                contextTokensOverride: agentCfgContextTokens,
                fallbackContextTokens: sessionEntry?.contextTokens ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS,
                allowAsyncLoad: false,
            }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS;
            if (storePath && sessionKey) {
                await (0, session_run_accounting_js_1.persistRunSessionUsage)({
                    storePath,
                    sessionKey,
                    cfg: runtimeConfig,
                    usage,
                    lastCallUsage: runResult.meta?.agentMeta?.lastCallUsage,
                    promptTokens,
                    modelUsed,
                    providerUsed,
                    contextTokensUsed,
                    systemPromptReport: runResult.meta?.systemPromptReport,
                    cliSessionBinding: runResult.meta?.agentMeta?.cliSessionBinding,
                    usageIsContextSnapshot: (0, model_selection_js_1.isCliProvider)(providerUsed, runtimeConfig),
                    logLabel: "followup",
                });
            }
            const payloadArray = runResult.payloads ?? [];
            if (payloadArray.length === 0) {
                return;
            }
            const sanitizedPayloads = payloadArray.flatMap((payload) => {
                const text = payload.text;
                if (!text || !text.includes("HEARTBEAT_OK")) {
                    return [payload];
                }
                const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(text, { mode: "message" });
                const hasMedia = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia;
                if (stripped.shouldSkip && !hasMedia) {
                    return [];
                }
                return [{ ...payload, text: stripped.text }];
            });
            const finalPayloads = (0, followup_delivery_js_1.resolveFollowupDeliveryPayloads)({
                cfg: runtimeConfig,
                payloads: sanitizedPayloads,
                messageProvider: run.messageProvider,
                originatingAccountId: queued.originatingAccountId ?? run.agentAccountId,
                originatingChannel: queued.originatingChannel,
                originatingChatType: queued.originatingChatType,
                originatingTo: queued.originatingTo,
                sentMediaUrls: runResult.messagingToolSentMediaUrls,
                sentTargets: runResult.messagingToolSentTargets,
                sentTexts: runResult.messagingToolSentTexts,
            });
            if (finalPayloads.length === 0) {
                return;
            }
            if (autoCompactionCount > 0) {
                const previousSessionId = run.sessionId;
                const count = await (0, session_run_accounting_js_1.incrementRunCompactionCount)({
                    cfg: runtimeConfig,
                    sessionEntry,
                    sessionStore,
                    sessionKey,
                    storePath,
                    amount: autoCompactionCount,
                    lastCallUsage: runResult.meta?.agentMeta?.lastCallUsage,
                    contextTokensUsed,
                    newSessionId: runResult.meta?.agentMeta?.sessionId,
                });
                const refreshedSessionEntry = sessionKey && sessionStore ? sessionStore[sessionKey] : undefined;
                if (refreshedSessionEntry) {
                    const queueKey = run.sessionKey ?? sessionKey;
                    if (queueKey) {
                        (0, queue_js_1.refreshQueuedFollowupSession)({
                            key: queueKey,
                            previousSessionId,
                            nextSessionId: refreshedSessionEntry.sessionId,
                            nextSessionFile: refreshedSessionEntry.sessionFile,
                        });
                    }
                }
                if (run.verboseLevel && run.verboseLevel !== "off") {
                    const suffix = typeof count === "number" ? ` (count ${count})` : "";
                    finalPayloads.unshift({
                        text: `🧹 Auto-compaction complete${suffix}.`,
                    });
                }
            }
            await sendFollowupPayloads(finalPayloads, effectiveQueued);
        }
        finally {
            replyOperation.complete();
            // Both signals are required for the typing controller to clean up.
            // The main inbound dispatch path calls markDispatchIdle() from the
            // buffered dispatcher's finally block, but followup turns bypass the
            // dispatcher entirely — so we must fire both signals here.  Without
            // this, NO_REPLY / empty-payload followups leave the typing indicator
            // stuck (the keepalive loop keeps sending "typing" to Telegram
            // indefinitely until the TTL expires).
            typing.markRunComplete();
            typing.markDispatchIdle();
        }
    };
}
