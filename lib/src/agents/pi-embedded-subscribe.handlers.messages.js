"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSilentReplyFallbackText = resolveSilentReplyFallbackText;
exports.consumePendingToolMediaIntoReply = consumePendingToolMediaIntoReply;
exports.consumePendingToolMediaReply = consumePendingToolMediaReply;
exports.hasAssistantVisibleReply = hasAssistantVisibleReply;
exports.buildAssistantStreamData = buildAssistantStreamData;
exports.handleMessageStart = handleMessageStart;
exports.handleMessageUpdate = handleMessageUpdate;
exports.handleMessageEnd = handleMessageEnd;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const reply_directives_js_1 = require("../auto-reply/reply/reply-directives.js");
const tokens_js_1 = require("../auto-reply/tokens.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const code_spans_js_1 = require("../markdown/code-spans.js");
const chat_message_content_js_1 = require("../shared/chat-message-content.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
const pi_embedded_subscribe_promise_js_1 = require("./pi-embedded-subscribe.promise.js");
const pi_embedded_subscribe_raw_stream_js_1 = require("./pi-embedded-subscribe.raw-stream.js");
const pi_embedded_utils_js_1 = require("./pi-embedded-utils.js");
const stripTrailingDirective = (text) => {
    const openIndex = text.lastIndexOf("[[");
    if (openIndex < 0) {
        if (text.endsWith("[")) {
            return text.slice(0, -1);
        }
        return text;
    }
    const closeIndex = text.indexOf("]]", openIndex + 2);
    if (closeIndex >= 0) {
        return text;
    }
    return text.slice(0, openIndex);
};
const coerceText = (value) => {
    if (typeof value === "string") {
        return value;
    }
    if (value == null) {
        return "";
    }
    if (typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint" ||
        typeof value === "symbol") {
        return String(value);
    }
    if (typeof value === "object") {
        try {
            return JSON.stringify(value) ?? "";
        }
        catch {
            return "";
        }
    }
    return "";
};
function shouldSuppressAssistantVisibleOutput(message) {
    return (0, chat_message_content_js_1.resolveAssistantMessagePhase)(message) === "commentary";
}
function isTranscriptOnlyOpenClawAssistantMessage(message) {
    if (!message || message.role !== "assistant") {
        return false;
    }
    const provider = (0, string_coerce_js_1.normalizeOptionalString)(message.provider) ?? "";
    const model = (0, string_coerce_js_1.normalizeOptionalString)(message.model) ?? "";
    return provider === "openclaw" && (model === "delivery-mirror" || model === "gateway-injected");
}
function resolveAssistantStreamItemId(params) {
    const content = params.message?.content;
    if (!Array.isArray(content)) {
        return undefined;
    }
    const contentIndex = typeof params.contentIndex === "number" &&
        Number.isInteger(params.contentIndex) &&
        params.contentIndex >= 0
        ? params.contentIndex
        : undefined;
    const candidateBlocks = contentIndex !== undefined ? [content[contentIndex]] : content.toReversed();
    for (const block of candidateBlocks) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const record = block;
        if (record.type !== "text") {
            continue;
        }
        const signature = (0, chat_message_content_js_1.parseAssistantTextSignature)(record.textSignature);
        if (signature?.id) {
            return signature.id;
        }
    }
    return undefined;
}
function emitReasoningEnd(ctx) {
    if (!ctx.state.reasoningStreamOpen) {
        return;
    }
    ctx.state.reasoningStreamOpen = false;
    void ctx.params.onReasoningEnd?.();
}
function openReasoningStream(ctx) {
    ctx.state.reasoningStreamOpen = true;
}
function shouldSuppressDeterministicApprovalOutput(state) {
    return state.deterministicApprovalPromptPending || state.deterministicApprovalPromptSent;
}
function appendBlockReplyChunk(ctx, chunk) {
    if (ctx.blockChunker) {
        ctx.blockChunker.append(chunk);
        return;
    }
    ctx.state.blockBuffer += chunk;
}
function replaceBlockReplyBuffer(ctx, text) {
    if (ctx.blockChunker) {
        ctx.blockChunker.reset();
        ctx.blockChunker.append(text);
        return;
    }
    ctx.state.blockBuffer = text;
}
function resolveAssistantTextChunk(params) {
    const { evtType, delta, content, accumulatedText } = params;
    if (evtType === "text_delta") {
        return delta;
    }
    if (delta) {
        return delta;
    }
    if (!content) {
        return "";
    }
    // KNOWN: Some providers resend full content on `text_end`.
    // We only append a suffix (or nothing) to keep output monotonic.
    if (content.startsWith(accumulatedText)) {
        return content.slice(accumulatedText.length);
    }
    if (accumulatedText.startsWith(content)) {
        return "";
    }
    if (!accumulatedText.includes(content)) {
        return content;
    }
    return "";
}
function resolveSilentReplyFallbackText(params) {
    const text = coerceText(params.text);
    const trimmed = text.trim();
    if (trimmed !== tokens_js_1.SILENT_REPLY_TOKEN) {
        return text;
    }
    const fallback = coerceText(params.messagingToolSentTexts.at(-1)).trim();
    if (!fallback) {
        return text;
    }
    return fallback;
}
function clearPendingToolMedia(state) {
    state.pendingToolMediaUrls = [];
    state.pendingToolAudioAsVoice = false;
}
function consumePendingToolMediaIntoReply(state, payload) {
    if (payload.isReasoning) {
        return payload;
    }
    if (state.pendingToolMediaUrls.length === 0 && !state.pendingToolAudioAsVoice) {
        return payload;
    }
    const mergedMediaUrls = Array.from(new Set([...(payload.mediaUrls ?? []), ...state.pendingToolMediaUrls]));
    const mergedPayload = {
        ...payload,
        mediaUrls: mergedMediaUrls.length ? mergedMediaUrls : undefined,
        audioAsVoice: payload.audioAsVoice || state.pendingToolAudioAsVoice || undefined,
    };
    clearPendingToolMedia(state);
    return mergedPayload;
}
function consumePendingToolMediaReply(state) {
    if (state.pendingToolMediaUrls.length === 0 && !state.pendingToolAudioAsVoice) {
        return null;
    }
    const payload = {
        mediaUrls: state.pendingToolMediaUrls.length
            ? Array.from(new Set(state.pendingToolMediaUrls))
            : undefined,
        audioAsVoice: state.pendingToolAudioAsVoice || undefined,
    };
    clearPendingToolMedia(state);
    return payload;
}
function hasAssistantVisibleReply(params) {
    return (0, reply_payload_1.resolveSendableOutboundReplyParts)(params).hasContent || Boolean(params.audioAsVoice);
}
function buildAssistantStreamData(params) {
    const mediaUrls = (0, reply_payload_1.resolveSendableOutboundReplyParts)(params).mediaUrls;
    return {
        text: params.text ?? "",
        delta: params.delta ?? "",
        replace: params.replace ? true : undefined,
        mediaUrls: mediaUrls.length ? mediaUrls : undefined,
        phase: params.phase,
    };
}
function handleMessageStart(ctx, evt) {
    const msg = evt.message;
    if (msg?.role !== "assistant" || isTranscriptOnlyOpenClawAssistantMessage(msg)) {
        return;
    }
    // KNOWN: Resetting at `text_end` is unsafe (late/duplicate end events).
    // ASSUME: `message_start` is the only reliable boundary for “new assistant message begins”.
    // Start-of-message is a safer reset point than message_end: some providers
    // may deliver late text_end updates after message_end, which would otherwise
    // re-trigger block replies.
    ctx.resetAssistantMessageState(ctx.state.assistantTexts.length);
    // Use assistant message_start as the earliest "writing" signal for typing.
    void ctx.params.onAssistantMessageStart?.();
}
function handleMessageUpdate(ctx, evt) {
    const msg = evt.message;
    if (msg?.role !== "assistant" || isTranscriptOnlyOpenClawAssistantMessage(msg)) {
        return;
    }
    ctx.noteLastAssistant(msg);
    const suppressVisibleAssistantOutput = shouldSuppressAssistantVisibleOutput(msg);
    if (suppressVisibleAssistantOutput) {
        return;
    }
    const suppressDeterministicApprovalOutput = shouldSuppressDeterministicApprovalOutput(ctx.state);
    const assistantEvent = evt.assistantMessageEvent;
    const assistantPhase = (0, chat_message_content_js_1.resolveAssistantMessagePhase)(msg);
    const assistantRecord = assistantEvent && typeof assistantEvent === "object"
        ? assistantEvent
        : undefined;
    const evtType = typeof assistantRecord?.type === "string" ? assistantRecord.type : "";
    if (evtType === "thinking_start" || evtType === "thinking_delta" || evtType === "thinking_end") {
        if (evtType === "thinking_start" || evtType === "thinking_delta") {
            openReasoningStream(ctx);
        }
        const thinkingDelta = typeof assistantRecord?.delta === "string" ? assistantRecord.delta : "";
        const thinkingContent = typeof assistantRecord?.content === "string" ? assistantRecord.content : "";
        (0, pi_embedded_subscribe_raw_stream_js_1.appendRawStream)({
            ts: Date.now(),
            event: "assistant_thinking_stream",
            runId: ctx.params.runId,
            sessionId: ctx.params.session.id,
            evtType,
            delta: thinkingDelta,
            content: thinkingContent,
        });
        if (ctx.state.streamReasoning) {
            // Prefer full partial-message thinking when available; fall back to event payloads.
            const partialThinking = (0, pi_embedded_utils_js_1.extractAssistantThinking)(msg);
            ctx.emitReasoningStream(partialThinking || thinkingContent || thinkingDelta);
        }
        if (evtType === "thinking_end") {
            if (!ctx.state.reasoningStreamOpen) {
                openReasoningStream(ctx);
            }
            emitReasoningEnd(ctx);
        }
        return;
    }
    if (evtType !== "text_delta" && evtType !== "text_start" && evtType !== "text_end") {
        return;
    }
    const delta = typeof assistantRecord?.delta === "string" ? assistantRecord.delta : "";
    const content = typeof assistantRecord?.content === "string" ? assistantRecord.content : "";
    (0, pi_embedded_subscribe_raw_stream_js_1.appendRawStream)({
        ts: Date.now(),
        event: "assistant_text_stream",
        runId: ctx.params.runId,
        sessionId: ctx.params.session.id,
        evtType,
        delta,
        content,
    });
    const chunk = resolveAssistantTextChunk({
        evtType,
        delta,
        content,
        accumulatedText: ctx.state.deltaBuffer,
    });
    const partialAssistant = assistantRecord?.partial && typeof assistantRecord.partial === "object"
        ? assistantRecord.partial
        : msg;
    const deliveryPhase = (0, chat_message_content_js_1.resolveAssistantMessagePhase)(partialAssistant);
    const streamItemId = resolveAssistantStreamItemId({
        contentIndex: assistantRecord?.contentIndex,
        message: partialAssistant,
    });
    if (deliveryPhase && streamItemId) {
        const previousStreamItemId = ctx.state.lastAssistantStreamItemId;
        if (previousStreamItemId && previousStreamItemId !== streamItemId) {
            void ctx.flushBlockReplyBuffer({ assistantMessageIndex: ctx.state.assistantMessageIndex });
            ctx.resetAssistantMessageState(ctx.state.assistantTexts.length);
            void ctx.params.onAssistantMessageStart?.();
        }
        ctx.state.lastAssistantStreamItemId = streamItemId;
    }
    if (deliveryPhase === "commentary") {
        return;
    }
    const phaseAwareVisibleText = coerceText((0, pi_embedded_utils_js_1.extractAssistantVisibleText)(partialAssistant)).trim();
    const shouldUsePhaseAwareBlockReply = Boolean(deliveryPhase);
    if (chunk) {
        ctx.state.deltaBuffer += chunk;
        if (!shouldUsePhaseAwareBlockReply) {
            appendBlockReplyChunk(ctx, chunk);
        }
    }
    if (ctx.state.streamReasoning) {
        // Handle partial <think> tags: stream whatever reasoning is visible so far.
        ctx.emitReasoningStream((0, pi_embedded_utils_js_1.extractThinkingFromTaggedStream)(ctx.state.deltaBuffer));
    }
    const next = phaseAwareVisibleText ||
        (deliveryPhase === "final_answer"
            ? ""
            : ctx
                .stripBlockTags(ctx.state.deltaBuffer, {
                thinking: false,
                final: false,
                inlineCode: (0, code_spans_js_1.createInlineCodeState)(),
            })
                .trim());
    if (next) {
        const wasThinking = ctx.state.partialBlockState.thinking;
        const visibleDelta = chunk ? ctx.stripBlockTags(chunk, ctx.state.partialBlockState) : "";
        if (!wasThinking && ctx.state.partialBlockState.thinking) {
            openReasoningStream(ctx);
        }
        // Detect when thinking block ends (</think> tag processed)
        if (wasThinking && !ctx.state.partialBlockState.thinking) {
            emitReasoningEnd(ctx);
        }
        const parsedDelta = visibleDelta ? ctx.consumePartialReplyDirectives(visibleDelta) : null;
        const parsedFull = (0, reply_directives_js_1.parseReplyDirectives)(stripTrailingDirective(next));
        const cleanedText = parsedFull.text;
        const { mediaUrls, hasMedia } = (0, reply_payload_1.resolveSendableOutboundReplyParts)(parsedDelta ?? {});
        const hasAudio = Boolean(parsedDelta?.audioAsVoice);
        const previousCleaned = ctx.state.lastStreamedAssistantCleaned ?? "";
        let shouldEmit = false;
        let deltaText = "";
        let replace = false;
        if (!hasAssistantVisibleReply({ text: cleanedText, mediaUrls, audioAsVoice: hasAudio })) {
            shouldEmit = false;
        }
        else {
            replace = Boolean(previousCleaned && !cleanedText.startsWith(previousCleaned));
            deltaText = replace ? "" : cleanedText.slice(previousCleaned.length);
            shouldEmit = replace
                ? cleanedText !== previousCleaned || hasMedia || hasAudio
                : Boolean(deltaText || hasMedia || hasAudio);
        }
        if (shouldUsePhaseAwareBlockReply) {
            if (replace) {
                ctx.state.blockBuffer = "";
                ctx.blockChunker?.reset();
            }
            const blockReplyChunk = replace ? cleanedText : deltaText;
            if (blockReplyChunk) {
                appendBlockReplyChunk(ctx, blockReplyChunk);
            }
            if (evtType === "text_end" && !ctx.state.lastBlockReplyText && cleanedText) {
                replaceBlockReplyBuffer(ctx, cleanedText);
            }
        }
        ctx.state.lastStreamedAssistant = next;
        ctx.state.lastStreamedAssistantCleaned = cleanedText;
        if (ctx.params.silentExpected || suppressDeterministicApprovalOutput) {
            shouldEmit = false;
        }
        if (shouldEmit) {
            const data = buildAssistantStreamData({
                text: cleanedText,
                delta: deltaText,
                replace,
                mediaUrls,
                phase: assistantPhase,
            });
            (0, agent_events_js_1.emitAgentEvent)({
                runId: ctx.params.runId,
                stream: "assistant",
                data,
            });
            void ctx.params.onAgentEvent?.({
                stream: "assistant",
                data,
            });
            ctx.state.emittedAssistantUpdate = true;
            if (ctx.params.onPartialReply && ctx.state.shouldEmitPartialReplies) {
                void ctx.params.onPartialReply(data);
            }
        }
    }
    if (!ctx.params.silentExpected &&
        !suppressDeterministicApprovalOutput &&
        ctx.params.onBlockReply &&
        ctx.blockChunking &&
        ctx.state.blockReplyBreak === "text_end") {
        ctx.blockChunker?.drain({ force: false, emit: ctx.emitBlockChunk });
    }
    if (!ctx.params.silentExpected &&
        !suppressDeterministicApprovalOutput &&
        evtType === "text_end" &&
        ctx.state.blockReplyBreak === "text_end") {
        const assistantMessageIndex = ctx.state.assistantMessageIndex;
        void Promise.resolve()
            .then(() => ctx.flushBlockReplyBuffer({ assistantMessageIndex }))
            .catch((err) => {
            ctx.log.debug(`text_end block reply flush failed: ${String(err)}`);
        });
    }
}
function handleMessageEnd(ctx, evt) {
    const msg = evt.message;
    if (msg?.role !== "assistant" || isTranscriptOnlyOpenClawAssistantMessage(msg)) {
        return;
    }
    const assistantMessage = msg;
    const assistantPhase = (0, chat_message_content_js_1.resolveAssistantMessagePhase)(assistantMessage);
    const suppressVisibleAssistantOutput = shouldSuppressAssistantVisibleOutput(assistantMessage);
    const suppressDeterministicApprovalOutput = shouldSuppressDeterministicApprovalOutput(ctx.state);
    ctx.noteLastAssistant(assistantMessage);
    ctx.recordAssistantUsage(assistantMessage.usage);
    if (suppressVisibleAssistantOutput) {
        return;
    }
    (0, pi_embedded_utils_js_1.promoteThinkingTagsToBlocks)(assistantMessage);
    const rawText = coerceText((0, pi_embedded_utils_js_1.extractAssistantText)(assistantMessage));
    const rawVisibleText = coerceText((0, pi_embedded_utils_js_1.extractAssistantVisibleText)(assistantMessage));
    (0, pi_embedded_subscribe_raw_stream_js_1.appendRawStream)({
        ts: Date.now(),
        event: "assistant_message_end",
        runId: ctx.params.runId,
        sessionId: ctx.params.session.id,
        rawText,
        rawThinking: (0, pi_embedded_utils_js_1.extractAssistantThinking)(assistantMessage),
    });
    const text = resolveSilentReplyFallbackText({
        text: ctx.stripBlockTags(rawVisibleText, { thinking: false, final: false }),
        messagingToolSentTexts: ctx.state.messagingToolSentTexts,
    });
    const rawThinking = ctx.state.includeReasoning || ctx.state.streamReasoning
        ? (0, pi_embedded_utils_js_1.extractAssistantThinking)(assistantMessage) || (0, pi_embedded_utils_js_1.extractThinkingFromTaggedText)(rawText)
        : "";
    const formattedReasoning = rawThinking ? (0, pi_embedded_utils_js_1.formatReasoningMessage)(rawThinking) : "";
    const trimmedText = text.trim();
    const parsedText = trimmedText ? (0, reply_directives_js_1.parseReplyDirectives)(stripTrailingDirective(trimmedText)) : null;
    let cleanedText = parsedText?.text ?? "";
    let { mediaUrls, hasMedia } = (0, reply_payload_1.resolveSendableOutboundReplyParts)(parsedText ?? {});
    const finalizeMessageEnd = () => {
        ctx.state.deltaBuffer = "";
        ctx.state.blockBuffer = "";
        ctx.blockChunker?.reset();
        ctx.state.blockState.thinking = false;
        ctx.state.blockState.final = false;
        ctx.state.blockState.inlineCode = (0, code_spans_js_1.createInlineCodeState)();
        ctx.state.lastStreamedAssistant = undefined;
        ctx.state.lastStreamedAssistantCleaned = undefined;
        ctx.state.reasoningStreamOpen = false;
    };
    const previousStreamedText = ctx.state.lastStreamedAssistantCleaned ?? "";
    const shouldReplaceFinalStream = Boolean(previousStreamedText && cleanedText && !cleanedText.startsWith(previousStreamedText));
    const didTextChangeWithinCurrentMessage = Boolean(previousStreamedText && cleanedText !== previousStreamedText);
    const finalStreamDelta = shouldReplaceFinalStream
        ? ""
        : cleanedText.slice(previousStreamedText.length);
    if (!ctx.params.silentExpected &&
        !suppressDeterministicApprovalOutput &&
        (cleanedText || hasMedia) &&
        (!ctx.state.emittedAssistantUpdate ||
            shouldReplaceFinalStream ||
            didTextChangeWithinCurrentMessage ||
            hasMedia)) {
        const data = buildAssistantStreamData({
            text: cleanedText,
            delta: finalStreamDelta,
            replace: shouldReplaceFinalStream,
            mediaUrls,
            phase: assistantPhase,
        });
        (0, agent_events_js_1.emitAgentEvent)({
            runId: ctx.params.runId,
            stream: "assistant",
            data,
        });
        void ctx.params.onAgentEvent?.({
            stream: "assistant",
            data,
        });
        ctx.state.emittedAssistantUpdate = true;
        ctx.state.lastStreamedAssistantCleaned = cleanedText;
    }
    const silentExpectedWithoutSentinel = ctx.params.silentExpected && !(0, tokens_js_1.isSilentReplyText)(trimmedText, tokens_js_1.SILENT_REPLY_TOKEN);
    const finalAssistantText = silentExpectedWithoutSentinel ? "" : text;
    const addedDuringMessage = ctx.state.assistantTexts.length > ctx.state.assistantTextBaseline;
    const chunkerHasBuffered = ctx.blockChunker?.hasBuffered() ?? false;
    ctx.finalizeAssistantTexts({
        text: finalAssistantText,
        addedDuringMessage,
        chunkerHasBuffered,
    });
    const onBlockReply = ctx.params.onBlockReply;
    const shouldEmitReasoning = Boolean(!ctx.params.silentExpected &&
        !suppressDeterministicApprovalOutput &&
        ctx.state.includeReasoning &&
        formattedReasoning &&
        onBlockReply &&
        formattedReasoning !== ctx.state.lastReasoningSent);
    const shouldEmitReasoningBeforeAnswer = shouldEmitReasoning && ctx.state.blockReplyBreak === "message_end" && !addedDuringMessage;
    const maybeEmitReasoning = () => {
        if (!shouldEmitReasoning || !formattedReasoning) {
            return;
        }
        ctx.state.lastReasoningSent = formattedReasoning;
        ctx.emitBlockReply({ text: formattedReasoning, isReasoning: true });
    };
    if (shouldEmitReasoningBeforeAnswer) {
        maybeEmitReasoning();
    }
    const emitSplitResultAsBlockReply = (splitResult) => {
        if (!splitResult || !onBlockReply) {
            return;
        }
        const { text: cleanedText, mediaUrls, audioAsVoice, replyToId, replyToTag, replyToCurrent, } = splitResult;
        // Emit if there's content OR audioAsVoice flag (to propagate the flag).
        if (hasAssistantVisibleReply({ text: cleanedText, mediaUrls, audioAsVoice })) {
            ctx.emitBlockReply({
                text: cleanedText,
                mediaUrls: mediaUrls?.length ? mediaUrls : undefined,
                audioAsVoice,
                replyToId,
                replyToTag,
                replyToCurrent,
            });
        }
    };
    const hasBufferedBlockReply = ctx.blockChunker
        ? ctx.blockChunker.hasBuffered()
        : ctx.state.blockBuffer.length > 0;
    if (!ctx.params.silentExpected &&
        !suppressDeterministicApprovalOutput &&
        text &&
        onBlockReply &&
        (ctx.state.blockReplyBreak === "message_end" ||
            hasBufferedBlockReply ||
            text !== ctx.state.lastBlockReplyText)) {
        if (hasBufferedBlockReply && ctx.blockChunker?.hasBuffered()) {
            ctx.blockChunker.drain({ force: true, emit: ctx.emitBlockChunk });
            ctx.blockChunker.reset();
        }
        else if (text !== ctx.state.lastBlockReplyText) {
            // Guard: for text_end channels, if text_end already delivered content
            // (lastBlockReplyText is set), skip this safety send. The text comparison
            // here uses a different stripping pipeline (stripBlockTags with reset state)
            // than emitBlockChunk (stripBlockTags with running blockState +
            // stripDowngradedToolCallText), which can false-positive. When text_end
            // didn't deliver (e.g. commentary suppressed, provider skipped text_end),
            // lastBlockReplyText is still null and message_end must deliver.
            if (ctx.state.blockReplyBreak === "text_end" && ctx.state.lastBlockReplyText != null) {
                ctx.log.debug(`Skipping message_end safety send for text_end channel - content already delivered via text_end`);
            }
            else {
                // Check for duplicates before emitting (same logic as emitBlockChunk).
                const normalizedText = (0, pi_embedded_helpers_js_1.normalizeTextForComparison)(text);
                if ((0, pi_embedded_helpers_js_1.isMessagingToolDuplicateNormalized)(normalizedText, ctx.state.messagingToolSentTextsNormalized)) {
                    ctx.log.debug(`Skipping message_end block reply - already sent via messaging tool: ${text.slice(0, 50)}...`);
                }
                else {
                    ctx.state.lastBlockReplyText = text;
                    emitSplitResultAsBlockReply(ctx.consumeReplyDirectives(text, { final: true }));
                }
            }
        }
    }
    if (!shouldEmitReasoningBeforeAnswer) {
        maybeEmitReasoning();
    }
    if (!ctx.params.silentExpected && ctx.state.streamReasoning && rawThinking) {
        ctx.emitReasoningStream(rawThinking);
    }
    if (!ctx.params.silentExpected && ctx.state.blockReplyBreak === "text_end" && onBlockReply) {
        emitSplitResultAsBlockReply(ctx.consumeReplyDirectives("", { final: true }));
    }
    if (!ctx.params.silentExpected &&
        ctx.state.blockReplyBreak === "message_end" &&
        ctx.params.onBlockReplyFlush) {
        const flushBlockReplyBufferResult = ctx.flushBlockReplyBuffer();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(flushBlockReplyBufferResult)) {
            return flushBlockReplyBufferResult
                .then(() => {
                const onBlockReplyFlushResult = ctx.params.onBlockReplyFlush?.();
                if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(onBlockReplyFlushResult)) {
                    return onBlockReplyFlushResult;
                }
                return undefined;
            })
                .finally(() => {
                finalizeMessageEnd();
            });
        }
        const onBlockReplyFlushResult = ctx.params.onBlockReplyFlush();
        if ((0, pi_embedded_subscribe_promise_js_1.isPromiseLike)(onBlockReplyFlushResult)) {
            return onBlockReplyFlushResult.finally(() => {
                finalizeMessageEnd();
            });
        }
    }
    finalizeMessageEnd();
    return undefined;
}
