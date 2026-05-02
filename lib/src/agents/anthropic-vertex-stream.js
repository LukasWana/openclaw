"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAnthropicVertexStreamFn = createAnthropicVertexStreamFn;
exports.createAnthropicVertexStreamFnForModel = createAnthropicVertexStreamFnForModel;
const vertex_sdk_1 = require("@anthropic-ai/vertex-sdk");
const pi_ai_1 = require("@mariozechner/pi-ai");
const anthropic_vertex_js_1 = require("../plugin-sdk/anthropic-vertex.js");
const anthropic_payload_policy_js_1 = require("./anthropic-payload-policy.js");
function isClaudeOpus47Model(modelId) {
    return modelId.includes("opus-4-7") || modelId.includes("opus-4.7");
}
function isClaudeOpus46Model(modelId) {
    return modelId.includes("opus-4-6") || modelId.includes("opus-4.6");
}
function supportsAdaptiveThinking(modelId) {
    return (isClaudeOpus47Model(modelId) ||
        isClaudeOpus46Model(modelId) ||
        modelId.includes("sonnet-4-6") ||
        modelId.includes("sonnet-4.6"));
}
function mapAnthropicAdaptiveEffort(reasoning, modelId) {
    const effortMap = {
        minimal: "low",
        low: "low",
        medium: "medium",
        high: "high",
        xhigh: isClaudeOpus47Model(modelId) ? "xhigh" : isClaudeOpus46Model(modelId) ? "max" : "high",
    };
    return effortMap[reasoning] ?? "high";
}
function resolveAnthropicVertexMaxTokens(params) {
    const modelMax = typeof params.modelMaxTokens === "number" &&
        Number.isFinite(params.modelMaxTokens) &&
        params.modelMaxTokens > 0
        ? Math.floor(params.modelMaxTokens)
        : undefined;
    const requested = typeof params.requestedMaxTokens === "number" &&
        Number.isFinite(params.requestedMaxTokens) &&
        params.requestedMaxTokens > 0
        ? Math.floor(params.requestedMaxTokens)
        : undefined;
    if (modelMax !== undefined && requested !== undefined) {
        return Math.min(requested, modelMax);
    }
    return requested ?? modelMax;
}
function createAnthropicVertexOnPayload(params) {
    const policy = (0, anthropic_payload_policy_js_1.resolveAnthropicPayloadPolicy)({
        provider: params.model.provider,
        api: params.model.api,
        baseUrl: params.model.baseUrl,
        cacheRetention: params.cacheRetention,
        enableCacheControl: true,
    });
    function applyPolicy(payload) {
        if (payload && typeof payload === "object" && !Array.isArray(payload)) {
            (0, anthropic_payload_policy_js_1.applyAnthropicPayloadPolicyToParams)(payload, policy);
        }
        return payload;
    }
    return async (payload, model) => {
        const shapedPayload = applyPolicy(payload);
        const nextPayload = await params.onPayload?.(shapedPayload, model);
        if (nextPayload === undefined || nextPayload === shapedPayload) {
            return shapedPayload;
        }
        return applyPolicy(nextPayload);
    };
}
/**
 * Create a StreamFn that routes through pi-ai's `streamAnthropic` with an
 * injected `AnthropicVertex` client.  All streaming, message conversion, and
 * event handling is handled by pi-ai — we only supply the GCP-authenticated
 * client and map SimpleStreamOptions → AnthropicOptions.
 */
function createAnthropicVertexStreamFn(projectId, region, baseURL) {
    const client = new vertex_sdk_1.AnthropicVertex({
        region,
        ...(baseURL ? { baseURL } : {}),
        ...(projectId ? { projectId } : {}),
    });
    return (model, context, options) => {
        const transportModel = model;
        const maxTokens = resolveAnthropicVertexMaxTokens({
            modelMaxTokens: transportModel.maxTokens,
            requestedMaxTokens: options?.maxTokens,
        });
        const opts = {
            client: client,
            temperature: options?.temperature,
            ...(maxTokens !== undefined ? { maxTokens } : {}),
            signal: options?.signal,
            cacheRetention: options?.cacheRetention,
            sessionId: options?.sessionId,
            headers: options?.headers,
            onPayload: createAnthropicVertexOnPayload({
                model: transportModel,
                cacheRetention: options?.cacheRetention,
                onPayload: options?.onPayload,
            }),
            maxRetryDelayMs: options?.maxRetryDelayMs,
            metadata: options?.metadata,
        };
        if (options?.reasoning) {
            if (supportsAdaptiveThinking(model.id)) {
                opts.thinkingEnabled = true;
                opts.effort = mapAnthropicAdaptiveEffort(options.reasoning, model.id);
            }
            else {
                opts.thinkingEnabled = true;
                const budgets = options.thinkingBudgets;
                opts.thinkingBudgetTokens =
                    (budgets && options.reasoning in budgets
                        ? budgets[options.reasoning]
                        : undefined) ?? 10000;
            }
        }
        else {
            opts.thinkingEnabled = false;
        }
        return (0, pi_ai_1.streamAnthropic)(transportModel, context, opts);
    };
}
function resolveAnthropicVertexSdkBaseUrl(baseUrl) {
    const trimmed = baseUrl?.trim();
    if (!trimmed) {
        return undefined;
    }
    try {
        const url = new URL(trimmed);
        const normalizedPath = url.pathname.replace(/\/+$/, "");
        if (!normalizedPath || normalizedPath === "") {
            url.pathname = "/v1";
            return url.toString().replace(/\/$/, "");
        }
        if (!normalizedPath.endsWith("/v1")) {
            url.pathname = `${normalizedPath}/v1`;
            return url.toString().replace(/\/$/, "");
        }
        return trimmed;
    }
    catch {
        return trimmed;
    }
}
function createAnthropicVertexStreamFnForModel(model, env = process.env) {
    return createAnthropicVertexStreamFn((0, anthropic_vertex_js_1.resolveAnthropicVertexProjectId)(env), (0, anthropic_vertex_js_1.resolveAnthropicVertexClientRegion)({
        baseUrl: model.baseUrl,
        env,
    }), resolveAnthropicVertexSdkBaseUrl(model.baseUrl));
}
