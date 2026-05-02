"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenAIServiceTier = resolveOpenAIServiceTier;
exports.resolveOpenAITextVerbosity = resolveOpenAITextVerbosity;
exports.resolveOpenAIFastMode = resolveOpenAIFastMode;
exports.createOpenAIResponsesContextManagementWrapper = createOpenAIResponsesContextManagementWrapper;
exports.createOpenAIReasoningCompatibilityWrapper = createOpenAIReasoningCompatibilityWrapper;
exports.createOpenAIStringContentWrapper = createOpenAIStringContentWrapper;
exports.createOpenAIFastModeWrapper = createOpenAIFastModeWrapper;
exports.createOpenAIServiceTierWrapper = createOpenAIServiceTierWrapper;
exports.createOpenAITextVerbosityWrapper = createOpenAITextVerbosityWrapper;
exports.createCodexNativeWebSearchWrapper = createCodexNativeWebSearchWrapper;
exports.createCodexDefaultTransportWrapper = createCodexDefaultTransportWrapper;
exports.createOpenAIDefaultTransportWrapper = createOpenAIDefaultTransportWrapper;
exports.createOpenAIAttributionHeadersWrapper = createOpenAIAttributionHeadersWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const codex_native_web_search_js_1 = require("../codex-native-web-search.js");
const openai_completions_string_content_js_1 = require("../openai-completions-string-content.js");
const openai_responses_payload_policy_js_1 = require("../openai-responses-payload-policy.js");
const provider_request_config_js_1 = require("../provider-request-config.js");
const logger_js_1 = require("./logger.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
function resolveOpenAIRequestCapabilities(model) {
    return (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
        provider: (0, string_coerce_js_1.readStringValue)(model.provider),
        api: (0, string_coerce_js_1.readStringValue)(model.api),
        baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
        compat: model.compat,
        capability: "llm",
        transport: "stream",
    }).capabilities;
}
function shouldApplyOpenAIAttributionHeaders(model) {
    const attributionProvider = resolveOpenAIRequestCapabilities(model).attributionProvider;
    return attributionProvider === "openai" || attributionProvider === "openai-codex"
        ? attributionProvider
        : undefined;
}
function shouldApplyOpenAIServiceTier(model) {
    return (0, openai_responses_payload_policy_js_1.resolveOpenAIResponsesPayloadPolicy)(model, { storeMode: "disable" }).allowsServiceTier;
}
function shouldApplyOpenAIReasoningCompatibility(model) {
    const api = (0, string_coerce_js_1.readStringValue)(model.api);
    const provider = (0, string_coerce_js_1.readStringValue)(model.provider);
    if (!api || !provider) {
        return false;
    }
    return resolveOpenAIRequestCapabilities(model).supportsOpenAIReasoningCompatPayload;
}
function shouldFlattenOpenAICompletionMessages(model) {
    const compat = model.compat && typeof model.compat === "object"
        ? model.compat
        : undefined;
    return model.api === "openai-completions" && compat?.requiresStringContent === true;
}
function normalizeOpenAIServiceTier(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "auto" ||
        normalized === "default" ||
        normalized === "flex" ||
        normalized === "priority") {
        return normalized;
    }
    return undefined;
}
function resolveOpenAIServiceTier(extraParams) {
    const raw = extraParams?.serviceTier ?? extraParams?.service_tier;
    const normalized = normalizeOpenAIServiceTier(raw);
    if (raw !== undefined && normalized === undefined) {
        const rawSummary = typeof raw === "string" ? raw : typeof raw;
        logger_js_1.log.warn(`ignoring invalid OpenAI service tier param: ${rawSummary}`);
    }
    return normalized;
}
function normalizeOpenAITextVerbosity(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "low" || normalized === "medium" || normalized === "high") {
        return normalized;
    }
    return undefined;
}
function resolveOpenAITextVerbosity(extraParams) {
    const raw = extraParams?.textVerbosity ?? extraParams?.text_verbosity;
    const normalized = normalizeOpenAITextVerbosity(raw);
    if (raw !== undefined && normalized === undefined) {
        const rawSummary = typeof raw === "string" ? raw : typeof raw;
        logger_js_1.log.warn(`ignoring invalid OpenAI text verbosity param: ${rawSummary}`);
    }
    return normalized;
}
function normalizeOpenAIFastMode(value) {
    if (typeof value === "boolean") {
        return value;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return undefined;
    }
    if (normalized === "on" ||
        normalized === "true" ||
        normalized === "yes" ||
        normalized === "1" ||
        normalized === "fast") {
        return true;
    }
    if (normalized === "off" ||
        normalized === "false" ||
        normalized === "no" ||
        normalized === "0" ||
        normalized === "normal") {
        return false;
    }
    return undefined;
}
function resolveOpenAIFastMode(extraParams) {
    const raw = extraParams?.fastMode ?? extraParams?.fast_mode;
    const normalized = normalizeOpenAIFastMode(raw);
    if (raw !== undefined && normalized === undefined) {
        const rawSummary = typeof raw === "string" ? raw : typeof raw;
        logger_js_1.log.warn(`ignoring invalid OpenAI fast mode param: ${rawSummary}`);
    }
    return normalized;
}
function applyOpenAIFastModePayloadOverrides(params) {
    if (params.payloadObj.service_tier === undefined && shouldApplyOpenAIServiceTier(params.model)) {
        params.payloadObj.service_tier = "priority";
    }
}
function createOpenAIResponsesContextManagementWrapper(baseStreamFn, extraParams) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const policy = (0, openai_responses_payload_policy_js_1.resolveOpenAIResponsesPayloadPolicy)(model, {
            extraParams,
            enablePromptCacheStripping: true,
            enableServerCompaction: true,
            storeMode: "provider-policy",
        });
        if (policy.explicitStore === undefined &&
            !policy.useServerCompaction &&
            !policy.shouldStripStore &&
            !policy.shouldStripPromptCache &&
            !policy.shouldStripDisabledReasoningPayload) {
            return underlying(model, context, options);
        }
        const originalOnPayload = options?.onPayload;
        return underlying(model, context, {
            ...options,
            onPayload: (payload) => {
                if (payload && typeof payload === "object") {
                    (0, openai_responses_payload_policy_js_1.applyOpenAIResponsesPayloadPolicy)(payload, policy);
                }
                return originalOnPayload?.(payload, model);
            },
        });
    };
}
function createOpenAIReasoningCompatibilityWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (!shouldApplyOpenAIReasoningCompatibility(model)) {
            return underlying(model, context, options);
        }
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            (0, openai_responses_payload_policy_js_1.applyOpenAIResponsesPayloadPolicy)(payloadObj, (0, openai_responses_payload_policy_js_1.resolveOpenAIResponsesPayloadPolicy)(model, { storeMode: "preserve" }));
        });
    };
}
function createOpenAIStringContentWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (!shouldFlattenOpenAICompletionMessages(model)) {
            return underlying(model, context, options);
        }
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            if (!Array.isArray(payloadObj.messages)) {
                return;
            }
            payloadObj.messages = (0, openai_completions_string_content_js_1.flattenCompletionMessagesToStringContent)(payloadObj.messages);
        });
    };
}
function createOpenAIFastModeWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if ((model.api !== "openai-responses" &&
            model.api !== "openai-codex-responses" &&
            model.api !== "azure-openai-responses") ||
            (model.provider !== "openai" && model.provider !== "openai-codex")) {
            return underlying(model, context, options);
        }
        const originalOnPayload = options?.onPayload;
        return underlying(model, context, {
            ...options,
            onPayload: (payload) => {
                if (payload && typeof payload === "object") {
                    applyOpenAIFastModePayloadOverrides({
                        payloadObj: payload,
                        model,
                    });
                }
                return originalOnPayload?.(payload, model);
            },
        });
    };
}
function createOpenAIServiceTierWrapper(baseStreamFn, serviceTier) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (!shouldApplyOpenAIServiceTier(model)) {
            return underlying(model, context, options);
        }
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            if (payloadObj.service_tier === undefined) {
                payloadObj.service_tier = serviceTier;
            }
        });
    };
}
function createOpenAITextVerbosityWrapper(baseStreamFn, verbosity) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (model.api !== "openai-responses" && model.api !== "openai-codex-responses") {
            return underlying(model, context, options);
        }
        const shouldOverrideExistingVerbosity = model.api === "openai-codex-responses";
        const originalOnPayload = options?.onPayload;
        return underlying(model, context, {
            ...options,
            onPayload: (payload) => {
                if (payload && typeof payload === "object") {
                    const payloadObj = payload;
                    const existingText = payloadObj.text && typeof payloadObj.text === "object"
                        ? payloadObj.text
                        : {};
                    if (shouldOverrideExistingVerbosity || existingText.verbosity === undefined) {
                        payloadObj.text = { ...existingText, verbosity };
                    }
                }
                return originalOnPayload?.(payload, model);
            },
        });
    };
}
function createCodexNativeWebSearchWrapper(baseStreamFn, params) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const activation = (0, codex_native_web_search_js_1.resolveCodexNativeSearchActivation)({
            config: params.config,
            modelProvider: (0, string_coerce_js_1.readStringValue)(model.provider),
            modelApi: (0, string_coerce_js_1.readStringValue)(model.api),
            agentDir: params.agentDir,
        });
        if (activation.state !== "native_active") {
            if (activation.codexNativeEnabled) {
                logger_js_1.log.debug(`skipping Codex native web search (${activation.inactiveReason ?? "inactive"}) for ${model.provider ?? "unknown"}/${model.id ?? "unknown"}`);
            }
            return underlying(model, context, options);
        }
        logger_js_1.log.debug(`activating Codex native web search (${activation.codexMode}) for ${model.provider ?? "unknown"}/${model.id ?? "unknown"}`);
        const originalOnPayload = options?.onPayload;
        return underlying(model, context, {
            ...options,
            onPayload: (payload) => {
                const result = (0, codex_native_web_search_js_1.patchCodexNativeWebSearchPayload)({
                    payload,
                    config: params.config,
                });
                if (result.status === "payload_not_object") {
                    logger_js_1.log.debug("Skipping Codex native web search injection because provider payload is not an object");
                }
                else if (result.status === "native_tool_already_present") {
                    logger_js_1.log.debug("Codex native web search tool already present in provider payload");
                }
                else if (result.status === "injected") {
                    logger_js_1.log.debug("Injected Codex native web search tool into provider payload");
                }
                return originalOnPayload?.(payload, model);
            },
        });
    };
}
function createCodexDefaultTransportWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => underlying(model, context, {
        ...options,
        transport: options?.transport ?? "auto",
    });
}
function createOpenAIDefaultTransportWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const typedOptions = options;
        const mergedOptions = {
            ...options,
            transport: options?.transport ?? "auto",
            openaiWsWarmup: typedOptions?.openaiWsWarmup ?? true,
        };
        return underlying(model, context, mergedOptions);
    };
}
function createOpenAIAttributionHeadersWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        const attributionProvider = shouldApplyOpenAIAttributionHeaders(model);
        if (!attributionProvider) {
            return underlying(model, context, options);
        }
        return underlying(model, context, {
            ...options,
            headers: (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
                provider: attributionProvider,
                api: (0, string_coerce_js_1.readStringValue)(model.api),
                baseUrl: (0, string_coerce_js_1.readStringValue)(model.baseUrl),
                capability: "llm",
                transport: "stream",
                callerHeaders: options?.headers,
                precedence: "defaults-win",
            }).headers,
        });
    };
}
