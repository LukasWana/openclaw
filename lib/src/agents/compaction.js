"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUMMARIZATION_OVERHEAD_TOKENS = exports.SAFETY_MARGIN = exports.MIN_CHUNK_RATIO = exports.BASE_CHUNK_RATIO = void 0;
exports.buildCompactionSummarizationInstructions = buildCompactionSummarizationInstructions;
exports.estimateMessagesTokens = estimateMessagesTokens;
exports.splitMessagesByTokenShare = splitMessagesByTokenShare;
exports.chunkMessagesByMaxTokens = chunkMessagesByMaxTokens;
exports.computeAdaptiveChunkRatio = computeAdaptiveChunkRatio;
exports.isOversizedForSummary = isOversizedForSummary;
exports.summarizeWithFallback = summarizeWithFallback;
exports.summarizeInStages = summarizeInStages;
exports.pruneHistoryForContextShare = pruneHistoryForContextShare;
exports.resolveContextWindowTokens = resolveContextWindowTokens;
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const errors_js_1 = require("../infra/errors.js");
const retry_js_1 = require("../infra/retry.js");
const unhandled_rejections_js_1 = require("../infra/unhandled-rejections.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const defaults_js_1 = require("./defaults.js");
const failover_error_js_1 = require("./failover-error.js");
const session_transcript_repair_js_1 = require("./session-transcript-repair.js");
const tool_call_id_js_1 = require("./tool-call-id.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("compaction");
exports.BASE_CHUNK_RATIO = 0.4;
exports.MIN_CHUNK_RATIO = 0.15;
exports.SAFETY_MARGIN = 1.2; // 20% buffer for estimateTokens() inaccuracy
const DEFAULT_SUMMARY_FALLBACK = "No prior history.";
const DEFAULT_PARTS = 2;
const MERGE_SUMMARIES_INSTRUCTIONS = [
    "Merge these partial summaries into a single cohesive summary.",
    "",
    "MUST PRESERVE:",
    "- Active tasks and their current status (in-progress, blocked, pending)",
    "- Batch operation progress (e.g., '5/17 items completed')",
    "- The last thing the user requested and what was being done about it",
    "- Decisions made and their rationale",
    "- TODOs, open questions, and constraints",
    "- Any commitments or follow-ups promised",
    "",
    "PRIORITIZE recent context over older history. The agent needs to know",
    "what it was doing, not just what was discussed.",
].join("\n");
const IDENTIFIER_PRESERVATION_INSTRUCTIONS = "Preserve all opaque identifiers exactly as written (no shortening or reconstruction), " +
    "including UUIDs, hashes, IDs, hostnames, IPs, ports, URLs, and file names.";
const generateSummaryCompat = pi_coding_agent_1.generateSummary;
function resolveIdentifierPreservationInstructions(instructions) {
    const policy = instructions?.identifierPolicy ?? "strict";
    if (policy === "off") {
        return undefined;
    }
    if (policy === "custom") {
        const custom = instructions?.identifierInstructions?.trim();
        return custom && custom.length > 0 ? custom : IDENTIFIER_PRESERVATION_INSTRUCTIONS;
    }
    return IDENTIFIER_PRESERVATION_INSTRUCTIONS;
}
function buildCompactionSummarizationInstructions(customInstructions, instructions) {
    const custom = customInstructions?.trim();
    const identifierPreservation = resolveIdentifierPreservationInstructions(instructions);
    if (!identifierPreservation && !custom) {
        return undefined;
    }
    if (!custom) {
        return identifierPreservation;
    }
    if (!identifierPreservation) {
        return `Additional focus:\n${custom}`;
    }
    return `${identifierPreservation}\n\nAdditional focus:\n${custom}`;
}
function estimateMessagesTokens(messages) {
    // SECURITY: toolResult.details can contain untrusted/verbose payloads; never include in LLM-facing compaction.
    const safe = (0, session_transcript_repair_js_1.stripToolResultDetails)(messages);
    return safe.reduce((sum, message) => sum + (0, pi_coding_agent_1.estimateTokens)(message), 0);
}
function estimateCompactionMessageTokens(message) {
    return estimateMessagesTokens([message]);
}
function normalizeParts(parts, messageCount) {
    if (!Number.isFinite(parts) || parts <= 1) {
        return 1;
    }
    return Math.min(Math.max(1, Math.floor(parts)), Math.max(1, messageCount));
}
function splitMessagesByTokenShare(messages, parts = DEFAULT_PARTS) {
    if (messages.length === 0) {
        return [];
    }
    const normalizedParts = normalizeParts(parts, messages.length);
    if (normalizedParts <= 1) {
        return [messages];
    }
    const totalTokens = estimateMessagesTokens(messages);
    const targetTokens = totalTokens / normalizedParts;
    const chunks = [];
    let current = [];
    let currentTokens = 0;
    let pendingToolCallIds = new Set();
    let pendingChunkStartIndex = null;
    const splitCurrentAtPendingBoundary = () => {
        if (pendingChunkStartIndex === null ||
            pendingChunkStartIndex <= 0 ||
            chunks.length >= normalizedParts - 1) {
            return false;
        }
        chunks.push(current.slice(0, pendingChunkStartIndex));
        current = current.slice(pendingChunkStartIndex);
        currentTokens = current.reduce((sum, msg) => sum + estimateCompactionMessageTokens(msg), 0);
        pendingChunkStartIndex = 0;
        return true;
    };
    for (const message of messages) {
        const messageTokens = estimateCompactionMessageTokens(message);
        if (pendingToolCallIds.size === 0 &&
            chunks.length < normalizedParts - 1 &&
            current.length > 0 &&
            currentTokens + messageTokens > targetTokens) {
            chunks.push(current);
            current = [];
            currentTokens = 0;
            pendingChunkStartIndex = null;
        }
        current.push(message);
        currentTokens += messageTokens;
        if (message.role === "assistant") {
            const toolCalls = (0, tool_call_id_js_1.extractToolCallsFromAssistant)(message);
            const stopReason = message.stopReason;
            const keepsPending = stopReason !== "aborted" && stopReason !== "error" && toolCalls.length > 0;
            pendingToolCallIds = keepsPending ? new Set(toolCalls.map((t) => t.id)) : new Set();
            pendingChunkStartIndex = keepsPending ? current.length - 1 : null;
        }
        else if (message.role === "toolResult" && pendingToolCallIds.size > 0) {
            const resultId = (0, tool_call_id_js_1.extractToolResultId)(message);
            if (!resultId) {
                pendingToolCallIds = new Set();
                pendingChunkStartIndex = null;
            }
            else {
                pendingToolCallIds.delete(resultId);
            }
            if (pendingToolCallIds.size === 0 &&
                chunks.length < normalizedParts - 1 &&
                currentTokens > targetTokens) {
                splitCurrentAtPendingBoundary();
                pendingChunkStartIndex = null;
            }
        }
    }
    if (pendingToolCallIds.size > 0 && currentTokens > targetTokens) {
        splitCurrentAtPendingBoundary();
    }
    if (current.length > 0) {
        chunks.push(current);
    }
    return chunks;
}
// Overhead reserved for summarization prompt, system prompt, previous summary,
// and serialization wrappers (<conversation> tags, instructions, etc.).
// generateSummary uses reasoning: "high" which also consumes context budget.
exports.SUMMARIZATION_OVERHEAD_TOKENS = 4096;
function chunkMessagesByMaxTokens(messages, maxTokens) {
    if (messages.length === 0) {
        return [];
    }
    // Apply safety margin to compensate for estimateTokens() underestimation
    // (chars/4 heuristic misses multi-byte chars, special tokens, code tokens, etc.)
    const effectiveMax = Math.max(1, Math.floor(maxTokens / exports.SAFETY_MARGIN));
    const chunks = [];
    let currentChunk = [];
    let currentTokens = 0;
    for (const message of messages) {
        const messageTokens = estimateCompactionMessageTokens(message);
        if (currentChunk.length > 0 && currentTokens + messageTokens > effectiveMax) {
            chunks.push(currentChunk);
            currentChunk = [];
            currentTokens = 0;
        }
        currentChunk.push(message);
        currentTokens += messageTokens;
        if (messageTokens > effectiveMax) {
            // Split oversized messages to avoid unbounded chunk growth.
            chunks.push(currentChunk);
            currentChunk = [];
            currentTokens = 0;
        }
    }
    if (currentChunk.length > 0) {
        chunks.push(currentChunk);
    }
    return chunks;
}
/**
 * Compute adaptive chunk ratio based on average message size.
 * When messages are large, we use smaller chunks to avoid exceeding model limits.
 */
function computeAdaptiveChunkRatio(messages, contextWindow) {
    if (messages.length === 0) {
        return exports.BASE_CHUNK_RATIO;
    }
    const totalTokens = estimateMessagesTokens(messages);
    const avgTokens = totalTokens / messages.length;
    // Apply safety margin to account for estimation inaccuracy
    const safeAvgTokens = avgTokens * exports.SAFETY_MARGIN;
    const avgRatio = safeAvgTokens / contextWindow;
    // If average message is > 10% of context, reduce chunk ratio
    if (avgRatio > 0.1) {
        const reduction = Math.min(avgRatio * 2, exports.BASE_CHUNK_RATIO - exports.MIN_CHUNK_RATIO);
        return Math.max(exports.MIN_CHUNK_RATIO, exports.BASE_CHUNK_RATIO - reduction);
    }
    return exports.BASE_CHUNK_RATIO;
}
/**
 * Check if a single message is too large to summarize.
 * If single message > 50% of context, it can't be summarized safely.
 */
function isOversizedForSummary(msg, contextWindow) {
    const tokens = estimateCompactionMessageTokens(msg) * exports.SAFETY_MARGIN;
    return tokens > contextWindow * 0.5;
}
async function summarizeChunks(params) {
    if (params.messages.length === 0) {
        return params.previousSummary ?? DEFAULT_SUMMARY_FALLBACK;
    }
    // SECURITY: never feed toolResult.details into summarization prompts.
    const safeMessages = (0, session_transcript_repair_js_1.stripToolResultDetails)(params.messages);
    const chunks = chunkMessagesByMaxTokens(safeMessages, params.maxChunkTokens);
    let summary = params.previousSummary;
    const effectiveInstructions = buildCompactionSummarizationInstructions(params.customInstructions, params.summarizationInstructions);
    for (const chunk of chunks) {
        summary = await (0, retry_js_1.retryAsync)(() => generateSummary(chunk, params.model, params.reserveTokens, params.apiKey, params.headers, params.signal, effectiveInstructions, summary), {
            attempts: 3,
            minDelayMs: 500,
            maxDelayMs: 5000,
            jitter: 0.2,
            label: "compaction/generateSummary",
            shouldRetry: (err) => !(0, unhandled_rejections_js_1.isAbortError)(err) && !(0, failover_error_js_1.isTimeoutError)(err),
        });
    }
    return summary ?? DEFAULT_SUMMARY_FALLBACK;
}
function generateSummary(currentMessages, model, reserveTokens, apiKey, headers, signal, customInstructions, previousSummary) {
    if (pi_coding_agent_1.generateSummary.length >= 8) {
        return generateSummaryCompat(currentMessages, model, reserveTokens, apiKey, headers, signal, customInstructions, previousSummary);
    }
    return generateSummaryCompat(currentMessages, model, reserveTokens, apiKey, signal, customInstructions, previousSummary);
}
/**
 * Summarize with progressive fallback for handling oversized messages.
 * If full summarization fails, tries partial summarization excluding oversized messages.
 */
async function summarizeWithFallback(params) {
    const { messages, contextWindow } = params;
    if (messages.length === 0) {
        return params.previousSummary ?? DEFAULT_SUMMARY_FALLBACK;
    }
    // Try full summarization first
    try {
        return await summarizeChunks(params);
    }
    catch (fullError) {
        log.warn(`Full summarization failed: ${(0, errors_js_1.formatErrorMessage)(fullError)}`);
    }
    // Fallback 1: Summarize only small messages, note oversized ones
    const smallMessages = [];
    const oversizedNotes = [];
    for (const msg of messages) {
        if (isOversizedForSummary(msg, contextWindow)) {
            const role = msg.role ?? "message";
            const tokens = estimateCompactionMessageTokens(msg);
            oversizedNotes.push(`[Large ${role} (~${Math.round(tokens / 1000)}K tokens) omitted from summary]`);
        }
        else {
            smallMessages.push(msg);
        }
    }
    // When nothing was oversized, `smallMessages` is the same transcript as the full attempt.
    // Re-summarizing it would duplicate the same failing API work (and duplicate warn logs).
    if (smallMessages.length > 0 && smallMessages.length !== messages.length) {
        try {
            const partialSummary = await summarizeChunks({
                ...params,
                messages: smallMessages,
            });
            const notes = oversizedNotes.length > 0 ? `\n\n${oversizedNotes.join("\n")}` : "";
            return partialSummary + notes;
        }
        catch (partialError) {
            log.warn(`Partial summarization also failed: ${(0, errors_js_1.formatErrorMessage)(partialError)}`);
        }
    }
    // Final fallback: Just note what was there
    return (`Context contained ${messages.length} messages (${oversizedNotes.length} oversized). ` +
        `Summary unavailable due to size limits.`);
}
async function summarizeInStages(params) {
    const { messages } = params;
    if (messages.length === 0) {
        return params.previousSummary ?? DEFAULT_SUMMARY_FALLBACK;
    }
    const minMessagesForSplit = Math.max(2, params.minMessagesForSplit ?? 4);
    const parts = normalizeParts(params.parts ?? DEFAULT_PARTS, messages.length);
    const totalTokens = estimateMessagesTokens(messages);
    if (parts <= 1 || messages.length < minMessagesForSplit || totalTokens <= params.maxChunkTokens) {
        return summarizeWithFallback(params);
    }
    const splits = splitMessagesByTokenShare(messages, parts).filter((chunk) => chunk.length > 0);
    if (splits.length <= 1) {
        return summarizeWithFallback(params);
    }
    const partialSummaries = [];
    for (const chunk of splits) {
        partialSummaries.push(await summarizeWithFallback({
            ...params,
            messages: chunk,
            previousSummary: undefined,
        }));
    }
    if (partialSummaries.length === 1) {
        return partialSummaries[0];
    }
    const summaryMessages = partialSummaries.map((summary) => ({
        role: "user",
        content: summary,
        timestamp: Date.now(),
    }));
    const custom = params.customInstructions?.trim();
    const mergeInstructions = custom
        ? `${MERGE_SUMMARIES_INSTRUCTIONS}\n\n${custom}`
        : MERGE_SUMMARIES_INSTRUCTIONS;
    return summarizeWithFallback({
        ...params,
        messages: summaryMessages,
        customInstructions: mergeInstructions,
    });
}
function pruneHistoryForContextShare(params) {
    const maxHistoryShare = params.maxHistoryShare ?? 0.5;
    const budgetTokens = Math.max(1, Math.floor(params.maxContextTokens * maxHistoryShare));
    let keptMessages = params.messages;
    const allDroppedMessages = [];
    let droppedChunks = 0;
    let droppedMessages = 0;
    let droppedTokens = 0;
    const parts = normalizeParts(params.parts ?? DEFAULT_PARTS, keptMessages.length);
    while (keptMessages.length > 0 && estimateMessagesTokens(keptMessages) > budgetTokens) {
        const chunks = splitMessagesByTokenShare(keptMessages, parts);
        if (chunks.length <= 1) {
            break;
        }
        const [dropped, ...rest] = chunks;
        const flatRest = rest.flat();
        // After dropping a chunk, repair tool_use/tool_result pairing to handle
        // orphaned tool_results (whose tool_use was in the dropped chunk).
        // repairToolUseResultPairing drops orphaned tool_results, preventing
        // "unexpected tool_use_id" errors from Anthropic's API.
        const repairReport = (0, session_transcript_repair_js_1.repairToolUseResultPairing)(flatRest);
        const repairedKept = repairReport.messages;
        // Track orphaned tool_results as dropped (they were in kept but their tool_use was dropped)
        const orphanedCount = repairReport.droppedOrphanCount;
        droppedChunks += 1;
        droppedMessages += dropped.length + orphanedCount;
        droppedTokens += estimateMessagesTokens(dropped);
        // Note: We don't have the actual orphaned messages to add to droppedMessagesList
        // since repairToolUseResultPairing doesn't return them. This is acceptable since
        // the dropped messages are used for summarization, and orphaned tool_results
        // without their tool_use context aren't useful for summarization anyway.
        allDroppedMessages.push(...dropped);
        keptMessages = repairedKept;
    }
    return {
        messages: keptMessages,
        droppedMessagesList: allDroppedMessages,
        droppedChunks,
        droppedMessages,
        droppedTokens,
        keptTokens: estimateMessagesTokens(keptMessages),
        budgetTokens,
    };
}
function resolveContextWindowTokens(model) {
    const effective = model?.contextTokens ?? model?.contextWindow;
    return Math.max(1, Math.floor(effective ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS));
}
