"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ATTEMPT_CACHE_TTL_CUSTOM_TYPE = void 0;
exports.composeSystemPromptWithHookContext = composeSystemPromptWithHookContext;
exports.resolveAttemptSpawnWorkspaceDir = resolveAttemptSpawnWorkspaceDir;
exports.shouldUseOpenAIWebSocketTransport = shouldUseOpenAIWebSocketTransport;
exports.shouldAppendAttemptCacheTtl = shouldAppendAttemptCacheTtl;
exports.appendAttemptCacheTtlIfNeeded = appendAttemptCacheTtlIfNeeded;
exports.shouldPersistCompletedBootstrapTurn = shouldPersistCompletedBootstrapTurn;
const join_segments_js_1 = require("../../../shared/text/join-segments.js");
const prompt_cache_stability_js_1 = require("../../prompt-cache-stability.js");
exports.ATTEMPT_CACHE_TTL_CUSTOM_TYPE = "openclaw.cache-ttl";
function composeSystemPromptWithHookContext(params) {
    const prependSystem = typeof params.prependSystemContext === "string"
        ? (0, prompt_cache_stability_js_1.normalizeStructuredPromptSection)(params.prependSystemContext)
        : "";
    const appendSystem = typeof params.appendSystemContext === "string"
        ? (0, prompt_cache_stability_js_1.normalizeStructuredPromptSection)(params.appendSystemContext)
        : "";
    if (!prependSystem && !appendSystem) {
        return undefined;
    }
    return (0, join_segments_js_1.joinPresentTextSegments)([prependSystem, params.baseSystemPrompt, appendSystem], {
        trim: true,
    });
}
function resolveAttemptSpawnWorkspaceDir(params) {
    return params.sandbox?.enabled && params.sandbox.workspaceAccess !== "rw"
        ? params.resolvedWorkspace
        : undefined;
}
function shouldUseOpenAIWebSocketTransport(params) {
    // openai-codex normalizes to the ChatGPT backend HTTP path, not the public
    // OpenAI Responses websocket endpoint. Keep it on HTTP until a provider-
    // specific websocket target exists and is verified end-to-end.
    return params.modelApi === "openai-responses" && params.provider === "openai";
}
function shouldAppendAttemptCacheTtl(params) {
    if (params.timedOutDuringCompaction || params.compactionOccurredThisAttempt) {
        return false;
    }
    return (params.config?.agents?.defaults?.contextPruning?.mode === "cache-ttl" &&
        params.isCacheTtlEligibleProvider(params.provider, params.modelId, params.modelApi));
}
function appendAttemptCacheTtlIfNeeded(params) {
    if (!shouldAppendAttemptCacheTtl(params)) {
        return false;
    }
    params.sessionManager.appendCustomEntry?.(exports.ATTEMPT_CACHE_TTL_CUSTOM_TYPE, {
        timestamp: params.now ?? Date.now(),
        provider: params.provider,
        modelId: params.modelId,
    });
    return true;
}
function shouldPersistCompletedBootstrapTurn(params) {
    if (!params.shouldRecordCompletedBootstrapTurn || params.promptError || params.aborted) {
        return false;
    }
    if (params.timedOutDuringCompaction || params.compactionOccurredThisAttempt) {
        return false;
    }
    return true;
}
