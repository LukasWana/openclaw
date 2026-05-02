"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREEMPTIVE_OVERFLOW_ERROR_TEXT = void 0;
exports.estimatePrePromptTokens = estimatePrePromptTokens;
exports.shouldPreemptivelyCompactBeforePrompt = shouldPreemptivelyCompactBeforePrompt;
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const compaction_js_1 = require("../../compaction.js");
const pi_compaction_constants_js_1 = require("../../pi-compaction-constants.js");
const tool_result_truncation_js_1 = require("../tool-result-truncation.js");
exports.PREEMPTIVE_OVERFLOW_ERROR_TEXT = "Context overflow: prompt too large for the model (precheck).";
const ESTIMATED_CHARS_PER_TOKEN = 4;
const TRUNCATION_ROUTE_BUFFER_TOKENS = 512;
function estimatePrePromptTokens(params) {
    const { messages, systemPrompt, prompt } = params;
    const syntheticMessages = [];
    if (typeof systemPrompt === "string" && systemPrompt.trim().length > 0) {
        syntheticMessages.push({
            role: "system",
            content: systemPrompt,
            timestamp: 0,
        });
    }
    syntheticMessages.push({ role: "user", content: prompt, timestamp: 0 });
    const estimated = (0, compaction_js_1.estimateMessagesTokens)(messages) +
        syntheticMessages.reduce((sum, message) => sum + (0, pi_coding_agent_1.estimateTokens)(message), 0);
    return Math.max(0, Math.ceil(estimated * compaction_js_1.SAFETY_MARGIN));
}
function shouldPreemptivelyCompactBeforePrompt(params) {
    const estimatedPromptTokens = estimatePrePromptTokens(params);
    const contextTokenBudget = Math.max(1, Math.floor(params.contextTokenBudget));
    const requestedReserveTokens = Math.max(0, Math.floor(params.reserveTokens));
    const minPromptBudget = Math.min(pi_compaction_constants_js_1.MIN_PROMPT_BUDGET_TOKENS, Math.max(1, Math.floor(contextTokenBudget * pi_compaction_constants_js_1.MIN_PROMPT_BUDGET_RATIO)));
    const effectiveReserveTokens = Math.min(requestedReserveTokens, Math.max(0, contextTokenBudget - minPromptBudget));
    const promptBudgetBeforeReserve = Math.max(1, contextTokenBudget - effectiveReserveTokens);
    const overflowTokens = Math.max(0, estimatedPromptTokens - promptBudgetBeforeReserve);
    const toolResultPotential = (0, tool_result_truncation_js_1.estimateToolResultReductionPotential)({
        messages: params.messages,
        contextWindowTokens: params.contextTokenBudget,
        maxCharsOverride: params.toolResultMaxChars,
    });
    const overflowChars = overflowTokens * ESTIMATED_CHARS_PER_TOKEN;
    const truncationBufferChars = TRUNCATION_ROUTE_BUFFER_TOKENS * ESTIMATED_CHARS_PER_TOKEN;
    const truncateOnlyThresholdChars = Math.max(overflowChars + truncationBufferChars, Math.ceil(overflowChars * 1.5));
    const toolResultReducibleChars = toolResultPotential.maxReducibleChars;
    let route = "fits";
    if (overflowTokens > 0) {
        if (toolResultReducibleChars <= 0) {
            route = "compact_only";
        }
        else if (toolResultReducibleChars >= truncateOnlyThresholdChars) {
            route = "truncate_tool_results_only";
        }
        else {
            route = "compact_then_truncate";
        }
    }
    return {
        route,
        shouldCompact: route === "compact_only" || route === "compact_then_truncate",
        estimatedPromptTokens,
        promptBudgetBeforeReserve,
        overflowTokens,
        toolResultReducibleChars,
        effectiveReserveTokens,
    };
}
