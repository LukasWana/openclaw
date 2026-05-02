"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionFileHasContent = exports.resolveFallbackRetryPrompt = exports.createAcpVisibleTextAccumulator = void 0;
exports.persistAcpTurnTranscript = persistAcpTurnTranscript;
exports.persistCliTurnTranscript = persistCliTurnTranscript;
exports.runAgentAttempt = runAgentAttempt;
exports.buildAcpResult = buildAcpResult;
exports.emitAcpLifecycleStart = emitAcpLifecycleStart;
exports.emitAcpLifecycleEnd = emitAcpLifecycleEnd;
exports.emitAcpLifecycleError = emitAcpLifecycleError;
exports.emitAcpAssistantDelta = emitAcpAssistantDelta;
const promises_1 = __importDefault(require("node:fs/promises"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const normalize_reply_js_1 = require("../../auto-reply/reply/normalize-reply.js");
const transcript_js_1 = require("../../config/sessions/transcript.js");
const agent_events_js_1 = require("../../infra/agent-events.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const transcript_events_js_1 = require("../../sessions/transcript-events.js");
const ansi_js_1 = require("../../terminal/ansi.js");
const bootstrap_budget_js_1 = require("../bootstrap-budget.js");
const cli_runner_js_1 = require("../cli-runner.js");
const cli_session_js_1 = require("../cli-session.js");
const failover_error_js_1 = require("../failover-error.js");
const model_selection_js_1 = require("../model-selection.js");
const session_manager_init_js_1 = require("../pi-embedded-runner/session-manager-init.js");
const pi_embedded_js_1 = require("../pi-embedded.js");
const stream_message_shared_js_1 = require("../stream-message-shared.js");
const attempt_execution_helpers_js_1 = require("./attempt-execution.helpers.js");
const attempt_execution_shared_js_1 = require("./attempt-execution.shared.js");
var attempt_execution_helpers_js_2 = require("./attempt-execution.helpers.js");
Object.defineProperty(exports, "createAcpVisibleTextAccumulator", { enumerable: true, get: function () { return attempt_execution_helpers_js_2.createAcpVisibleTextAccumulator; } });
Object.defineProperty(exports, "resolveFallbackRetryPrompt", { enumerable: true, get: function () { return attempt_execution_helpers_js_2.resolveFallbackRetryPrompt; } });
Object.defineProperty(exports, "sessionFileHasContent", { enumerable: true, get: function () { return attempt_execution_helpers_js_2.sessionFileHasContent; } });
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/agent-command");
const ACP_TRANSCRIPT_USAGE = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        total: 0,
    },
};
function resolveTranscriptUsage(usage) {
    if (!usage) {
        return ACP_TRANSCRIPT_USAGE;
    }
    return (0, stream_message_shared_js_1.buildUsageWithNoCost)({
        input: usage.input,
        output: usage.output,
        cacheRead: usage.cacheRead,
        cacheWrite: usage.cacheWrite,
        totalTokens: usage.total,
    });
}
async function persistTextTurnTranscript(params) {
    const promptText = params.body;
    const replyText = params.finalText;
    if (!promptText && !replyText) {
        return params.sessionEntry;
    }
    const { sessionFile, sessionEntry } = await (0, transcript_js_1.resolveSessionTranscriptFile)({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
        storePath: params.storePath,
        agentId: params.sessionAgentId,
        threadId: params.threadId,
    });
    const hadSessionFile = await promises_1.default
        .access(sessionFile)
        .then(() => true)
        .catch(() => false);
    const sessionManager = pi_coding_agent_1.SessionManager.open(sessionFile);
    await (0, session_manager_init_js_1.prepareSessionManagerForRun)({
        sessionManager,
        sessionFile,
        hadSessionFile,
        sessionId: params.sessionId,
        cwd: params.sessionCwd,
    });
    if (promptText) {
        sessionManager.appendMessage({
            role: "user",
            content: promptText,
            timestamp: Date.now(),
        });
    }
    if (replyText) {
        sessionManager.appendMessage({
            role: "assistant",
            content: [{ type: "text", text: replyText }],
            api: params.assistant.api,
            provider: params.assistant.provider,
            model: params.assistant.model,
            usage: resolveTranscriptUsage(params.assistant.usage),
            stopReason: "stop",
            timestamp: Date.now(),
        });
    }
    (0, transcript_events_js_1.emitSessionTranscriptUpdate)(sessionFile);
    return sessionEntry;
}
function resolveCliTranscriptReplyText(result) {
    const visibleText = result.meta.finalAssistantVisibleText?.trim();
    if (visibleText) {
        return visibleText;
    }
    return (result.payloads ?? [])
        .filter((payload) => !payload.isError && !payload.isReasoning)
        .map((payload) => payload.text?.trim() ?? "")
        .filter(Boolean)
        .join("\n\n");
}
async function persistAcpTurnTranscript(params) {
    return await persistTextTurnTranscript({
        ...params,
        assistant: {
            api: "openai-responses",
            provider: "openclaw",
            model: "acp-runtime",
        },
    });
}
async function persistCliTurnTranscript(params) {
    const replyText = resolveCliTranscriptReplyText(params.result);
    const provider = params.result.meta.agentMeta?.provider?.trim() ?? "cli";
    const model = params.result.meta.agentMeta?.model?.trim() ?? "default";
    return await persistTextTurnTranscript({
        body: params.body,
        finalText: replyText,
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
        storePath: params.storePath,
        sessionAgentId: params.sessionAgentId,
        threadId: params.threadId,
        sessionCwd: params.sessionCwd,
        assistant: {
            api: "cli",
            provider,
            model,
            usage: params.result.meta.agentMeta?.usage,
        },
    });
}
function runAgentAttempt(params) {
    const effectivePrompt = (0, attempt_execution_helpers_js_1.resolveFallbackRetryPrompt)({
        body: params.body,
        isFallbackRetry: params.isFallbackRetry,
        sessionHasHistory: params.sessionHasHistory,
    });
    const bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(params.sessionEntry?.systemPromptReport);
    const bootstrapPromptWarningSignature = bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1];
    const authProfileId = params.providerOverride === params.authProfileProvider
        ? params.sessionEntry?.authProfileOverride
        : undefined;
    if ((0, model_selection_js_1.isCliProvider)(params.providerOverride, params.cfg)) {
        const cliSessionBinding = (0, cli_session_js_1.getCliSessionBinding)(params.sessionEntry, params.providerOverride);
        const runCliWithSession = (nextCliSessionId) => (0, cli_runner_js_1.runCliAgent)({
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            agentId: params.sessionAgentId,
            sessionFile: params.sessionFile,
            workspaceDir: params.workspaceDir,
            config: params.cfg,
            prompt: effectivePrompt,
            provider: params.providerOverride,
            model: params.modelOverride,
            thinkLevel: params.resolvedThinkLevel,
            timeoutMs: params.timeoutMs,
            runId: params.runId,
            extraSystemPrompt: params.opts.extraSystemPrompt,
            cliSessionId: nextCliSessionId,
            cliSessionBinding: nextCliSessionId === cliSessionBinding?.sessionId ? cliSessionBinding : undefined,
            authProfileId,
            bootstrapPromptWarningSignaturesSeen,
            bootstrapPromptWarningSignature,
            images: params.isFallbackRetry ? undefined : params.opts.images,
            imageOrder: params.isFallbackRetry ? undefined : params.opts.imageOrder,
            skillsSnapshot: params.skillsSnapshot,
            streamParams: params.opts.streamParams,
            messageProvider: params.messageChannel,
            agentAccountId: params.runContext.accountId,
            senderIsOwner: params.opts.senderIsOwner,
        });
        return runCliWithSession(cliSessionBinding?.sessionId).catch(async (err) => {
            if (err instanceof failover_error_js_1.FailoverError &&
                err.reason === "session_expired" &&
                cliSessionBinding?.sessionId &&
                params.sessionKey &&
                params.sessionStore &&
                params.storePath) {
                log.warn(`CLI session expired, clearing from session store: provider=${(0, ansi_js_1.sanitizeForLog)(params.providerOverride)} sessionKey=${params.sessionKey}`);
                const entry = params.sessionStore[params.sessionKey];
                if (entry) {
                    const updatedEntry = { ...entry };
                    (0, cli_session_js_1.clearCliSession)(updatedEntry, params.providerOverride);
                    updatedEntry.updatedAt = Date.now();
                    await (0, attempt_execution_shared_js_1.persistSessionEntry)({
                        sessionStore: params.sessionStore,
                        sessionKey: params.sessionKey,
                        storePath: params.storePath,
                        entry: updatedEntry,
                        clearedFields: ["cliSessionBindings", "cliSessionIds", "claudeCliSessionId"],
                    });
                    params.sessionEntry = updatedEntry;
                }
                return runCliWithSession(undefined).then(async (result) => {
                    if (result.meta.agentMeta?.cliSessionBinding?.sessionId &&
                        params.sessionKey &&
                        params.sessionStore &&
                        params.storePath) {
                        const entry = params.sessionStore[params.sessionKey];
                        if (entry) {
                            const updatedEntry = { ...entry };
                            (0, cli_session_js_1.setCliSessionBinding)(updatedEntry, params.providerOverride, result.meta.agentMeta.cliSessionBinding);
                            updatedEntry.updatedAt = Date.now();
                            await (0, attempt_execution_shared_js_1.persistSessionEntry)({
                                sessionStore: params.sessionStore,
                                sessionKey: params.sessionKey,
                                storePath: params.storePath,
                                entry: updatedEntry,
                            });
                        }
                    }
                    return result;
                });
            }
            throw err;
        });
    }
    return (0, pi_embedded_js_1.runEmbeddedPiAgent)({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        agentId: params.sessionAgentId,
        trigger: "user",
        messageChannel: params.messageChannel,
        agentAccountId: params.runContext.accountId,
        messageTo: params.opts.replyTo ?? params.opts.to,
        messageThreadId: params.opts.threadId,
        groupId: params.runContext.groupId,
        groupChannel: params.runContext.groupChannel,
        groupSpace: params.runContext.groupSpace,
        spawnedBy: params.spawnedBy,
        currentChannelId: params.runContext.currentChannelId,
        currentThreadTs: params.runContext.currentThreadTs,
        replyToMode: params.runContext.replyToMode,
        hasRepliedRef: params.runContext.hasRepliedRef,
        senderIsOwner: params.opts.senderIsOwner,
        sessionFile: params.sessionFile,
        workspaceDir: params.workspaceDir,
        config: params.cfg,
        skillsSnapshot: params.skillsSnapshot,
        prompt: effectivePrompt,
        images: params.isFallbackRetry ? undefined : params.opts.images,
        imageOrder: params.isFallbackRetry ? undefined : params.opts.imageOrder,
        clientTools: params.opts.clientTools,
        provider: params.providerOverride,
        model: params.modelOverride,
        authProfileId,
        authProfileIdSource: authProfileId ? params.sessionEntry?.authProfileOverrideSource : undefined,
        thinkLevel: params.resolvedThinkLevel,
        verboseLevel: params.resolvedVerboseLevel,
        timeoutMs: params.timeoutMs,
        runId: params.runId,
        lane: params.opts.lane,
        abortSignal: params.opts.abortSignal,
        extraSystemPrompt: params.opts.extraSystemPrompt,
        bootstrapContextMode: params.opts.bootstrapContextMode,
        bootstrapContextRunKind: params.opts.bootstrapContextRunKind,
        internalEvents: params.opts.internalEvents,
        inputProvenance: params.opts.inputProvenance,
        streamParams: params.opts.streamParams,
        agentDir: params.agentDir,
        allowTransientCooldownProbe: params.allowTransientCooldownProbe,
        cleanupBundleMcpOnRunEnd: params.opts.cleanupBundleMcpOnRunEnd,
        onAgentEvent: params.onAgentEvent,
        bootstrapPromptWarningSignaturesSeen,
        bootstrapPromptWarningSignature,
    });
}
function buildAcpResult(params) {
    const normalizedFinalPayload = (0, normalize_reply_js_1.normalizeReplyPayload)({
        text: params.payloadText,
    });
    const payloads = normalizedFinalPayload ? [normalizedFinalPayload] : [];
    return {
        payloads,
        meta: {
            durationMs: Date.now() - params.startedAt,
            aborted: params.abortSignal?.aborted === true,
            stopReason: params.stopReason,
        },
    };
}
function emitAcpLifecycleStart(params) {
    (0, agent_events_js_1.emitAgentEvent)({
        runId: params.runId,
        stream: "lifecycle",
        data: {
            phase: "start",
            startedAt: params.startedAt,
        },
    });
}
function emitAcpLifecycleEnd(params) {
    (0, agent_events_js_1.emitAgentEvent)({
        runId: params.runId,
        stream: "lifecycle",
        data: {
            phase: "end",
            endedAt: Date.now(),
        },
    });
}
function emitAcpLifecycleError(params) {
    (0, agent_events_js_1.emitAgentEvent)({
        runId: params.runId,
        stream: "lifecycle",
        data: {
            phase: "error",
            error: params.message,
            endedAt: Date.now(),
        },
    });
}
function emitAcpAssistantDelta(params) {
    (0, agent_events_js_1.emitAgentEvent)({
        runId: params.runId,
        stream: "assistant",
        data: {
            text: params.text,
            delta: params.delta,
        },
    });
}
