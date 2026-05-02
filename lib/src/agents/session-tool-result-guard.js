"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRawSessionAppendMessage = void 0;
exports.installSessionToolResultGuard = installSessionToolResultGuard;
const transcript_events_js_1 = require("../sessions/transcript-events.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tool_result_context_guard_js_1 = require("./pi-embedded-runner/tool-result-context-guard.js");
const tool_result_truncation_js_1 = require("./pi-embedded-runner/tool-result-truncation.js");
const session_raw_append_message_js_1 = require("./session-raw-append-message.js");
Object.defineProperty(exports, "getRawSessionAppendMessage", { enumerable: true, get: function () { return session_raw_append_message_js_1.getRawSessionAppendMessage; } });
const session_tool_result_state_js_1 = require("./session-tool-result-state.js");
const session_transcript_repair_js_1 = require("./session-transcript-repair.js");
const tool_call_id_js_1 = require("./tool-call-id.js");
/**
 * Truncate oversized text content blocks in a tool result message.
 * Returns the original message if under the limit, or a new message with
 * truncated text blocks otherwise.
 */
function capToolResultSize(msg, maxChars) {
    if (msg.role !== "toolResult") {
        return msg;
    }
    return (0, tool_result_truncation_js_1.truncateToolResultMessage)(msg, maxChars, {
        suffix: (truncatedChars) => (0, tool_result_context_guard_js_1.formatContextLimitTruncationNotice)(truncatedChars),
        minKeepChars: 2000,
    });
}
function resolveMaxToolResultChars(opts) {
    return Math.max(1, opts?.maxToolResultChars ?? tool_result_truncation_js_1.DEFAULT_MAX_LIVE_TOOL_RESULT_CHARS);
}
function normalizePersistedToolResultName(message, fallbackName) {
    if (message.role !== "toolResult") {
        return message;
    }
    const toolResult = message;
    const rawToolName = toolResult.toolName;
    const normalizedToolName = (0, string_coerce_js_1.normalizeOptionalString)(rawToolName);
    if (normalizedToolName) {
        if (rawToolName === normalizedToolName) {
            return toolResult;
        }
        return { ...toolResult, toolName: normalizedToolName };
    }
    const normalizedFallback = (0, string_coerce_js_1.normalizeOptionalString)(fallbackName);
    if (normalizedFallback) {
        return { ...toolResult, toolName: normalizedFallback };
    }
    if (typeof rawToolName === "string") {
        return { ...toolResult, toolName: "unknown" };
    }
    return toolResult;
}
function installSessionToolResultGuard(sessionManager, opts) {
    const originalAppend = (0, session_raw_append_message_js_1.getRawSessionAppendMessage)(sessionManager);
    (0, session_raw_append_message_js_1.setRawSessionAppendMessage)(sessionManager, originalAppend);
    const pendingState = (0, session_tool_result_state_js_1.createPendingToolCallState)();
    const persistMessage = (message) => {
        const transformer = opts?.transformMessageForPersistence;
        return transformer ? transformer(message) : message;
    };
    const persistToolResult = (message, meta) => {
        const transformer = opts?.transformToolResultForPersistence;
        return transformer ? transformer(message, meta) : message;
    };
    const allowSyntheticToolResults = opts?.allowSyntheticToolResults ?? true;
    const beforeWrite = opts?.beforeMessageWriteHook;
    const maxToolResultChars = resolveMaxToolResultChars(opts);
    /**
     * Run the before_message_write hook. Returns the (possibly modified) message,
     * or null if the message should be blocked.
     */
    const applyBeforeWriteHook = (msg) => {
        if (!beforeWrite) {
            return msg;
        }
        const result = beforeWrite({ message: msg });
        if (result?.block) {
            return null;
        }
        if (result?.message) {
            return result.message;
        }
        return msg;
    };
    const flushPendingToolResults = () => {
        if (pendingState.size() === 0) {
            return;
        }
        if (allowSyntheticToolResults) {
            for (const [id, name] of pendingState.entries()) {
                const synthetic = (0, session_transcript_repair_js_1.makeMissingToolResult)({ toolCallId: id, toolName: name });
                const flushed = applyBeforeWriteHook(persistToolResult(persistMessage(synthetic), {
                    toolCallId: id,
                    toolName: name,
                    isSynthetic: true,
                }));
                if (flushed) {
                    originalAppend(capToolResultSize(flushed, maxToolResultChars));
                }
            }
        }
        pendingState.clear();
    };
    const clearPendingToolResults = () => {
        pendingState.clear();
    };
    const guardedAppend = (message) => {
        let nextMessage = message;
        const role = message.role;
        if (role === "assistant") {
            const sanitized = (0, session_transcript_repair_js_1.sanitizeToolCallInputs)([message], {
                allowedToolNames: opts?.allowedToolNames,
            });
            if (sanitized.length === 0) {
                if (pendingState.shouldFlushForSanitizedDrop()) {
                    flushPendingToolResults();
                }
                return undefined;
            }
            nextMessage = sanitized[0];
        }
        const nextRole = nextMessage.role;
        if (nextRole === "toolResult") {
            const id = (0, tool_call_id_js_1.extractToolResultId)(nextMessage);
            const toolName = id ? pendingState.getToolName(id) : undefined;
            if (id) {
                pendingState.delete(id);
            }
            const normalizedToolResult = normalizePersistedToolResultName(nextMessage, toolName);
            // Apply hard size cap before persistence to prevent oversized tool results
            // from consuming the entire context window on subsequent LLM calls.
            const capped = capToolResultSize(persistMessage(normalizedToolResult), maxToolResultChars);
            const persisted = applyBeforeWriteHook(persistToolResult(capped, {
                toolCallId: id ?? undefined,
                toolName,
                isSynthetic: false,
            }));
            if (!persisted) {
                return undefined;
            }
            return originalAppend(capToolResultSize(persisted, maxToolResultChars));
        }
        // Skip tool call extraction for aborted/errored assistant messages.
        // When stopReason is "error" or "aborted", the tool_use blocks may be incomplete
        // and should not have synthetic tool_results created. Creating synthetic results
        // for incomplete tool calls causes API 400 errors:
        // "unexpected tool_use_id found in tool_result blocks"
        // This matches the behavior in repairToolUseResultPairing (session-transcript-repair.ts)
        const stopReason = nextMessage.stopReason;
        const toolCalls = nextRole === "assistant" && stopReason !== "aborted" && stopReason !== "error"
            ? (0, tool_call_id_js_1.extractToolCallsFromAssistant)(nextMessage)
            : [];
        // Always clear pending tool call state before appending non-tool-result messages.
        // flushPendingToolResults() only inserts synthetic results when allowSyntheticToolResults
        // is true; it always clears the pending map. Without this, providers that disable
        // synthetic results (e.g. OpenAI) accumulate stale pending state when a user message
        // interrupts in-flight tool calls, leaving orphaned tool_use blocks in the transcript
        // that cause API 400 errors on subsequent requests.
        if (pendingState.shouldFlushBeforeNonToolResult(nextRole, toolCalls.length)) {
            flushPendingToolResults();
        }
        // If new tool calls arrive while older ones are pending, flush the old ones first.
        if (pendingState.shouldFlushBeforeNewToolCalls(toolCalls.length)) {
            flushPendingToolResults();
        }
        const finalMessage = applyBeforeWriteHook(persistMessage(nextMessage));
        if (!finalMessage) {
            return undefined;
        }
        const result = originalAppend(finalMessage);
        const sessionFile = sessionManager.getSessionFile?.();
        if (sessionFile) {
            (0, transcript_events_js_1.emitSessionTranscriptUpdate)({
                sessionFile,
                sessionKey: opts?.sessionKey,
                message: finalMessage,
                messageId: typeof result === "string" ? result : undefined,
            });
        }
        if (toolCalls.length > 0) {
            pendingState.trackToolCalls(toolCalls);
        }
        return result;
    };
    // Monkey-patch appendMessage with our guarded version.
    sessionManager.appendMessage = guardedAppend;
    return {
        flushPendingToolResults,
        clearPendingToolResults,
        getPendingIds: pendingState.getPendingIds,
    };
}
