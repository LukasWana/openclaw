"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenAIResponsesPayloadPolicy = resolveOpenAIResponsesPayloadPolicy;
exports.applyOpenAIResponsesPayloadPolicy = applyOpenAIResponsesPayloadPolicy;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_attribution_js_1 = require("./provider-attribution.js");
const provider_request_config_js_1 = require("./provider-request-config.js");
function parsePositiveInteger(value) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
        return Math.floor(value);
    }
    if (typeof value === "string") {
        const parsed = Number.parseInt(value, 10);
        if (Number.isFinite(parsed) && parsed > 0) {
            return parsed;
        }
    }
    return undefined;
}
function resolveOpenAIResponsesCompactThreshold(model) {
    const contextWindow = parsePositiveInteger(model.contextWindow);
    if (contextWindow) {
        return Math.max(1000, Math.floor(contextWindow * 0.7));
    }
    return 80000;
}
function shouldEnableOpenAIResponsesServerCompaction(explicitStore, provider, extraParams) {
    const configured = extraParams?.responsesServerCompaction;
    if (configured === false) {
        return false;
    }
    if (explicitStore !== true) {
        return false;
    }
    if (configured === true) {
        return true;
    }
    return provider === "openai";
}
function stripDisabledOpenAIReasoningPayload(payloadObj) {
    const reasoning = payloadObj.reasoning;
    if (reasoning === "none") {
        delete payloadObj.reasoning;
        return;
    }
    if (!reasoning || typeof reasoning !== "object" || Array.isArray(reasoning)) {
        return;
    }
    // Proxy/OpenAI-compat routes can reject `reasoning.effort: "none"`. Treat the
    // disabled effort as "reasoning omitted" instead of forwarding an unsupported value.
    const reasoningObj = reasoning;
    if (reasoningObj.effort === "none") {
        delete payloadObj.reasoning;
    }
}
function resolveOpenAIResponsesPayloadPolicy(model, options = {}) {
    const capabilities = (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
        provider: (0, string_coerce_js_1.readStringValue)(model.provider),
        api: (0, string_coerce_js_1.readStringValue)(model.api),
        baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
        compat: model.compat,
        capability: "llm",
        transport: "stream",
    }).capabilities;
    const storeMode = options.storeMode ?? "provider-policy";
    const explicitStore = storeMode === "preserve"
        ? undefined
        : storeMode === "disable"
            ? capabilities.supportsResponsesStoreField
                ? false
                : undefined
            : capabilities.allowsResponsesStore
                ? true
                : undefined;
    const isResponsesApi = (0, provider_attribution_js_1.isOpenAIResponsesApi)((0, string_coerce_js_1.readStringValue)(model.api));
    return {
        allowsServiceTier: capabilities.allowsOpenAIServiceTier,
        compactThreshold: parsePositiveInteger(options.extraParams?.responsesCompactThreshold) ??
            resolveOpenAIResponsesCompactThreshold(model),
        explicitStore,
        shouldStripDisabledReasoningPayload: isResponsesApi && !capabilities.usesKnownNativeOpenAIRoute,
        shouldStripPromptCache: options.enablePromptCacheStripping === true && capabilities.shouldStripResponsesPromptCache,
        shouldStripStore: explicitStore !== true && model.compat?.supportsStore === false && isResponsesApi,
        useServerCompaction: options.enableServerCompaction === true &&
            shouldEnableOpenAIResponsesServerCompaction(explicitStore, model.provider, options.extraParams),
    };
}
function applyOpenAIResponsesPayloadPolicy(payloadObj, policy) {
    if (policy.explicitStore !== undefined) {
        payloadObj.store = policy.explicitStore;
    }
    if (policy.shouldStripStore) {
        delete payloadObj.store;
    }
    if (policy.shouldStripPromptCache) {
        delete payloadObj.prompt_cache_key;
        delete payloadObj.prompt_cache_retention;
    }
    if (policy.useServerCompaction && payloadObj.context_management === undefined) {
        payloadObj.context_management = [
            {
                type: "compaction",
                compact_threshold: policy.compactThreshold,
            },
        ];
    }
    if (policy.shouldStripDisabledReasoningPayload) {
        stripDisabledOpenAIReasoningPayload(payloadObj);
    }
}
