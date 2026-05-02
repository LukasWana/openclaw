"use strict";
/**
 * Compaction instruction utilities.
 *
 * Provides default language-preservation instructions and a precedence-based
 * resolver for customInstructions used during context compaction summaries.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_COMPACTION_INSTRUCTIONS = void 0;
exports.resolveCompactionInstructions = resolveCompactionInstructions;
exports.composeSplitTurnInstructions = composeSplitTurnInstructions;
/**
 * Default instructions injected into every safeguard-mode compaction summary.
 * Preserves conversation language and persona while keeping the SDK's required
 * summary structure intact.
 */
exports.DEFAULT_COMPACTION_INSTRUCTIONS = "Write the summary body in the primary language used in the conversation.\n" +
    "Focus on factual content: what was discussed, decisions made, and current state.\n" +
    "Keep the required summary structure and section headers unchanged.\n" +
    "Do not translate or alter code, file paths, identifiers, or error messages.";
/**
 * Upper bound on custom instruction length to prevent prompt bloat.
 * ~800 chars ≈ ~200 tokens — keeps summarization quality stable.
 */
const MAX_INSTRUCTION_LENGTH = 800;
function truncateUnicodeSafe(s, maxCodePoints) {
    const chars = Array.from(s);
    if (chars.length <= maxCodePoints) {
        return s;
    }
    return chars.slice(0, maxCodePoints).join("");
}
function normalize(s) {
    if (s == null) {
        return undefined;
    }
    const trimmed = s.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
/**
 * Resolve compaction instructions with precedence:
 *   event (SDK) → runtime (config) → DEFAULT constant.
 *
 * Each input is normalized first (trim + empty→undefined) so that blank
 * strings don't short-circuit the fallback chain.
 */
function resolveCompactionInstructions(eventInstructions, runtimeInstructions) {
    const resolved = normalize(eventInstructions) ??
        normalize(runtimeInstructions) ??
        exports.DEFAULT_COMPACTION_INSTRUCTIONS;
    return truncateUnicodeSafe(resolved, MAX_INSTRUCTION_LENGTH);
}
/**
 * Compose split-turn instructions by combining the SDK's turn-prefix
 * instructions with the resolved compaction instructions.
 */
function composeSplitTurnInstructions(turnPrefixInstructions, resolvedInstructions) {
    return [turnPrefixInstructions, "Additional requirements:", resolvedInstructions].join("\n\n");
}
