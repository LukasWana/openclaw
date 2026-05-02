"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isTransportAwareApiSupported = isTransportAwareApiSupported;
exports.resolveTransportAwareSimpleApi = resolveTransportAwareSimpleApi;
exports.createTransportAwareStreamFnForModel = createTransportAwareStreamFnForModel;
exports.createBoundaryAwareStreamFnForModel = createBoundaryAwareStreamFnForModel;
exports.prepareTransportAwareSimpleModel = prepareTransportAwareSimpleModel;
exports.buildTransportAwareSimpleStreamFn = buildTransportAwareSimpleStreamFn;
const anthropic_transport_stream_js_1 = require("./anthropic-transport-stream.js");
const google_transport_stream_js_1 = require("./google-transport-stream.js");
const openai_transport_stream_js_1 = require("./openai-transport-stream.js");
const provider_request_config_js_1 = require("./provider-request-config.js");
const SUPPORTED_TRANSPORT_APIS = new Set([
    "openai-responses",
    "openai-codex-responses",
    "openai-completions",
    "azure-openai-responses",
    "anthropic-messages",
    "google-generative-ai",
]);
const SIMPLE_TRANSPORT_API_ALIAS = {
    "openai-responses": "openclaw-openai-responses-transport",
    "openai-codex-responses": "openclaw-openai-responses-transport",
    "openai-completions": "openclaw-openai-completions-transport",
    "azure-openai-responses": "openclaw-azure-openai-responses-transport",
    "anthropic-messages": "openclaw-anthropic-messages-transport",
    "google-generative-ai": "openclaw-google-generative-ai-transport",
};
function createSupportedTransportStreamFn(api) {
    switch (api) {
        case "openai-responses":
        case "openai-codex-responses":
            return (0, openai_transport_stream_js_1.createOpenAIResponsesTransportStreamFn)();
        case "openai-completions":
            return (0, openai_transport_stream_js_1.createOpenAICompletionsTransportStreamFn)();
        case "azure-openai-responses":
            return (0, openai_transport_stream_js_1.createAzureOpenAIResponsesTransportStreamFn)();
        case "anthropic-messages":
            return (0, anthropic_transport_stream_js_1.createAnthropicMessagesTransportStreamFn)();
        case "google-generative-ai":
            return (0, google_transport_stream_js_1.createGoogleGenerativeAiTransportStreamFn)();
        default:
            return undefined;
    }
}
function hasTransportOverrides(model) {
    const request = (0, provider_request_config_js_1.getModelProviderRequestTransport)(model);
    return Boolean(request?.proxy || request?.tls);
}
function isTransportAwareApiSupported(api) {
    return SUPPORTED_TRANSPORT_APIS.has(api);
}
function resolveTransportAwareSimpleApi(api) {
    return SIMPLE_TRANSPORT_API_ALIAS[api];
}
function createTransportAwareStreamFnForModel(model) {
    if (!hasTransportOverrides(model)) {
        return undefined;
    }
    if (!isTransportAwareApiSupported(model.api)) {
        throw new Error(`Model-provider request.proxy/request.tls is not yet supported for api "${model.api}"`);
    }
    return createSupportedTransportStreamFn(model.api);
}
function createBoundaryAwareStreamFnForModel(model) {
    if (!isTransportAwareApiSupported(model.api)) {
        return undefined;
    }
    return createSupportedTransportStreamFn(model.api);
}
function prepareTransportAwareSimpleModel(model) {
    const streamFn = createTransportAwareStreamFnForModel(model);
    const alias = resolveTransportAwareSimpleApi(model.api);
    if (!streamFn || !alias) {
        return model;
    }
    return {
        ...model,
        api: alias,
    };
}
function buildTransportAwareSimpleStreamFn(model) {
    return createTransportAwareStreamFnForModel(model);
}
