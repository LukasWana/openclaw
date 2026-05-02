"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOpenAIWebSocketWarmUpPayload = buildOpenAIWebSocketWarmUpPayload;
exports.buildOpenAIWebSocketResponseCreatePayload = buildOpenAIWebSocketResponseCreatePayload;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const openai_reasoning_compat_js_1 = require("./openai-reasoning-compat.js");
const openai_reasoning_effort_js_1 = require("./openai-reasoning-effort.js");
const openai_stream_wrappers_js_1 = require("./pi-embedded-runner/openai-stream-wrappers.js");
const provider_request_config_js_1 = require("./provider-request-config.js");
const system_prompt_cache_boundary_js_1 = require("./system-prompt-cache-boundary.js");
function buildOpenAIWebSocketWarmUpPayload(params) {
    return {
        type: "response.create",
        generate: false,
        model: params.model,
        input: [],
        ...(params.tools?.length ? { tools: params.tools } : {}),
        ...(params.instructions ? { instructions: params.instructions } : {}),
        ...(params.metadata ? { metadata: params.metadata } : {}),
    };
}
function buildOpenAIWebSocketResponseCreatePayload(params) {
    const extraParams = {};
    const streamOpts = params.options;
    if (streamOpts?.temperature !== undefined) {
        extraParams.temperature = streamOpts.temperature;
    }
    if (streamOpts?.maxTokens !== undefined) {
        extraParams.max_output_tokens = streamOpts.maxTokens;
    }
    if (streamOpts?.topP !== undefined) {
        extraParams.top_p = streamOpts.topP;
    }
    if (streamOpts?.toolChoice !== undefined) {
        extraParams.tool_choice = streamOpts.toolChoice;
    }
    const reasoningEffort = (0, openai_reasoning_compat_js_1.mapOpenAIReasoningEffortForModel)({
        model: params.model,
        effort: streamOpts?.reasoningEffort ??
            streamOpts?.reasoning ??
            (params.model.reasoning ? "high" : undefined),
    });
    if (reasoningEffort !== "none" && (reasoningEffort || streamOpts?.reasoningSummary)) {
        const reasoning = {};
        if (reasoningEffort !== undefined) {
            reasoning.effort = (0, openai_reasoning_effort_js_1.normalizeOpenAIReasoningEffort)(reasoningEffort);
        }
        if (streamOpts?.reasoningSummary !== undefined) {
            reasoning.summary = streamOpts.reasoningSummary;
        }
        extraParams.reasoning = reasoning;
    }
    const textVerbosity = (0, openai_stream_wrappers_js_1.resolveOpenAITextVerbosity)(streamOpts);
    if (textVerbosity !== undefined) {
        const existingText = extraParams.text && typeof extraParams.text === "object"
            ? extraParams.text
            : {};
        extraParams.text = { ...existingText, verbosity: textVerbosity };
    }
    const supportsResponsesStoreField = (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
        provider: (0, string_coerce_js_1.readStringValue)(params.model.provider),
        api: (0, string_coerce_js_1.readStringValue)(params.model.api),
        baseUrl: (0, string_coerce_js_1.readStringValue)(params.model.baseUrl),
        compat: params.model.compat,
        capability: "llm",
        transport: "websocket",
    }).capabilities.supportsResponsesStoreField;
    return {
        type: "response.create",
        model: params.model.id,
        ...(supportsResponsesStoreField ? { store: false } : {}),
        input: params.turnInput.inputItems,
        instructions: params.context.systemPrompt
            ? (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(params.context.systemPrompt)
            : undefined,
        tools: params.tools.length > 0 ? params.tools : undefined,
        ...(params.turnInput.previousResponseId
            ? { previous_response_id: params.turnInput.previousResponseId }
            : {}),
        ...(params.metadata ? { metadata: params.metadata } : {}),
        ...extraParams,
    };
}
