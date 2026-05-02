"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEmbeddedAgentBaseStreamFn = resolveEmbeddedAgentBaseStreamFn;
exports.resetEmbeddedAgentBaseStreamFnCacheForTest = resetEmbeddedAgentBaseStreamFnCacheForTest;
exports.describeEmbeddedAgentStreamStrategy = describeEmbeddedAgentStreamStrategy;
exports.resolveEmbeddedAgentApiKey = resolveEmbeddedAgentApiKey;
exports.resolveEmbeddedAgentStreamFn = resolveEmbeddedAgentStreamFn;
const pi_ai_1 = require("@mariozechner/pi-ai");
const anthropic_vertex_stream_js_1 = require("../anthropic-vertex-stream.js");
const openai_ws_stream_js_1 = require("../openai-ws-stream.js");
const provider_request_config_js_1 = require("../provider-request-config.js");
const provider_transport_stream_js_1 = require("../provider-transport-stream.js");
const system_prompt_cache_boundary_js_1 = require("../system-prompt-cache-boundary.js");
let embeddedAgentBaseStreamFnCache = new WeakMap();
function resolveEmbeddedAgentBaseStreamFn(params) {
    const cached = embeddedAgentBaseStreamFnCache.get(params.session);
    if (cached !== undefined || embeddedAgentBaseStreamFnCache.has(params.session)) {
        return cached;
    }
    const baseStreamFn = params.session.agent.streamFn;
    embeddedAgentBaseStreamFnCache.set(params.session, baseStreamFn);
    return baseStreamFn;
}
function resetEmbeddedAgentBaseStreamFnCacheForTest() {
    embeddedAgentBaseStreamFnCache = new WeakMap();
}
function describeEmbeddedAgentStreamStrategy(params) {
    if (params.providerStreamFn) {
        return "provider";
    }
    if (params.shouldUseWebSocketTransport) {
        return params.wsApiKey ? "openai-websocket" : "session-http-fallback";
    }
    if (params.model.provider === "anthropic-vertex") {
        return "anthropic-vertex";
    }
    if (params.currentStreamFn === undefined || params.currentStreamFn === pi_ai_1.streamSimple) {
        return (0, provider_transport_stream_js_1.createBoundaryAwareStreamFnForModel)(params.model)
            ? `boundary-aware:${params.model.api}`
            : "stream-simple";
    }
    return "session-custom";
}
async function resolveEmbeddedAgentApiKey(params) {
    const resolvedApiKey = params.resolvedApiKey?.trim();
    if (resolvedApiKey) {
        return resolvedApiKey;
    }
    return params.authStorage ? await params.authStorage.getApiKey(params.provider) : undefined;
}
function resolveEmbeddedAgentStreamFn(params) {
    if (params.providerStreamFn) {
        const inner = params.providerStreamFn;
        const normalizeContext = (context) => context.systemPrompt
            ? {
                ...context,
                systemPrompt: (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(context.systemPrompt),
            }
            : context;
        // Provider-owned transports bypass pi-coding-agent's default auth lookup,
        // so keep injecting the resolved runtime apiKey for streamSimple-compatible
        // transports that still read credentials from options.apiKey.
        if (params.authStorage || params.resolvedApiKey) {
            const { authStorage, model, resolvedApiKey } = params;
            return async (m, context, options) => {
                const apiKey = await resolveEmbeddedAgentApiKey({
                    provider: model.provider,
                    resolvedApiKey,
                    authStorage,
                });
                return inner(m, normalizeContext(context), {
                    ...options,
                    apiKey: apiKey ?? options?.apiKey,
                });
            };
        }
        return (m, context, options) => inner(m, normalizeContext(context), options);
    }
    const currentStreamFn = params.currentStreamFn ?? pi_ai_1.streamSimple;
    if (params.shouldUseWebSocketTransport) {
        return params.wsApiKey
            ? (0, openai_ws_stream_js_1.createOpenAIWebSocketStreamFn)(params.wsApiKey, params.sessionId, {
                signal: params.signal,
                managerOptions: {
                    request: (0, provider_request_config_js_1.getModelProviderRequestTransport)(params.model),
                },
            })
            : currentStreamFn;
    }
    if (params.model.provider === "anthropic-vertex") {
        return (0, anthropic_vertex_stream_js_1.createAnthropicVertexStreamFnForModel)(params.model);
    }
    if (params.currentStreamFn === undefined || params.currentStreamFn === pi_ai_1.streamSimple) {
        const boundaryAwareStreamFn = (0, provider_transport_stream_js_1.createBoundaryAwareStreamFnForModel)(params.model);
        if (boundaryAwareStreamFn) {
            return boundaryAwareStreamFn;
        }
    }
    return currentStreamFn;
}
