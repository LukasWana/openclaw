"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_LIVE_SWITCH_RETRIES = void 0;
exports.applyFallbackCandidateSelectionToEntry = applyFallbackCandidateSelectionToEntry;
exports.runAgentTurnWithFallback = runAgentTurnWithFallback;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const oauth_refresh_failure_js_1 = require("../../agents/auth-profiles/oauth-refresh-failure.js");
const bootstrap_budget_js_1 = require("../../agents/bootstrap-budget.js");
const cli_runner_js_1 = require("../../agents/cli-runner.js");
const cli_session_js_1 = require("../../agents/cli-session.js");
const live_model_switch_error_js_1 = require("../../agents/live-model-switch-error.js");
const model_fallback_js_1 = require("../../agents/model-fallback.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const pi_embedded_helpers_js_1 = require("../../agents/pi-embedded-helpers.js");
const sanitize_user_facing_text_js_1 = require("../../agents/pi-embedded-helpers/sanitize-user-facing-text.js");
const incomplete_turn_js_1 = require("../../agents/pi-embedded-runner/run/incomplete-turn.js");
const pi_embedded_js_1 = require("../../agents/pi-embedded.js");
const sessions_js_1 = require("../../config/sessions.js");
const globals_js_1 = require("../../globals.js");
const agent_events_js_1 = require("../../infra/agent-events.js");
const errors_js_1 = require("../../infra/errors.js");
const command_queue_js_1 = require("../../process/command-queue.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const ansi_js_1 = require("../../terminal/ansi.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const message_channel_js_2 = require("../../utils/message-channel.js");
const heartbeat_js_1 = require("../heartbeat.js");
const tokens_js_1 = require("../tokens.js");
const agent_runner_auth_profile_js_1 = require("./agent-runner-auth-profile.js");
const agent_runner_utils_js_1 = require("./agent-runner-utils.js");
const reply_delivery_js_1 = require("./reply-delivery.js");
const reply_media_paths_runtime_js_1 = require("./reply-media-paths.runtime.js");
// Maximum number of LiveSessionModelSwitchError retries before surfacing a
// user-visible error. Prevents infinite ping-pong when the persisted session
// selection keeps conflicting with fallback model choices.
// See: https://github.com/openclaw/openclaw/issues/58348
exports.MAX_LIVE_SWITCH_RETRIES = 2;
const GPT_CHAT_BREVITY_ACK_MAX_CHARS = 420;
const GPT_CHAT_BREVITY_ACK_MAX_SENTENCES = 3;
const GPT_CHAT_BREVITY_SOFT_MAX_CHARS = 900;
const GPT_CHAT_BREVITY_SOFT_MAX_SENTENCES = 6;
const FALLBACK_SELECTION_STATE_KEYS = [
    "providerOverride",
    "modelOverride",
    "modelOverrideSource",
    "authProfileOverride",
    "authProfileOverrideSource",
    "authProfileOverrideCompactionCount",
];
function setFallbackSelectionStateField(entry, key, value) {
    switch (key) {
        case "providerOverride":
            if (entry.providerOverride !== value) {
                entry.providerOverride = value;
                return true;
            }
            return false;
        case "modelOverride":
            if (entry.modelOverride !== value) {
                entry.modelOverride = value;
                return true;
            }
            return false;
        case "modelOverrideSource":
            if (entry.modelOverrideSource !== value) {
                entry.modelOverrideSource = value;
                return true;
            }
            return false;
        case "authProfileOverride":
            if (entry.authProfileOverride !== value) {
                entry.authProfileOverride = value;
                return true;
            }
            return false;
        case "authProfileOverrideSource":
            if (entry.authProfileOverrideSource !== value) {
                entry.authProfileOverrideSource = value;
                return true;
            }
            return false;
        case "authProfileOverrideCompactionCount":
            if (entry.authProfileOverrideCompactionCount !== value) {
                entry.authProfileOverrideCompactionCount =
                    value;
                return true;
            }
            return false;
    }
    throw new Error("Unsupported fallback selection state key");
}
function snapshotFallbackSelectionState(entry) {
    return {
        providerOverride: entry.providerOverride,
        modelOverride: entry.modelOverride,
        modelOverrideSource: entry.modelOverrideSource,
        authProfileOverride: entry.authProfileOverride,
        authProfileOverrideSource: entry.authProfileOverrideSource,
        authProfileOverrideCompactionCount: entry.authProfileOverrideCompactionCount,
    };
}
function buildFallbackSelectionState(params) {
    return {
        providerOverride: params.provider,
        modelOverride: params.model,
        modelOverrideSource: "auto",
        authProfileOverride: params.authProfileId,
        authProfileOverrideSource: params.authProfileId ? params.authProfileIdSource : undefined,
        authProfileOverrideCompactionCount: undefined,
    };
}
function applyFallbackCandidateSelectionToEntry(params) {
    if (params.provider === params.run.provider && params.model === params.run.model) {
        return { updated: false };
    }
    const scopedAuthProfile = (0, agent_runner_auth_profile_js_1.resolveRunAuthProfile)(params.run, params.provider);
    const nextState = buildFallbackSelectionState({
        provider: params.provider,
        model: params.model,
        authProfileId: scopedAuthProfile.authProfileId,
        authProfileIdSource: scopedAuthProfile.authProfileIdSource,
    });
    return {
        updated: applyFallbackSelectionState(params.entry, nextState, params.now),
        nextState,
    };
}
function applyFallbackSelectionState(entry, nextState, now = Date.now()) {
    let updated = false;
    for (const key of FALLBACK_SELECTION_STATE_KEYS) {
        const nextValue = nextState[key];
        if (nextValue === undefined) {
            if (Object.hasOwn(entry, key)) {
                delete entry[key];
                updated = true;
            }
            continue;
        }
        if (entry[key] !== nextValue) {
            updated = setFallbackSelectionStateField(entry, key, nextValue) || updated;
        }
    }
    if (updated) {
        entry.updatedAt = now;
    }
    return updated;
}
function rollbackFallbackSelectionStateIfUnchanged(entry, expectedState, previousState, now = Date.now()) {
    let updated = false;
    for (const key of FALLBACK_SELECTION_STATE_KEYS) {
        if (entry[key] !== expectedState[key]) {
            continue;
        }
        const previousValue = previousState[key];
        if (previousValue === undefined) {
            if (Object.hasOwn(entry, key)) {
                delete entry[key];
                updated = true;
            }
            continue;
        }
        if (entry[key] !== previousValue) {
            updated = setFallbackSelectionStateField(entry, key, previousValue) || updated;
        }
    }
    if (updated) {
        entry.updatedAt = now;
    }
    return updated;
}
/**
 * Build a human-friendly rate-limit message from a FallbackSummaryError.
 * Includes a countdown when the soonest cooldown expiry is known.
 */
function buildRateLimitCooldownMessage(err) {
    if (!(0, model_fallback_js_1.isFallbackSummaryError)(err)) {
        return "⚠️ All models are temporarily rate-limited. Please try again in a few minutes.";
    }
    const expiry = err.soonestCooldownExpiry;
    const now = Date.now();
    if (typeof expiry === "number" && expiry > now) {
        const secsLeft = Math.max(1, Math.ceil((expiry - now) / 1000));
        if (secsLeft <= 60) {
            return `⚠️ Rate-limited — ready in ~${secsLeft}s. Please wait a moment.`;
        }
        const minsLeft = Math.ceil(secsLeft / 60);
        return `⚠️ Rate-limited — ready in ~${minsLeft} min. Please try again shortly.`;
    }
    return "⚠️ All models are temporarily rate-limited. Please try again in a few minutes.";
}
function isPureTransientRateLimitSummary(err) {
    return ((0, model_fallback_js_1.isFallbackSummaryError)(err) &&
        err.attempts.length > 0 &&
        err.attempts.every((attempt) => {
            const reason = attempt.reason;
            return reason === "rate_limit" || reason === "overloaded";
        }));
}
function isPureBillingSummary(err) {
    return ((0, model_fallback_js_1.isFallbackSummaryError)(err) &&
        err.attempts.length > 0 &&
        err.attempts.every((attempt) => attempt.reason === "billing"));
}
function isToolResultTurnMismatchError(message) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(message);
    return (lower.includes("toolresult") &&
        lower.includes("tooluse") &&
        lower.includes("exceeds the number") &&
        lower.includes("previous turn"));
}
function collapseRepeatedFailureDetail(message) {
    const parts = message
        .split(/\s+\|\s+/u)
        .map((part) => part.trim())
        .filter(Boolean);
    if (parts.length >= 2 && parts.every((part) => part === parts[0])) {
        return parts[0];
    }
    return message.trim();
}
const SAFE_MISSING_API_KEY_PROVIDERS = new Set(["anthropic", "google", "openai", "openai-codex"]);
function buildMissingApiKeyFailureText(message) {
    const normalizedMessage = collapseRepeatedFailureDetail(message);
    const providerMatch = normalizedMessage.match(/No API key found for provider "([^"]+)"/u);
    const provider = providerMatch?.[1]?.trim().toLowerCase();
    if (!provider) {
        return null;
    }
    if (provider === "openai" && normalizedMessage.includes("OpenAI Codex OAuth")) {
        return "⚠️ Missing API key for OpenAI on the gateway. Use `openai-codex/gpt-5.4` for OAuth, or set `OPENAI_API_KEY`, then try again.";
    }
    if (SAFE_MISSING_API_KEY_PROVIDERS.has(provider)) {
        return `⚠️ Missing API key for provider "${provider}". Configure the gateway auth for that provider, then try again.`;
    }
    return "⚠️ Missing API key for the selected provider on the gateway. Configure provider auth, then try again.";
}
function buildExternalRunFailureText(message) {
    const normalizedMessage = collapseRepeatedFailureDetail(message);
    if (isToolResultTurnMismatchError(normalizedMessage)) {
        return "⚠️ Session history got out of sync. Please try again, or use /new to start a fresh session.";
    }
    const missingApiKeyFailure = buildMissingApiKeyFailureText(normalizedMessage);
    if (missingApiKeyFailure) {
        return missingApiKeyFailure;
    }
    const oauthRefreshFailure = (0, oauth_refresh_failure_js_1.classifyOAuthRefreshFailure)(normalizedMessage);
    if (oauthRefreshFailure) {
        const loginCommand = (0, oauth_refresh_failure_js_1.buildOAuthRefreshFailureLoginCommand)(oauthRefreshFailure.provider);
        if (oauthRefreshFailure.reason) {
            return `⚠️ Model login expired on the gateway${oauthRefreshFailure.provider ? ` for ${oauthRefreshFailure.provider}` : ""}. Re-auth with \`${loginCommand}\`, then try again.`;
        }
        return `⚠️ Model login failed on the gateway${oauthRefreshFailure.provider ? ` for ${oauthRefreshFailure.provider}` : ""}. Please try again. If this keeps happening, re-auth with \`${loginCommand}\`.`;
    }
    return "⚠️ Something went wrong while processing your request. Please try again, or use /new to start a fresh session.";
}
function shouldApplyOpenAIGptChatGuard(params) {
    if (params.provider !== "openai" && params.provider !== "openai-codex") {
        return false;
    }
    return /^gpt-5(?:[.-]|$)/i.test(params.model ?? "");
}
function countChatReplySentences(text) {
    return text
        .trim()
        .split(/(?<=[.!?])\s+/u)
        .map((part) => part.trim())
        .filter(Boolean).length;
}
function scoreChattyFinalReplyText(text) {
    const trimmed = text.trim();
    if (!trimmed) {
        return 0;
    }
    let score = 0;
    const sentenceCount = countChatReplySentences(trimmed);
    if (trimmed.length > 900) {
        score += 1;
    }
    if (trimmed.length > 1500) {
        score += 1;
    }
    if (sentenceCount > 6) {
        score += 1;
    }
    if (sentenceCount > 10) {
        score += 1;
    }
    if (trimmed.split(/\n{2,}/u).filter(Boolean).length >= 3) {
        score += 1;
    }
    if (/\b(?:in summary|to summarize|here(?:'s| is) what|what changed|what I verified)\b/i.test(trimmed)) {
        score += 1;
    }
    return score;
}
function shortenChattyFinalReplyText(text, params) {
    const trimmed = text.trim();
    if (!trimmed) {
        return trimmed;
    }
    const sentences = trimmed
        .split(/(?<=[.!?])\s+/u)
        .map((part) => part.trim())
        .filter(Boolean);
    let shortened = sentences.slice(0, params.maxSentences).join(" ");
    if (!shortened) {
        shortened = trimmed.slice(0, params.maxChars).trimEnd();
    }
    if (shortened.length > params.maxChars) {
        shortened = shortened.slice(0, params.maxChars).trimEnd();
    }
    if (shortened.length >= trimmed.length) {
        return trimmed;
    }
    return shortened.replace(/[.,;:!?-]*$/u, "").trimEnd() + "...";
}
function applyOpenAIGptChatReplyGuard(params) {
    if (params.isHeartbeat ||
        !shouldApplyOpenAIGptChatGuard({
            provider: params.provider,
            model: params.model,
        }) ||
        !params.payloads?.length) {
        return;
    }
    const trimmedCommand = params.commandBody.trim();
    const isAckTurn = (0, incomplete_turn_js_1.isLikelyExecutionAckPrompt)(trimmedCommand);
    const allowSoftCap = !isAckTurn &&
        trimmedCommand.length > 0 &&
        trimmedCommand.length <= 120 &&
        !/\b(?:detail|detailed|depth|deep dive|explain|compare|walk me through|why|how)\b/i.test(trimmedCommand);
    for (const payload of params.payloads) {
        const text = (0, string_coerce_js_1.normalizeOptionalString)(payload.text);
        if (!text ||
            payload.isError ||
            payload.isReasoning ||
            payload.mediaUrl ||
            (payload.mediaUrls?.length ?? 0) > 0 ||
            payload.interactive ||
            text.includes("```")) {
            continue;
        }
        if (isAckTurn) {
            payload.text = shortenChattyFinalReplyText(text, {
                maxChars: GPT_CHAT_BREVITY_ACK_MAX_CHARS,
                maxSentences: GPT_CHAT_BREVITY_ACK_MAX_SENTENCES,
            });
            continue;
        }
        if (allowSoftCap && scoreChattyFinalReplyText(text) >= 4) {
            payload.text = shortenChattyFinalReplyText(text, {
                maxChars: GPT_CHAT_BREVITY_SOFT_MAX_CHARS,
                maxSentences: GPT_CHAT_BREVITY_SOFT_MAX_SENTENCES,
            });
        }
    }
}
function buildRestartLifecycleReplyText() {
    return "⚠️ Gateway is restarting. Please wait a few seconds and try again.";
}
function resolveRestartLifecycleError(err) {
    const pending = [err];
    const seen = new Set();
    while (pending.length > 0) {
        const candidate = pending.shift();
        if (!candidate || seen.has(candidate)) {
            continue;
        }
        seen.add(candidate);
        if (candidate instanceof command_queue_js_1.GatewayDrainingError || candidate instanceof command_queue_js_1.CommandLaneClearedError) {
            return candidate;
        }
        if ((0, model_fallback_js_1.isFallbackSummaryError)(candidate)) {
            for (const attempt of candidate.attempts) {
                pending.push(attempt.error);
            }
        }
        if (candidate instanceof Error && "cause" in candidate) {
            pending.push(candidate.cause);
        }
    }
    return undefined;
}
function isReplyOperationUserAbort(replyOperation) {
    return (replyOperation?.result?.kind === "aborted" && replyOperation.result.code === "aborted_by_user");
}
function isReplyOperationRestartAbort(replyOperation) {
    return (replyOperation?.result?.kind === "aborted" &&
        replyOperation.result.code === "aborted_for_restart");
}
async function runAgentTurnWithFallback(params) {
    const TRANSIENT_HTTP_RETRY_DELAY_MS = 2500;
    let didLogHeartbeatStrip = false;
    let autoCompactionCount = 0;
    // Track payloads sent directly (not via pipeline) during tool flush to avoid duplicates.
    const directlySentBlockKeys = new Set();
    const runtimeConfig = (0, agent_runner_utils_js_1.resolveQueuedReplyRuntimeConfig)(params.followupRun.run.config);
    const effectiveRun = runtimeConfig === params.followupRun.run.config
        ? params.followupRun.run
        : {
            ...params.followupRun.run,
            config: runtimeConfig,
        };
    const runId = params.opts?.runId ?? node_crypto_1.default.randomUUID();
    const normalizeReplyMediaPaths = (0, reply_media_paths_runtime_js_1.createReplyMediaPathNormalizer)({
        cfg: runtimeConfig,
        sessionKey: params.sessionKey,
        workspaceDir: params.followupRun.run.workspaceDir,
        messageProvider: params.followupRun.run.messageProvider,
        accountId: params.followupRun.originatingAccountId ?? params.followupRun.run.agentAccountId,
        groupId: params.followupRun.run.groupId,
        groupChannel: params.followupRun.run.groupChannel,
        groupSpace: params.followupRun.run.groupSpace,
        requesterSenderId: params.followupRun.run.senderId,
        requesterSenderName: params.followupRun.run.senderName,
        requesterSenderUsername: params.followupRun.run.senderUsername,
        requesterSenderE164: params.followupRun.run.senderE164,
    });
    let didNotifyAgentRunStart = false;
    const notifyAgentRunStart = () => {
        if (didNotifyAgentRunStart) {
            return;
        }
        didNotifyAgentRunStart = true;
        params.opts?.onAgentRunStart?.(runId);
    };
    const shouldSurfaceToControlUi = (0, message_channel_js_2.isInternalMessageChannel)(params.followupRun.run.messageProvider ??
        params.sessionCtx.Surface ??
        params.sessionCtx.Provider);
    if (params.sessionKey) {
        (0, agent_events_js_1.registerAgentRunContext)(runId, {
            sessionKey: params.sessionKey,
            verboseLevel: params.resolvedVerboseLevel,
            isHeartbeat: params.isHeartbeat,
            isControlUiVisible: shouldSurfaceToControlUi,
        });
    }
    let runResult;
    let fallbackProvider = params.followupRun.run.provider;
    let fallbackModel = params.followupRun.run.model;
    let fallbackAttempts = [];
    let didResetAfterCompactionFailure = false;
    let didRetryTransientHttpError = false;
    let liveModelSwitchRetries = 0;
    let bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(params.getActiveSessionEntry()?.systemPromptReport);
    const persistFallbackCandidateSelection = async (provider, model) => {
        if (!params.sessionKey ||
            !params.activeSessionStore ||
            (provider === params.followupRun.run.provider && model === params.followupRun.run.model)) {
            return undefined;
        }
        const activeSessionEntry = params.getActiveSessionEntry() ?? params.activeSessionStore[params.sessionKey];
        if (!activeSessionEntry) {
            return undefined;
        }
        // Don't overwrite a user-initiated model override (e.g. from /models or
        // /model) with the fallback model.  The user's explicit selection should
        // survive transient primary-model failures so subsequent messages still
        // target the model the user chose.  Fallback persistence is only
        // appropriate when the override was itself set by a previous fallback
        // ("auto") or when there is no override yet.
        //
        // `modelOverrideSource` was added later, so older persisted sessions can
        // carry a user-selected override without the source field.  Treat any
        // entry with a `modelOverride` but missing `modelOverrideSource` as legacy
        // user state, matching the backward-compat treatment in
        // session-reset-service.
        const isUserModelOverride = activeSessionEntry.modelOverrideSource === "user" ||
            (activeSessionEntry.modelOverrideSource === undefined &&
                Boolean((0, string_coerce_js_1.normalizeOptionalString)(activeSessionEntry.modelOverride)));
        if (isUserModelOverride) {
            return undefined;
        }
        const previousState = snapshotFallbackSelectionState(activeSessionEntry);
        const applied = applyFallbackCandidateSelectionToEntry({
            entry: activeSessionEntry,
            run: params.followupRun.run,
            provider,
            model,
        });
        const nextState = applied.nextState;
        if (!applied.updated || !nextState) {
            return undefined;
        }
        params.activeSessionStore[params.sessionKey] = activeSessionEntry;
        try {
            if (params.storePath) {
                await (0, sessions_js_1.updateSessionStore)(params.storePath, (store) => {
                    const persistedEntry = store[params.sessionKey];
                    if (!persistedEntry) {
                        return;
                    }
                    applyFallbackSelectionState(persistedEntry, nextState);
                    store[params.sessionKey] = persistedEntry;
                });
            }
        }
        catch (error) {
            rollbackFallbackSelectionStateIfUnchanged(activeSessionEntry, nextState, previousState);
            params.activeSessionStore[params.sessionKey] = activeSessionEntry;
            throw error;
        }
        return async () => {
            const rolledBackInMemory = rollbackFallbackSelectionStateIfUnchanged(activeSessionEntry, nextState, previousState);
            if (rolledBackInMemory) {
                params.activeSessionStore[params.sessionKey] = activeSessionEntry;
            }
            if (!params.storePath) {
                return;
            }
            await (0, sessions_js_1.updateSessionStore)(params.storePath, (store) => {
                const persistedEntry = store[params.sessionKey];
                if (!persistedEntry) {
                    return;
                }
                if (rollbackFallbackSelectionStateIfUnchanged(persistedEntry, nextState, previousState)) {
                    store[params.sessionKey] = persistedEntry;
                }
            });
        };
    };
    while (true) {
        try {
            const normalizeStreamingText = (payload) => {
                let text = payload.text;
                const reply = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload);
                if (params.followupRun.run.silentExpected) {
                    return { skip: true };
                }
                if (!params.isHeartbeat && text?.includes("HEARTBEAT_OK")) {
                    const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(text, {
                        mode: "message",
                    });
                    if (stripped.didStrip && !didLogHeartbeatStrip) {
                        didLogHeartbeatStrip = true;
                        (0, globals_js_1.logVerbose)("Stripped stray HEARTBEAT_OK token from reply");
                    }
                    if (stripped.shouldSkip && !reply.hasMedia) {
                        return { skip: true };
                    }
                    text = stripped.text;
                }
                if ((0, tokens_js_1.isSilentReplyText)(text, tokens_js_1.SILENT_REPLY_TOKEN)) {
                    return { skip: true };
                }
                if ((0, tokens_js_1.isSilentReplyPrefixText)(text, tokens_js_1.SILENT_REPLY_TOKEN) ||
                    (0, tokens_js_1.isSilentReplyPrefixText)(text, tokens_js_1.HEARTBEAT_TOKEN)) {
                    return { skip: true };
                }
                if (text && (0, tokens_js_1.startsWithSilentToken)(text, tokens_js_1.SILENT_REPLY_TOKEN)) {
                    text = (0, tokens_js_1.stripLeadingSilentToken)(text, tokens_js_1.SILENT_REPLY_TOKEN);
                }
                if (!text) {
                    // Allow media-only payloads (e.g. tool result screenshots) through.
                    if (reply.hasMedia) {
                        return { text: undefined, skip: false };
                    }
                    return { skip: true };
                }
                const sanitized = (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(text, {
                    errorContext: Boolean(payload.isError),
                });
                if (!sanitized.trim()) {
                    return { skip: true };
                }
                return { text: sanitized, skip: false };
            };
            const handlePartialForTyping = async (payload) => {
                if ((0, tokens_js_1.isSilentReplyPrefixText)(payload.text, tokens_js_1.SILENT_REPLY_TOKEN)) {
                    return undefined;
                }
                const { text, skip } = normalizeStreamingText(payload);
                if (skip || !text) {
                    return undefined;
                }
                await params.typingSignals.signalTextDelta(text);
                return text;
            };
            const blockReplyPipeline = params.blockReplyPipeline;
            // Build the delivery handler once so both onAgentEvent (compaction start
            // notice) and the onBlockReply field share the same instance.  This
            // ensures replyToId threading (replyToMode=all|first) is applied to
            // compaction notices just like every other block reply.
            const blockReplyHandler = params.opts?.onBlockReply
                ? (0, reply_delivery_js_1.createBlockReplyDeliveryHandler)({
                    onBlockReply: params.opts.onBlockReply,
                    currentMessageId: params.sessionCtx.MessageSidFull ?? params.sessionCtx.MessageSid,
                    normalizeStreamingText,
                    applyReplyToMode: params.applyReplyToMode,
                    normalizeMediaPaths: normalizeReplyMediaPaths,
                    typingSignals: params.typingSignals,
                    blockStreamingEnabled: params.blockStreamingEnabled,
                    blockReplyPipeline,
                    directlySentBlockKeys,
                })
                : undefined;
            const onToolResult = params.opts?.onToolResult;
            const fallbackResult = await (0, model_fallback_js_1.runWithModelFallback)({
                ...(0, agent_runner_utils_js_1.resolveModelFallbackOptions)(params.followupRun.run),
                runId,
                run: async (provider, model, runOptions) => {
                    // Notify that model selection is complete (including after fallback).
                    // This allows responsePrefix template interpolation with the actual model.
                    params.opts?.onModelSelected?.({
                        provider,
                        model,
                        thinkLevel: params.followupRun.run.thinkLevel,
                    });
                    let rollbackFallbackCandidateSelection;
                    try {
                        rollbackFallbackCandidateSelection = await persistFallbackCandidateSelection(provider, model);
                    }
                    catch (error) {
                        (0, globals_js_1.logVerbose)(`failed to persist fallback candidate selection (non-fatal): ${String(error)}`);
                    }
                    if ((0, model_selection_js_1.isCliProvider)(provider, runtimeConfig)) {
                        const startedAt = Date.now();
                        notifyAgentRunStart();
                        (0, agent_events_js_1.emitAgentEvent)({
                            runId,
                            stream: "lifecycle",
                            data: {
                                phase: "start",
                                startedAt,
                            },
                        });
                        const cliSessionBinding = (0, cli_session_js_1.getCliSessionBinding)(params.getActiveSessionEntry(), provider);
                        const authProfileId = provider === params.followupRun.run.provider
                            ? params.followupRun.run.authProfileId
                            : undefined;
                        return (async () => {
                            let lifecycleTerminalEmitted = false;
                            try {
                                const result = await (0, cli_runner_js_1.runCliAgent)({
                                    sessionId: params.followupRun.run.sessionId,
                                    sessionKey: params.sessionKey,
                                    agentId: params.followupRun.run.agentId,
                                    sessionFile: params.followupRun.run.sessionFile,
                                    workspaceDir: params.followupRun.run.workspaceDir,
                                    config: runtimeConfig,
                                    prompt: params.commandBody,
                                    provider,
                                    model,
                                    thinkLevel: params.followupRun.run.thinkLevel,
                                    timeoutMs: params.followupRun.run.timeoutMs,
                                    runId,
                                    extraSystemPrompt: params.followupRun.run.extraSystemPrompt,
                                    ownerNumbers: params.followupRun.run.ownerNumbers,
                                    cliSessionId: cliSessionBinding?.sessionId,
                                    cliSessionBinding,
                                    authProfileId,
                                    bootstrapPromptWarningSignaturesSeen,
                                    bootstrapPromptWarningSignature: bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1],
                                    images: params.opts?.images,
                                    imageOrder: params.opts?.imageOrder,
                                    skillsSnapshot: params.followupRun.run.skillsSnapshot,
                                    messageProvider: params.followupRun.run.messageProvider,
                                    agentAccountId: params.followupRun.run.agentAccountId,
                                    senderIsOwner: params.followupRun.run.senderIsOwner,
                                    abortSignal: params.replyOperation?.abortSignal ?? params.opts?.abortSignal,
                                    replyOperation: params.replyOperation,
                                });
                                bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                                // CLI backends don't emit streaming assistant events, so we need to
                                // emit one with the final text so server-chat can populate its buffer
                                // and send the response to TUI/WebSocket clients.
                                const cliText = (0, string_coerce_js_1.normalizeOptionalString)(result.payloads?.[0]?.text);
                                if (cliText) {
                                    (0, agent_events_js_1.emitAgentEvent)({
                                        runId,
                                        stream: "assistant",
                                        data: { text: cliText },
                                    });
                                }
                                (0, agent_events_js_1.emitAgentEvent)({
                                    runId,
                                    stream: "lifecycle",
                                    data: {
                                        phase: "end",
                                        startedAt,
                                        endedAt: Date.now(),
                                    },
                                });
                                lifecycleTerminalEmitted = true;
                                return result;
                            }
                            catch (err) {
                                if (rollbackFallbackCandidateSelection) {
                                    try {
                                        await rollbackFallbackCandidateSelection();
                                    }
                                    catch (rollbackError) {
                                        (0, globals_js_1.logVerbose)(`failed to roll back fallback candidate selection (non-fatal): ${String(rollbackError)}`);
                                    }
                                }
                                (0, agent_events_js_1.emitAgentEvent)({
                                    runId,
                                    stream: "lifecycle",
                                    data: {
                                        phase: "error",
                                        startedAt,
                                        endedAt: Date.now(),
                                        error: String(err),
                                    },
                                });
                                lifecycleTerminalEmitted = true;
                                throw err;
                            }
                            finally {
                                // Defensive backstop: never let a CLI run complete without a terminal
                                // lifecycle event, otherwise downstream consumers can hang.
                                if (!lifecycleTerminalEmitted) {
                                    (0, agent_events_js_1.emitAgentEvent)({
                                        runId,
                                        stream: "lifecycle",
                                        data: {
                                            phase: "error",
                                            startedAt,
                                            endedAt: Date.now(),
                                            error: "CLI run completed without lifecycle terminal event",
                                        },
                                    });
                                }
                            }
                        })();
                    }
                    const { embeddedContext, senderContext, runBaseParams } = (0, agent_runner_utils_js_1.buildEmbeddedRunExecutionParams)({
                        run: effectiveRun,
                        sessionCtx: params.sessionCtx,
                        hasRepliedRef: params.opts?.hasRepliedRef,
                        provider,
                        runId,
                        allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                        model,
                    });
                    return (async () => {
                        let attemptCompactionCount = 0;
                        try {
                            const result = await (0, pi_embedded_js_1.runEmbeddedPiAgent)({
                                ...embeddedContext,
                                allowGatewaySubagentBinding: true,
                                trigger: params.isHeartbeat ? "heartbeat" : "user",
                                groupId: (0, sessions_js_1.resolveGroupSessionKey)(params.sessionCtx)?.id,
                                groupChannel: (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCtx.GroupChannel) ??
                                    (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCtx.GroupSubject),
                                groupSpace: (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCtx.GroupSpace),
                                ...senderContext,
                                ...runBaseParams,
                                prompt: params.commandBody,
                                extraSystemPrompt: params.followupRun.run.extraSystemPrompt,
                                toolResultFormat: (() => {
                                    const channel = (0, message_channel_js_1.resolveMessageChannel)(params.sessionCtx.Surface, params.sessionCtx.Provider);
                                    if (!channel) {
                                        return "markdown";
                                    }
                                    return (0, message_channel_js_1.isMarkdownCapableMessageChannel)(channel) ? "markdown" : "plain";
                                })(),
                                suppressToolErrorWarnings: params.opts?.suppressToolErrorWarnings,
                                bootstrapContextMode: params.opts?.bootstrapContextMode,
                                bootstrapContextRunKind: params.opts?.isHeartbeat ? "heartbeat" : "default",
                                images: params.opts?.images,
                                imageOrder: params.opts?.imageOrder,
                                abortSignal: params.replyOperation?.abortSignal ?? params.opts?.abortSignal,
                                replyOperation: params.replyOperation,
                                blockReplyBreak: params.resolvedBlockStreamingBreak,
                                blockReplyChunking: params.blockReplyChunking,
                                onPartialReply: async (payload) => {
                                    const textForTyping = await handlePartialForTyping(payload);
                                    if (!params.opts?.onPartialReply || textForTyping === undefined) {
                                        return;
                                    }
                                    await params.opts.onPartialReply({
                                        text: textForTyping,
                                        mediaUrls: payload.mediaUrls,
                                    });
                                },
                                onAssistantMessageStart: async () => {
                                    await params.typingSignals.signalMessageStart();
                                    await params.opts?.onAssistantMessageStart?.();
                                },
                                onReasoningStream: params.typingSignals.shouldStartOnReasoning || params.opts?.onReasoningStream
                                    ? async (payload) => {
                                        if (params.followupRun.run.silentExpected) {
                                            return;
                                        }
                                        await params.typingSignals.signalReasoningDelta();
                                        await params.opts?.onReasoningStream?.({
                                            text: payload.text,
                                            mediaUrls: payload.mediaUrls,
                                        });
                                    }
                                    : undefined,
                                onReasoningEnd: params.opts?.onReasoningEnd,
                                onAgentEvent: async (evt) => {
                                    // Signal run start only after the embedded agent emits real activity.
                                    const hasLifecyclePhase = evt.stream === "lifecycle" && typeof evt.data.phase === "string";
                                    if (evt.stream !== "lifecycle" || hasLifecyclePhase) {
                                        notifyAgentRunStart();
                                    }
                                    // Trigger typing when tools start executing.
                                    // Must await to ensure typing indicator starts before tool summaries are emitted.
                                    if (evt.stream === "tool") {
                                        const phase = (0, string_coerce_js_1.readStringValue)(evt.data.phase) ?? "";
                                        const name = (0, string_coerce_js_1.readStringValue)(evt.data.name);
                                        if (phase === "start" || phase === "update") {
                                            await params.typingSignals.signalToolStart();
                                            await params.opts?.onToolStart?.({ name, phase });
                                        }
                                    }
                                    if (evt.stream === "item") {
                                        await params.opts?.onItemEvent?.({
                                            itemId: (0, string_coerce_js_1.readStringValue)(evt.data.itemId),
                                            kind: (0, string_coerce_js_1.readStringValue)(evt.data.kind),
                                            title: (0, string_coerce_js_1.readStringValue)(evt.data.title),
                                            name: (0, string_coerce_js_1.readStringValue)(evt.data.name),
                                            phase: (0, string_coerce_js_1.readStringValue)(evt.data.phase),
                                            status: (0, string_coerce_js_1.readStringValue)(evt.data.status),
                                            summary: (0, string_coerce_js_1.readStringValue)(evt.data.summary),
                                            progressText: (0, string_coerce_js_1.readStringValue)(evt.data.progressText),
                                            approvalId: (0, string_coerce_js_1.readStringValue)(evt.data.approvalId),
                                            approvalSlug: (0, string_coerce_js_1.readStringValue)(evt.data.approvalSlug),
                                        });
                                    }
                                    if (evt.stream === "plan") {
                                        await params.opts?.onPlanUpdate?.({
                                            phase: (0, string_coerce_js_1.readStringValue)(evt.data.phase),
                                            title: (0, string_coerce_js_1.readStringValue)(evt.data.title),
                                            explanation: (0, string_coerce_js_1.readStringValue)(evt.data.explanation),
                                            steps: Array.isArray(evt.data.steps)
                                                ? evt.data.steps.filter((step) => typeof step === "string")
                                                : undefined,
                                            source: (0, string_coerce_js_1.readStringValue)(evt.data.source),
                                        });
                                    }
                                    if (evt.stream === "approval") {
                                        await params.opts?.onApprovalEvent?.({
                                            phase: (0, string_coerce_js_1.readStringValue)(evt.data.phase),
                                            kind: (0, string_coerce_js_1.readStringValue)(evt.data.kind),
                                            status: (0, string_coerce_js_1.readStringValue)(evt.data.status),
                                            title: (0, string_coerce_js_1.readStringValue)(evt.data.title),
                                            itemId: (0, string_coerce_js_1.readStringValue)(evt.data.itemId),
                                            toolCallId: (0, string_coerce_js_1.readStringValue)(evt.data.toolCallId),
                                            approvalId: (0, string_coerce_js_1.readStringValue)(evt.data.approvalId),
                                            approvalSlug: (0, string_coerce_js_1.readStringValue)(evt.data.approvalSlug),
                                            command: (0, string_coerce_js_1.readStringValue)(evt.data.command),
                                            host: (0, string_coerce_js_1.readStringValue)(evt.data.host),
                                            reason: (0, string_coerce_js_1.readStringValue)(evt.data.reason),
                                            message: (0, string_coerce_js_1.readStringValue)(evt.data.message),
                                        });
                                    }
                                    if (evt.stream === "command_output") {
                                        await params.opts?.onCommandOutput?.({
                                            itemId: (0, string_coerce_js_1.readStringValue)(evt.data.itemId),
                                            phase: (0, string_coerce_js_1.readStringValue)(evt.data.phase),
                                            title: (0, string_coerce_js_1.readStringValue)(evt.data.title),
                                            toolCallId: (0, string_coerce_js_1.readStringValue)(evt.data.toolCallId),
                                            name: (0, string_coerce_js_1.readStringValue)(evt.data.name),
                                            output: (0, string_coerce_js_1.readStringValue)(evt.data.output),
                                            status: (0, string_coerce_js_1.readStringValue)(evt.data.status),
                                            exitCode: typeof evt.data.exitCode === "number" || evt.data.exitCode === null
                                                ? evt.data.exitCode
                                                : undefined,
                                            durationMs: typeof evt.data.durationMs === "number" ? evt.data.durationMs : undefined,
                                            cwd: (0, string_coerce_js_1.readStringValue)(evt.data.cwd),
                                        });
                                    }
                                    if (evt.stream === "patch") {
                                        await params.opts?.onPatchSummary?.({
                                            itemId: (0, string_coerce_js_1.readStringValue)(evt.data.itemId),
                                            phase: (0, string_coerce_js_1.readStringValue)(evt.data.phase),
                                            title: (0, string_coerce_js_1.readStringValue)(evt.data.title),
                                            toolCallId: (0, string_coerce_js_1.readStringValue)(evt.data.toolCallId),
                                            name: (0, string_coerce_js_1.readStringValue)(evt.data.name),
                                            added: Array.isArray(evt.data.added)
                                                ? evt.data.added.filter((entry) => typeof entry === "string")
                                                : undefined,
                                            modified: Array.isArray(evt.data.modified)
                                                ? evt.data.modified.filter((entry) => typeof entry === "string")
                                                : undefined,
                                            deleted: Array.isArray(evt.data.deleted)
                                                ? evt.data.deleted.filter((entry) => typeof entry === "string")
                                                : undefined,
                                            summary: (0, string_coerce_js_1.readStringValue)(evt.data.summary),
                                        });
                                    }
                                    // Track auto-compaction and notify higher layers.
                                    if (evt.stream === "compaction") {
                                        const phase = (0, string_coerce_js_1.readStringValue)(evt.data.phase) ?? "";
                                        if (phase === "start") {
                                            // Keep custom compaction callbacks active, but gate the
                                            // fallback user-facing notice behind explicit opt-in.
                                            const notifyUser = runtimeConfig?.agents?.defaults?.compaction?.notifyUser === true;
                                            if (params.opts?.onCompactionStart) {
                                                await params.opts.onCompactionStart();
                                            }
                                            else if (notifyUser && params.opts?.onBlockReply) {
                                                // Send directly via opts.onBlockReply (bypassing the
                                                // pipeline) so the notice does not cause final payloads
                                                // to be discarded on non-streaming model paths.
                                                const currentMessageId = params.sessionCtx.MessageSidFull ?? params.sessionCtx.MessageSid;
                                                const noticePayload = params.applyReplyToMode({
                                                    text: "🧹 Compacting context...",
                                                    replyToId: currentMessageId,
                                                    replyToCurrent: true,
                                                    isCompactionNotice: true,
                                                });
                                                try {
                                                    await params.opts.onBlockReply(noticePayload);
                                                }
                                                catch (err) {
                                                    // Non-critical notice delivery failure should not
                                                    // bubble out of the fire-and-forget event handler.
                                                    (0, globals_js_1.logVerbose)(`compaction start notice delivery failed (non-fatal): ${String(err)}`);
                                                }
                                            }
                                        }
                                        const completed = evt.data?.completed === true;
                                        if (phase === "end" && completed) {
                                            attemptCompactionCount += 1;
                                            await params.opts?.onCompactionEnd?.();
                                        }
                                    }
                                },
                                // Always pass onBlockReply so flushBlockReplyBuffer works before tool execution,
                                // even when regular block streaming is disabled. The handler sends directly
                                // via opts.onBlockReply when the pipeline isn't available.
                                onBlockReply: blockReplyHandler,
                                onBlockReplyFlush: params.blockStreamingEnabled && blockReplyPipeline
                                    ? async () => {
                                        await blockReplyPipeline.flush({ force: true });
                                    }
                                    : undefined,
                                shouldEmitToolResult: params.shouldEmitToolResult,
                                shouldEmitToolOutput: params.shouldEmitToolOutput,
                                bootstrapPromptWarningSignaturesSeen,
                                bootstrapPromptWarningSignature: bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1],
                                onToolResult: onToolResult
                                    ? (() => {
                                        // Serialize tool result delivery to preserve message ordering.
                                        // Without this, concurrent tool callbacks race through typing signals
                                        // and message sends, causing out-of-order delivery to the user.
                                        // See: https://github.com/openclaw/openclaw/issues/11044
                                        let toolResultChain = Promise.resolve();
                                        return (payload) => {
                                            toolResultChain = toolResultChain
                                                .then(async () => {
                                                const { text, skip } = normalizeStreamingText(payload);
                                                if (skip) {
                                                    return;
                                                }
                                                if (text !== undefined) {
                                                    await params.typingSignals.signalTextDelta(text);
                                                }
                                                await onToolResult({
                                                    ...payload,
                                                    text,
                                                });
                                            })
                                                .catch((err) => {
                                                // Keep chain healthy after an error so later tool results still deliver.
                                                (0, globals_js_1.logVerbose)(`tool result delivery failed: ${String(err)}`);
                                            });
                                            const task = toolResultChain.finally(() => {
                                                params.pendingToolTasks.delete(task);
                                            });
                                            params.pendingToolTasks.add(task);
                                        };
                                    })()
                                    : undefined,
                            });
                            bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                            const resultCompactionCount = Math.max(0, result.meta?.agentMeta?.compactionCount ?? 0);
                            attemptCompactionCount = Math.max(attemptCompactionCount, resultCompactionCount);
                            return result;
                        }
                        catch (err) {
                            if (rollbackFallbackCandidateSelection) {
                                try {
                                    await rollbackFallbackCandidateSelection();
                                }
                                catch (rollbackError) {
                                    (0, globals_js_1.logVerbose)(`failed to roll back fallback candidate selection (non-fatal): ${String(rollbackError)}`);
                                }
                            }
                            throw err;
                        }
                        finally {
                            autoCompactionCount += attemptCompactionCount;
                        }
                    })();
                },
            });
            runResult = fallbackResult.result;
            fallbackProvider = fallbackResult.provider;
            fallbackModel = fallbackResult.model;
            fallbackAttempts = Array.isArray(fallbackResult.attempts)
                ? fallbackResult.attempts.map((attempt) => ({
                    provider: attempt.provider,
                    model: attempt.model,
                    error: attempt.error,
                    reason: attempt.reason || undefined,
                    status: typeof attempt.status === "number" ? attempt.status : undefined,
                    code: attempt.code || undefined,
                }))
                : [];
            // Some embedded runs surface context overflow as an error payload instead of throwing.
            // Treat those as a session-level failure and auto-recover by starting a fresh session.
            const embeddedError = runResult.meta?.error;
            if (embeddedError &&
                (0, pi_embedded_helpers_js_1.isContextOverflowError)(embeddedError.message) &&
                !didResetAfterCompactionFailure &&
                (await params.resetSessionAfterCompactionFailure(embeddedError.message))) {
                didResetAfterCompactionFailure = true;
                params.replyOperation?.fail("run_failed", embeddedError);
                return {
                    kind: "final",
                    payload: {
                        text: "⚠️ Context limit exceeded. I've reset our conversation to start fresh - please try again.\n\nTo prevent this, increase your compaction buffer by setting `agents.defaults.compaction.reserveTokensFloor` to 20000 or higher in your config.",
                    },
                };
            }
            if (embeddedError?.kind === "role_ordering") {
                const didReset = await params.resetSessionAfterRoleOrderingConflict(embeddedError.message);
                if (didReset) {
                    params.replyOperation?.fail("run_failed", embeddedError);
                    return {
                        kind: "final",
                        payload: {
                            text: "⚠️ Message ordering conflict. I've reset the conversation - please try again.",
                        },
                    };
                }
            }
            break;
        }
        catch (err) {
            if (err instanceof live_model_switch_error_js_1.LiveSessionModelSwitchError) {
                liveModelSwitchRetries += 1;
                if (liveModelSwitchRetries > exports.MAX_LIVE_SWITCH_RETRIES) {
                    // Prevent infinite loop when persisted session selection keeps
                    // conflicting with fallback model choices (e.g. overloaded primary
                    // triggers fallback, but session store keeps pulling back to the
                    // overloaded model). Surface the last error to the user instead.
                    // See: https://github.com/openclaw/openclaw/issues/58348
                    runtime_js_1.defaultRuntime.error(`Live model switch failed after ${exports.MAX_LIVE_SWITCH_RETRIES} retries ` +
                        `(${(0, ansi_js_1.sanitizeForLog)(err.provider)}/${(0, ansi_js_1.sanitizeForLog)(err.model)}). The requested model may be unavailable.`);
                    const switchErrorText = shouldSurfaceToControlUi
                        ? "⚠️ Agent failed before reply: model switch could not be completed. " +
                            "The requested model may be temporarily unavailable.\n" +
                            "Logs: openclaw logs --follow"
                        : "⚠️ Agent failed before reply: model switch could not be completed. " +
                            "The requested model may be temporarily unavailable. Please try again shortly.";
                    params.replyOperation?.fail("run_failed", err);
                    return {
                        kind: "final",
                        payload: {
                            text: switchErrorText,
                        },
                    };
                }
                params.followupRun.run.provider = err.provider;
                params.followupRun.run.model = err.model;
                params.followupRun.run.authProfileId = err.authProfileId;
                params.followupRun.run.authProfileIdSource = err.authProfileId
                    ? err.authProfileIdSource
                    : undefined;
                fallbackProvider = err.provider;
                fallbackModel = err.model;
                continue;
            }
            const message = (0, errors_js_1.formatErrorMessage)(err);
            const isBilling = (0, model_fallback_js_1.isFallbackSummaryError)(err)
                ? isPureBillingSummary(err)
                : (0, pi_embedded_helpers_js_1.isBillingErrorMessage)(message);
            const isContextOverflow = !isBilling && (0, pi_embedded_helpers_js_1.isLikelyContextOverflowError)(message);
            const isCompactionFailure = !isBilling && (0, pi_embedded_helpers_js_1.isCompactionFailureError)(message);
            const isSessionCorruption = /function call turn comes immediately after/i.test(message);
            const isRoleOrderingError = /incorrect role information|roles must alternate/i.test(message);
            const isTransientHttp = (0, pi_embedded_helpers_js_1.isTransientHttpError)(message);
            if (isReplyOperationRestartAbort(params.replyOperation)) {
                return {
                    kind: "final",
                    payload: {
                        text: buildRestartLifecycleReplyText(),
                    },
                };
            }
            if (isReplyOperationUserAbort(params.replyOperation)) {
                return {
                    kind: "final",
                    payload: {
                        text: tokens_js_1.SILENT_REPLY_TOKEN,
                    },
                };
            }
            const restartLifecycleError = resolveRestartLifecycleError(err);
            if (restartLifecycleError instanceof command_queue_js_1.GatewayDrainingError) {
                params.replyOperation?.fail("gateway_draining", restartLifecycleError);
                return {
                    kind: "final",
                    payload: {
                        text: buildRestartLifecycleReplyText(),
                    },
                };
            }
            if (restartLifecycleError instanceof command_queue_js_1.CommandLaneClearedError) {
                params.replyOperation?.fail("command_lane_cleared", restartLifecycleError);
                return {
                    kind: "final",
                    payload: {
                        text: buildRestartLifecycleReplyText(),
                    },
                };
            }
            if (isCompactionFailure &&
                !didResetAfterCompactionFailure &&
                (await params.resetSessionAfterCompactionFailure(message))) {
                didResetAfterCompactionFailure = true;
                params.replyOperation?.fail("run_failed", err);
                return {
                    kind: "final",
                    payload: {
                        text: "⚠️ Context limit exceeded during compaction. I've reset our conversation to start fresh - please try again.\n\nTo prevent this, increase your compaction buffer by setting `agents.defaults.compaction.reserveTokensFloor` to 20000 or higher in your config.",
                    },
                };
            }
            if (isRoleOrderingError) {
                const didReset = await params.resetSessionAfterRoleOrderingConflict(message);
                if (didReset) {
                    params.replyOperation?.fail("run_failed", err);
                    return {
                        kind: "final",
                        payload: {
                            text: "⚠️ Message ordering conflict. I've reset the conversation - please try again.",
                        },
                    };
                }
            }
            // Auto-recover from Gemini session corruption by resetting the session
            if (isSessionCorruption &&
                params.sessionKey &&
                params.activeSessionStore &&
                params.storePath) {
                const sessionKey = params.sessionKey;
                const corruptedSessionId = params.getActiveSessionEntry()?.sessionId;
                runtime_js_1.defaultRuntime.error(`Session history corrupted (Gemini function call ordering). Resetting session: ${params.sessionKey}`);
                try {
                    // Delete transcript file if it exists
                    if (corruptedSessionId) {
                        const transcriptPath = (0, sessions_js_1.resolveSessionTranscriptPath)(corruptedSessionId);
                        try {
                            node_fs_1.default.unlinkSync(transcriptPath);
                        }
                        catch {
                            // Ignore if file doesn't exist
                        }
                    }
                    // Keep the in-memory snapshot consistent with the on-disk store reset.
                    delete params.activeSessionStore[sessionKey];
                    // Remove session entry from store using a fresh, locked snapshot.
                    await (0, sessions_js_1.updateSessionStore)(params.storePath, (store) => {
                        delete store[sessionKey];
                    });
                }
                catch (cleanupErr) {
                    runtime_js_1.defaultRuntime.error(`Failed to reset corrupted session ${params.sessionKey}: ${String(cleanupErr)}`);
                }
                params.replyOperation?.fail("session_corruption_reset", err);
                return {
                    kind: "final",
                    payload: {
                        text: "⚠️ Session history was corrupted. I've reset the conversation - please try again!",
                    },
                };
            }
            if (isTransientHttp && !didRetryTransientHttpError) {
                didRetryTransientHttpError = true;
                // Retry the full runWithModelFallback() cycle — transient errors
                // (502/521/etc.) typically affect the whole provider, so falling
                // back to an alternate model first would not help. Instead we wait
                // and retry the complete primary→fallback chain.
                runtime_js_1.defaultRuntime.error(`Transient HTTP provider error before reply (${message}). Retrying once in ${TRANSIENT_HTTP_RETRY_DELAY_MS}ms.`);
                await new Promise((resolve) => {
                    setTimeout(resolve, TRANSIENT_HTTP_RETRY_DELAY_MS);
                });
                continue;
            }
            runtime_js_1.defaultRuntime.error(`Embedded agent failed before reply: ${message}`);
            // Only classify as rate-limit when we have concrete evidence from the
            // underlying error. FallbackSummaryError messages embed per-attempt
            // reason labels like `(rate_limit)`, so string-matching the summary text
            // would misclassify mixed-cause exhaustion as a pure transient cooldown.
            const isRateLimit = (0, model_fallback_js_1.isFallbackSummaryError)(err)
                ? isPureTransientRateLimitSummary(err)
                : (0, pi_embedded_helpers_js_1.isRateLimitErrorMessage)(message);
            const safeMessage = isTransientHttp
                ? (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(message, { errorContext: true })
                : message;
            const trimmedMessage = safeMessage.replace(/\.\s*$/, "");
            const fallbackText = isBilling
                ? pi_embedded_helpers_js_1.BILLING_ERROR_USER_MESSAGE
                : isRateLimit
                    ? buildRateLimitCooldownMessage(err)
                    : isContextOverflow
                        ? "⚠️ Context overflow — prompt too large for this model. Try a shorter message or a larger-context model."
                        : isRoleOrderingError
                            ? "⚠️ Message ordering conflict - please try again. If this persists, use /new to start a fresh session."
                            : shouldSurfaceToControlUi
                                ? `⚠️ Agent failed before reply: ${trimmedMessage}.\nLogs: openclaw logs --follow`
                                : buildExternalRunFailureText(message);
            params.replyOperation?.fail("run_failed", err);
            return {
                kind: "final",
                payload: {
                    text: fallbackText,
                },
            };
        }
    }
    // If the run completed but with an embedded context overflow error that
    // wasn't recovered from (e.g. compaction reset already attempted), surface
    // the error to the user instead of silently returning an empty response.
    // See #26905: Slack DM sessions silently swallowed messages when context
    // overflow errors were returned as embedded error payloads.
    const finalEmbeddedError = runResult?.meta?.error;
    const hasPayloadText = runResult?.payloads?.some((p) => (0, string_coerce_js_1.normalizeOptionalString)(p.text));
    if (finalEmbeddedError && !hasPayloadText) {
        const errorMsg = finalEmbeddedError.message ?? "";
        if ((0, pi_embedded_helpers_js_1.isContextOverflowError)(errorMsg)) {
            params.replyOperation?.fail("run_failed", finalEmbeddedError);
            return {
                kind: "final",
                payload: {
                    text: "⚠️ Context overflow — this conversation is too large for the model. Use /new to start a fresh session.",
                },
            };
        }
    }
    // Surface rate limit and overload errors that occur mid-turn (after tool
    // calls) instead of silently returning an empty response. See #36142.
    // Only applies when the assistant produced no valid (non-error) reply text,
    // so tool-level rate-limit messages don't override a successful turn.
    // Prioritize metaErrorMsg (raw upstream error) over errorPayloadText to
    // avoid self-matching on pre-formatted "⚠️" messages from run.ts, and
    // skip already-formatted payloads so tool-specific 429 errors (e.g.
    // browser/search tool failures) are preserved rather than overwritten.
    //
    // Instead of early-returning kind:"final" (which would bypass
    // buildReplyPayloads() filtering and session bookkeeping), inject the
    // error payload into runResult so it flows through the normal
    // kind:"success" path — preserving streaming dedup, message_send
    // suppression, and usage/model metadata updates.
    if (runResult) {
        const hasNonErrorContent = runResult.payloads?.some((p) => !p.isError && !p.isReasoning && (0, reply_payload_1.hasOutboundReplyContent)(p, { trimText: true }));
        if (!hasNonErrorContent) {
            const metaErrorMsg = finalEmbeddedError?.message ?? "";
            const rawErrorPayloadText = runResult.payloads?.find((p) => p.isError && (0, string_coerce_js_1.hasNonEmptyString)(p.text) && !p.text.startsWith("⚠️"))?.text ?? "";
            const errorCandidate = metaErrorMsg || rawErrorPayloadText;
            if (errorCandidate &&
                ((0, pi_embedded_helpers_js_1.isRateLimitErrorMessage)(errorCandidate) || (0, pi_embedded_helpers_js_1.isOverloadedErrorMessage)(errorCandidate))) {
                const isOverloaded = (0, pi_embedded_helpers_js_1.isOverloadedErrorMessage)(errorCandidate);
                runResult.payloads = [
                    {
                        text: isOverloaded
                            ? "⚠️ The AI service is temporarily overloaded. Please try again in a moment."
                            : "⚠️ API rate limit reached — the model couldn't generate a response. Please try again in a moment.",
                        isError: true,
                    },
                ];
            }
        }
        applyOpenAIGptChatReplyGuard({
            provider: fallbackProvider,
            model: fallbackModel,
            commandBody: params.commandBody,
            isHeartbeat: params.isHeartbeat,
            payloads: runResult.payloads,
        });
    }
    return {
        kind: "success",
        runId,
        runResult,
        fallbackProvider,
        fallbackModel,
        fallbackAttempts,
        didLogHeartbeatStrip,
        autoCompactionCount,
        directlySentBlockKeys: directlySentBlockKeys.size > 0 ? directlySentBlockKeys : undefined,
    };
}
