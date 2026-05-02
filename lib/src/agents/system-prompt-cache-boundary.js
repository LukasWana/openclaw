"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYSTEM_PROMPT_CACHE_BOUNDARY = void 0;
exports.stripSystemPromptCacheBoundary = stripSystemPromptCacheBoundary;
exports.splitSystemPromptCacheBoundary = splitSystemPromptCacheBoundary;
exports.prependSystemPromptAdditionAfterCacheBoundary = prependSystemPromptAdditionAfterCacheBoundary;
const prompt_cache_stability_js_1 = require("./prompt-cache-stability.js");
exports.SYSTEM_PROMPT_CACHE_BOUNDARY = "\n<!-- OPENCLAW_CACHE_BOUNDARY -->\n";
function stripSystemPromptCacheBoundary(text) {
    return text.replaceAll(exports.SYSTEM_PROMPT_CACHE_BOUNDARY, "\n");
}
function splitSystemPromptCacheBoundary(text) {
    const boundaryIndex = text.indexOf(exports.SYSTEM_PROMPT_CACHE_BOUNDARY);
    if (boundaryIndex === -1) {
        return undefined;
    }
    return {
        stablePrefix: text.slice(0, boundaryIndex).trimEnd(),
        dynamicSuffix: text.slice(boundaryIndex + exports.SYSTEM_PROMPT_CACHE_BOUNDARY.length).trimStart(),
    };
}
function prependSystemPromptAdditionAfterCacheBoundary(params) {
    const systemPromptAddition = typeof params.systemPromptAddition === "string"
        ? (0, prompt_cache_stability_js_1.normalizeStructuredPromptSection)(params.systemPromptAddition)
        : "";
    if (!systemPromptAddition) {
        return params.systemPrompt;
    }
    const split = splitSystemPromptCacheBoundary(params.systemPrompt);
    if (!split) {
        return `${systemPromptAddition}\n\n${params.systemPrompt}`;
    }
    const dynamicSuffix = split.dynamicSuffix
        ? (0, prompt_cache_stability_js_1.normalizeStructuredPromptSection)(split.dynamicSuffix)
        : "";
    if (!dynamicSuffix) {
        return `${split.stablePrefix}${exports.SYSTEM_PROMPT_CACHE_BOUNDARY}${systemPromptAddition}`;
    }
    return `${split.stablePrefix}${exports.SYSTEM_PROMPT_CACHE_BOUNDARY}${systemPromptAddition}\n\n${dynamicSuffix}`;
}
