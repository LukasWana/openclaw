"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOpenRouterSystemCacheWrapper = createOpenRouterSystemCacheWrapper;
exports.createOpenRouterWrapper = createOpenRouterWrapper;
exports.isProxyReasoningUnsupported = isProxyReasoningUnsupported;
exports.createKilocodeWrapper = createKilocodeWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const provider_model_shared_js_1 = require("../../plugin-sdk/provider-model-shared.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_attribution_js_1 = require("../provider-attribution.js");
const provider_request_config_js_1 = require("../provider-request-config.js");
const anthropic_cache_control_payload_js_1 = require("./anthropic-cache-control-payload.js");
const anthropic_family_cache_semantics_js_1 = require("./anthropic-family-cache-semantics.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
const KILOCODE_FEATURE_HEADER = "X-KILOCODE-FEATURE";
const KILOCODE_FEATURE_DEFAULT = "openclaw";
const KILOCODE_FEATURE_ENV_VAR = "KILOCODE_FEATURE";
function resolveKilocodeAppHeaders() {
    const feature = process.env[KILOCODE_FEATURE_ENV_VAR]?.trim() || KILOCODE_FEATURE_DEFAULT;
    return { [KILOCODE_FEATURE_HEADER]: feature };
}
function mapThinkingLevelToOpenRouterReasoningEffort(thinkingLevel) {
    if (thinkingLevel === "off") {
        return "none";
    }
    if (thinkingLevel === "adaptive") {
        return "medium";
    }
    return thinkingLevel;
}
function normalizeProxyReasoningPayload(payload, thinkingLevel) {
    if (!payload || typeof payload !== "object") {
        return;
    }
    const payloadObj = payload;
    delete payloadObj.reasoning_effort;
    if (!thinkingLevel || thinkingLevel === "off") {
        return;
    }
    const existingReasoning = payloadObj.reasoning;
    if (existingReasoning &&
        typeof existingReasoning === "object" &&
        !Array.isArray(existingReasoning)) {
        const reasoningObj = existingReasoning;
        if (!("max_tokens" in reasoningObj) && !("effort" in reasoningObj)) {
            reasoningObj.effort = mapThinkingLevelToOpenRouterReasoningEffort(thinkingLevel);
        }
    }
    else if (!existingReasoning) {
        payloadObj.reasoning = {
            effort: mapThinkingLevelToOpenRouterReasoningEffort(thinkingLevel),
        };
    }
}
function createOpenRouterSystemCacheWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const provider = (0, string_coerce_js_1.readStringValue)(model.provider);
        const modelId = (0, string_coerce_js_1.readStringValue)(model.id);
        // Keep OpenRouter-specific cache markers on verified OpenRouter routes
        // (or the provider's default route), but not on arbitrary OpenAI proxies.
        const endpointClass = (0, provider_attribution_js_1.resolveProviderRequestPolicy)({
            provider,
            api: (0, string_coerce_js_1.readStringValue)(model.api),
            baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
            capability: "llm",
            transport: "stream",
        }).endpointClass;
        if (!modelId ||
            !(0, anthropic_family_cache_semantics_js_1.isAnthropicModelRef)(modelId) ||
            !(endpointClass === "openrouter" ||
                (endpointClass === "default" && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider) === "openrouter"))) {
            return underlying(model, context, options);
        }
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            (0, anthropic_cache_control_payload_js_1.applyAnthropicEphemeralCacheControlMarkers)(payloadObj);
        });
    };
}
function createOpenRouterWrapper(baseStreamFn, thinkingLevel) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const headers = (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
            provider: (0, string_coerce_js_1.readStringValue)(model.provider) ?? "openrouter",
            api: (0, string_coerce_js_1.readStringValue)(model.api),
            baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
            capability: "llm",
            transport: "stream",
            callerHeaders: options?.headers,
            precedence: "caller-wins",
        }).headers;
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, {
            ...options,
            headers,
        }, (payload) => {
            normalizeProxyReasoningPayload(payload, thinkingLevel);
        });
    };
}
function isProxyReasoningUnsupported(modelId) {
    return (0, provider_model_shared_js_1.isProxyReasoningUnsupportedModelHint)(modelId);
}
function createKilocodeWrapper(baseStreamFn, thinkingLevel) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const headers = (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
            provider: (0, string_coerce_js_1.readStringValue)(model.provider) ?? "kilocode",
            api: (0, string_coerce_js_1.readStringValue)(model.api),
            baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
            capability: "llm",
            transport: "stream",
            callerHeaders: options?.headers,
            providerHeaders: resolveKilocodeAppHeaders(),
            precedence: "defaults-win",
        }).headers;
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, {
            ...options,
            headers,
        }, (payload) => {
            normalizeProxyReasoningPayload(payload, thinkingLevel);
        });
    };
}
