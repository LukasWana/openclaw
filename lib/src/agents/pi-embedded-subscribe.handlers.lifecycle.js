"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAutoCompactionStart = exports.handleAutoCompactionEnd = void 0;
exports.handleAgentStart = handleAgentStart;
exports.handleAgentEnd = handleAgentEnd;
const agent_events_js_1 = require("../infra/agent-events.js");
const code_spans_js_1 = require("../markdown/code-spans.js");
const pi_embedded_error_observation_js_1 = require("./pi-embedded-error-observation.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
const incomplete_turn_js_1 = require("./pi-embedded-runner/run/incomplete-turn.js");
const pi_embedded_subscribe_handlers_messages_js_1 = require("./pi-embedded-subscribe.handlers.messages.js");
const pi_embedded_subscribe_promise_js_1 = require("./pi-embedded-subscribe.promise.js");
const pi_embedded_utils_js_1 = require("./pi-embedded-utils.js");
var pi_embedded_subscribe_handlers_compaction_js_1 = require("./pi-embedded-subscribe.handlers.compaction.js");
Object.defineProperty(exports, "handleAutoCompactionEnd", { enumerable: true, get: function () { return pi_embedded_subscribe_handlers_compaction_js_1.handleAutoCompactionEnd; } });
Object.defineProperty(exports, "handleAutoCompactionStart", { enumerable: true, get: function () { return pi_embedded_subscribe_handlers_compaction_js_1.handleAutoCompactionStart; } });
function handleAgentStart(ctx) {
    ctx.log.debug(`embedded run agent start: runId=${ctx.params.runId}`);
    (0, agent_events_js_1.emitAgentEvent)({
        runId: ctx.params.runId,
        stream: "lifecycle",
        data: {
            phase: "start",
            startedAt: Date.now(),
        },
    });
    void ctx.params.onAgentEvent?.({
        stream: "lifecycle",
        data: { phase: "start" },
    });
}
function handleAgentEnd(ctx) {
    const lastAssistant = ctx.state.lastAssistant;
    const isError = (0, pi_embedded_utils_js_1.isAssistantMessage)(lastAssistant) && lastAssistant.stopReason === "error";
    let lifecycleErrorText;
    const hasAssistantVisibleText = Array.isArray(ctx.state.assistantTexts) &&
        ctx.state.assistantTexts.some((text) => (0, pi_embedded_subscribe_handlers_messages_js_1.hasAssistantVisibleReply)({ text }));
    const hadDeterministicSideEffect = ctx.state.hadDeterministicSideEffect === true ||
        (ctx.state.messagingToolSentTexts?.length ?? 0) > 0 ||
        (ctx.state.messagingToolSentMediaUrls?.length ?? 0) > 0 ||
        (ctx.state.successfulCronAdds ?? 0) > 0;
    const incompleteTerminalAssistant = (0, incomplete_turn_js_1.isIncompleteTerminalAssistantTurn)({
        hasAssistantVisibleText,
        lastAssistant: (0, pi_embedded_utils_js_1.isAssistantMessage)(lastAssistant) ? lastAssistant : null,
    });
    const replayInvalid = ctx.state.replayState.replayInvalid || incompleteTerminalAssistant ? true : undefined;
    const derivedWorkingTerminalState = isError
        ? "blocked"
        : replayInvalid && !hasAssistantVisibleText && !hadDeterministicSideEffect
            ? "abandoned"
            : ctx.state.livenessState;
    const livenessState = ctx.state.livenessState === "working" ? derivedWorkingTerminalState : ctx.state.livenessState;
    if (isError && lastAssistant) {
        const friendlyError = (0, pi_embedded_helpers_js_1.formatAssistantErrorText)(lastAssistant, {
            cfg: ctx.params.config,
            sessionKey: ctx.params.sessionKey,
            provider: lastAssistant.provider,
            model: lastAssistant.model,
        });
        const rawError = lastAssistant.errorMessage?.trim();
        const failoverReason = (0, pi_embedded_helpers_js_1.classifyFailoverReason)(rawError ?? "", {
            provider: lastAssistant.provider,
        });
        const errorText = (friendlyError || lastAssistant.errorMessage || "LLM request failed.").trim();
        const observedError = (0, pi_embedded_error_observation_js_1.buildApiErrorObservationFields)(rawError, {
            provider: lastAssistant.provider,
        });
        const safeErrorText = (0, pi_embedded_error_observation_js_1.buildTextObservationFields)(errorText, {
            provider: lastAssistant.provider,
        }).textPreview ?? "LLM request failed.";
        lifecycleErrorText = safeErrorText;
        const safeRunId = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(ctx.params.runId) ?? "-";
        const safeModel = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(lastAssistant.model) ?? "unknown";
        const safeProvider = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(lastAssistant.provider) ?? "unknown";
        const safeRawErrorPreview = (0, pi_embedded_error_observation_js_1.sanitizeForConsole)(observedError.rawErrorPreview);
        const rawErrorConsoleSuffix = safeRawErrorPreview ? ` rawError=${safeRawErrorPreview}` : "";
        ctx.log.warn("embedded run agent end", {
            event: "embedded_run_agent_end",
            tags: ["error_handling", "lifecycle", "agent_end", "assistant_error"],
            runId: ctx.params.runId,
            isError: true,
            error: safeErrorText,
            failoverReason,
            model: lastAssistant.model,
            provider: lastAssistant.provider,
            ...observedError,
            consoleMessage: `embedded run agent end: runId=${safeRunId} isError=true model=${safeModel} provider=${safeProvider} error=${safeErrorText}${rawErrorConsoleSuffix}`,
        });
    }
    else {
        ctx.log.debug(`embedded run agent end: runId=${ctx.params.runId} isError=${isError}`);
    }
    const emitLifecycleTerminal = () => {
        if (isError) {
            (0, agent_events_js_1.emitAgentEvent)({
                runId: ctx.params.runId,
                stream: "lifecycle",
                data: {
                    phase: "error",
                    error: lifecycleErrorText ?? "LLM request failed.",
                    ...(livenessState ? { livenessState } : {}),
                    ...(replayInvalid ? { replayInvalid } : {}),
                    endedAt: Date.now(),
                },
            });
            void ctx.params.onAgentEvent?.({
                stream: "lifecycle",
                data: {
                    phase: "error",
                    error: lifecycleErrorText ?? "LLM request failed.",
                    ...(livenessState ? { livenessState } : {}),
                    ...(replayInvalid ? { replayInvalid } : {}),
                },
            });
            return;
        }
        (0, agent_events_js_1.emitAgentEvent)({
            runId: ctx.params.runId,
            stream: "lifecycle",
            data: {
                phase: "end",
                ...(livenessState ? { livenessState } : {}),
                ...(replayInvalid ? { replayInvalid } : {}),
                endedAt: Date.now(),
            },
        });
        void ctx.params.onAgentEvent?.({
            stream: "lifecycle",
            data: {
                phase: "end",
                ...(livenessState ? { livenessState } : {}),
                ...(replayInvalid ? { replayInvalid } : {}),
            },
        });
    };
    const finalizeAgentEnd = () => {
        ctx.state.blockState.thinking = false;
        ctx.state.blockState.final = false;
        ctx.state.blockState.inlineCode = (0, code_spans_js_1.createInlineCodeState)();
        if (ctx.state.pendingCompactionRetry > 0) {
            ctx.resolveCompactionRetry();
        }
        else {
            ctx.maybeResolveCompactionWait();
        }
    };
    const flushPendingMediaAndChannel = () => {
        const pendingToolMediaReply = (0, pi_embedded_subscribe_handlers_messages_js_1.consumePendingToolMediaReply)(ctx.state);
        if (pendingToolMediaReply && (0, pi_embedded_subscribe_handlers_messages_js_1.hasAssistantVisibleReply)(pendingToolMediaReply)) {
            ctx.emitBlockReply(pendingToolMediaReply);
        }
        const postMediaFlushResult = ctx.flushBlockReplyBuffer();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(postMediaFlushResult)) {
            return postMediaFlushResult.then(() => {
                const onBlockReplyFlushResult = ctx.params.onBlockReplyFlush?.();
                if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(onBlockReplyFlushResult)) {
                    return onBlockReplyFlushResult;
                }
                return undefined;
            });
        }
        const onBlockReplyFlushResult = ctx.params.onBlockReplyFlush?.();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(onBlockReplyFlushResult)) {
            return onBlockReplyFlushResult;
        }
        return undefined;
    };
    let lifecycleTerminalEmitted = false;
    const emitLifecycleTerminalOnce = () => {
        if (lifecycleTerminalEmitted) {
            return;
        }
        lifecycleTerminalEmitted = true;
        emitLifecycleTerminal();
    };
    try {
        const flushBlockReplyBufferResult = ctx.flushBlockReplyBuffer();
        finalizeAgentEnd();
        const flushPendingMediaAndChannelResult = (0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(flushBlockReplyBufferResult)
            ? Promise.resolve(flushBlockReplyBufferResult).then(() => flushPendingMediaAndChannel())
            : flushPendingMediaAndChannel();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(flushPendingMediaAndChannelResult)) {
            return Promise.resolve(flushPendingMediaAndChannelResult).finally(() => {
                emitLifecycleTerminalOnce();
            });
        }
    }
    catch (error) {
        emitLifecycleTerminalOnce();
        throw error;
    }
    emitLifecycleTerminalOnce();
    return undefined;
}
