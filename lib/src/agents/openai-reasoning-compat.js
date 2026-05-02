"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenAIReasoningEffortMap = resolveOpenAIReasoningEffortMap;
exports.mapOpenAIReasoningEffortForModel = mapOpenAIReasoningEffortForModel;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const OPENAI_MEDIUM_ONLY_REASONING_MODEL_IDS = new Set(["gpt-5.1-codex-mini", "gpt-5.4-mini"]);
function readCompatReasoningEffortMap(compat) {
    if (!compat || typeof compat !== "object") {
        return {};
    }
    const rawMap = compat.reasoningEffortMap;
    if (!rawMap || typeof rawMap !== "object") {
        return {};
    }
    return Object.fromEntries(Object.entries(rawMap).filter((entry) => typeof entry[0] === "string" && typeof entry[1] === "string"));
}
function resolveOpenAIReasoningEffortMap(model, fallbackMap = {}) {
    const provider = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model.provider ?? "");
    const id = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model.id ?? "");
    const builtinMap = (provider === "openai" || provider === "openai-codex") &&
        OPENAI_MEDIUM_ONLY_REASONING_MODEL_IDS.has(id)
        ? { minimal: "medium", low: "medium" }
        : {};
    return {
        ...fallbackMap,
        ...builtinMap,
        ...readCompatReasoningEffortMap(model.compat),
    };
}
function mapOpenAIReasoningEffortForModel(params) {
    const { effort } = params;
    if (effort === undefined || effort === "none") {
        return effort;
    }
    const reasoningEffortMap = resolveOpenAIReasoningEffortMap(params.model, params.fallbackMap);
    return reasoningEffortMap[effort] ?? effort;
}
