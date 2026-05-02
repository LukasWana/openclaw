"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeZeroUsageSnapshot = makeZeroUsageSnapshot;
exports.hasNonzeroUsage = hasNonzeroUsage;
exports.normalizeUsage = normalizeUsage;
exports.toOpenAiChatCompletionsUsage = toOpenAiChatCompletionsUsage;
exports.derivePromptTokens = derivePromptTokens;
exports.deriveSessionTotalTokens = deriveSessionTotalTokens;
const number_coercion_js_1 = require("../shared/number-coercion.js");
function makeZeroUsageSnapshot() {
    return {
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
}
function hasNonzeroUsage(usage) {
    if (!usage) {
        return false;
    }
    return [usage.input, usage.output, usage.cacheRead, usage.cacheWrite, usage.total].some((v) => typeof v === "number" && Number.isFinite(v) && v > 0);
}
function normalizeUsage(raw) {
    if (!raw) {
        return undefined;
    }
    const cacheRead = (0, number_coercion_js_1.asFiniteNumber)(raw.cacheRead ??
        raw.cache_read ??
        raw.cache_read_input_tokens ??
        raw.cached_tokens ??
        raw.input_tokens_details?.cached_tokens ??
        raw.prompt_tokens_details?.cached_tokens);
    const rawInputValue = raw.input ?? raw.inputTokens ?? raw.input_tokens ?? raw.promptTokens ?? raw.prompt_tokens;
    const usesOpenAIStylePromptTotals = raw.cached_tokens !== undefined ||
        raw.input_tokens_details?.cached_tokens !== undefined ||
        raw.prompt_tokens_details?.cached_tokens !== undefined;
    // Some providers (pi-ai OpenAI-format) pre-subtract cached_tokens from
    // prompt/input totals upstream, while OpenAI-style prompt/input aliases
    // include cached tokens in the reported prompt total. Normalize both cases
    // to uncached input tokens so downstream prompt-token math does not double-
    // count cache reads.
    const rawInput = (0, number_coercion_js_1.asFiniteNumber)(rawInputValue);
    const normalizedInput = rawInput !== undefined && usesOpenAIStylePromptTotals && cacheRead !== undefined
        ? rawInput - cacheRead
        : rawInput;
    const input = normalizedInput !== undefined && normalizedInput < 0 ? 0 : normalizedInput;
    const output = (0, number_coercion_js_1.asFiniteNumber)(raw.output ??
        raw.outputTokens ??
        raw.output_tokens ??
        raw.completionTokens ??
        raw.completion_tokens);
    const cacheWrite = (0, number_coercion_js_1.asFiniteNumber)(raw.cacheWrite ?? raw.cache_write ?? raw.cache_creation_input_tokens);
    const total = (0, number_coercion_js_1.asFiniteNumber)(raw.total ?? raw.totalTokens ?? raw.total_tokens);
    if (input === undefined &&
        output === undefined &&
        cacheRead === undefined &&
        cacheWrite === undefined &&
        total === undefined) {
        return undefined;
    }
    return {
        input,
        output,
        cacheRead,
        cacheWrite,
        total,
    };
}
/**
 * Maps normalized usage to OpenAI Chat Completions `usage` fields.
 *
 * `prompt_tokens` is input + cacheRead (cache write is excluded to match the
 * OpenAI-style breakdown used by the compat endpoint).
 *
 * `total_tokens` is the greater of the component sum and aggregate `total` when
 * present, so a partial breakdown cannot discard a valid upstream total.
 */
function toOpenAiChatCompletionsUsage(usage) {
    const input = usage?.input ?? 0;
    const output = usage?.output ?? 0;
    const cacheRead = usage?.cacheRead ?? 0;
    const promptTokens = Math.max(0, input + cacheRead);
    const completionTokens = Math.max(0, output);
    const componentTotal = promptTokens + completionTokens;
    const aggregateRaw = usage?.total;
    const aggregateTotal = typeof aggregateRaw === "number" && Number.isFinite(aggregateRaw)
        ? Math.max(0, aggregateRaw)
        : undefined;
    const totalTokens = aggregateTotal !== undefined ? Math.max(componentTotal, aggregateTotal) : componentTotal;
    return {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens,
    };
}
function derivePromptTokens(usage) {
    if (!usage) {
        return undefined;
    }
    const input = usage.input ?? 0;
    const cacheRead = usage.cacheRead ?? 0;
    const cacheWrite = usage.cacheWrite ?? 0;
    const sum = input + cacheRead + cacheWrite;
    return sum > 0 ? sum : undefined;
}
function deriveSessionTotalTokens(params) {
    const promptOverride = params.promptTokens;
    const hasPromptOverride = typeof promptOverride === "number" && Number.isFinite(promptOverride) && promptOverride > 0;
    const usage = params.usage;
    if (!usage && !hasPromptOverride) {
        return undefined;
    }
    // NOTE: SessionEntry.totalTokens is used as a prompt/context snapshot.
    // It intentionally excludes completion/output tokens.
    const promptTokens = hasPromptOverride
        ? promptOverride
        : derivePromptTokens({
            input: usage?.input,
            cacheRead: usage?.cacheRead,
            cacheWrite: usage?.cacheWrite,
        });
    if (!(typeof promptTokens === "number") || !Number.isFinite(promptTokens) || promptTokens <= 0) {
        return undefined;
    }
    // Keep this value unclamped; display layers are responsible for capping
    // percentages for terminal output.
    return promptTokens;
}
