"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeResolvedTransportApi = normalizeResolvedTransportApi;
exports.sanitizeModelHeaders = sanitizeModelHeaders;
exports.resolveProviderModelInput = resolveProviderModelInput;
exports.buildInlineProviderModels = buildInlineProviderModels;
const google_api_base_url_js_1 = require("../../infra/google-api-base-url.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const model_auth_markers_js_1 = require("../model-auth-markers.js");
const provider_request_config_js_1 = require("../provider-request-config.js");
function normalizeResolvedTransportApi(api) {
    switch (api) {
        case "anthropic-messages":
        case "bedrock-converse-stream":
        case "github-copilot":
        case "google-generative-ai":
        case "ollama":
        case "openai-codex-responses":
        case "openai-completions":
        case "openai-responses":
        case "azure-openai-responses":
            return api;
        default:
            return undefined;
    }
}
function sanitizeModelHeaders(headers, opts) {
    if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
        return undefined;
    }
    const next = {};
    for (const [headerName, headerValue] of Object.entries(headers)) {
        if (typeof headerValue !== "string") {
            continue;
        }
        if (opts?.stripSecretRefMarkers && (0, model_auth_markers_js_1.isSecretRefHeaderValueMarker)(headerValue)) {
            continue;
        }
        next[headerName] = headerValue;
    }
    return Object.keys(next).length > 0 ? next : undefined;
}
function isLegacyFoundryVisionModelCandidate(params) {
    if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.provider) !== "microsoft-foundry") {
        return false;
    }
    const normalizedCandidates = [params.modelId, params.modelName]
        .filter((value) => typeof value === "string")
        .map((value) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value))
        .filter((value) => Boolean(value));
    return normalizedCandidates.some((candidate) => candidate.startsWith("gpt-") ||
        candidate.startsWith("o1") ||
        candidate.startsWith("o3") ||
        candidate.startsWith("o4") ||
        candidate === "computer-use-preview");
}
function resolveProviderModelInput(params) {
    const resolvedInput = Array.isArray(params.input) ? params.input : params.fallbackInput;
    const normalizedInput = Array.isArray(resolvedInput)
        ? resolvedInput.filter((item) => item === "text" || item === "image")
        : [];
    if (normalizedInput.length > 0 &&
        !normalizedInput.includes("image") &&
        isLegacyFoundryVisionModelCandidate(params)) {
        return ["text", "image"];
    }
    return normalizedInput.length > 0 ? normalizedInput : ["text"];
}
function resolveInlineProviderTransport(params) {
    const api = normalizeResolvedTransportApi(params.api);
    return {
        api,
        baseUrl: api === "google-generative-ai" ? (0, google_api_base_url_js_1.normalizeGoogleApiBaseUrl)(params.baseUrl) : params.baseUrl,
    };
}
function buildInlineProviderModels(providers) {
    return Object.entries(providers).flatMap(([providerId, entry]) => {
        const trimmed = providerId.trim();
        if (!trimmed) {
            return [];
        }
        const providerHeaders = sanitizeModelHeaders(entry?.headers, {
            stripSecretRefMarkers: true,
        });
        const providerRequest = (0, provider_request_config_js_1.sanitizeConfiguredModelProviderRequest)(entry?.request);
        return (entry?.models ?? []).map((model) => {
            const transport = resolveInlineProviderTransport({
                api: model.api ?? entry?.api,
                baseUrl: entry?.baseUrl,
            });
            const modelHeaders = sanitizeModelHeaders(model.headers, {
                stripSecretRefMarkers: true,
            });
            const requestConfig = (0, provider_request_config_js_1.resolveProviderRequestConfig)({
                provider: trimmed,
                api: transport.api ?? model.api,
                baseUrl: transport.baseUrl,
                providerHeaders,
                modelHeaders,
                authHeader: entry?.authHeader,
                request: providerRequest,
                capability: "llm",
                transport: "stream",
            });
            return (0, provider_request_config_js_1.attachModelProviderRequestTransport)({
                ...model,
                input: resolveProviderModelInput({
                    provider: trimmed,
                    modelId: model.id,
                    modelName: model.name,
                    input: model.input,
                }),
                provider: trimmed,
                baseUrl: requestConfig.baseUrl ?? transport.baseUrl,
                api: requestConfig.api ?? model.api,
                headers: requestConfig.headers,
            }, providerRequest);
        });
    });
}
