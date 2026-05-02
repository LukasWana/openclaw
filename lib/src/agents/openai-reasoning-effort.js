"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeOpenAIReasoningEffort = normalizeOpenAIReasoningEffort;
function normalizeOpenAIReasoningEffort(effort) {
    return effort === "minimal" ? "low" : effort;
}
