"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveExtraParams = resolveExtraParams;
exports.resolvePreparedExtraParams = resolvePreparedExtraParams;
exports.resolveAgentTransportOverride = resolveAgentTransportOverride;
exports.applyExtraParamsToAgent = applyExtraParamsToAgent;
const pi_ai_1 = require("@mariozechner/pi-ai");
const provider_hook_runtime_js_1 = require("../../plugins/provider-hook-runtime.js");
const google_stream_wrappers_js_1 = require("./google-stream-wrappers.js");
const logger_js_1 = require("./logger.js");
const minimax_stream_wrappers_js_1 = require("./minimax-stream-wrappers.js");
const moonshot_stream_wrappers_js_1 = require("./moonshot-stream-wrappers.js");
const openai_stream_wrappers_js_1 = require("./openai-stream-wrappers.js");
const prompt_cache_retention_js_1 = require("./prompt-cache-retention.js");
const proxy_stream_wrappers_js_1 = require("./proxy-stream-wrappers.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
const defaultProviderRuntimeDeps = {
    prepareProviderExtraParams: provider_hook_runtime_js_1.prepareProviderExtraParams,
    wrapProviderStreamFn: provider_hook_runtime_js_1.wrapProviderStreamFn,
};
const providerRuntimeDeps = {
    ...defaultProviderRuntimeDeps,
};
exports.__testing = {
    setProviderRuntimeDepsForTest(deps) {
        providerRuntimeDeps.prepareProviderExtraParams =
            deps?.prepareProviderExtraParams ?? defaultProviderRuntimeDeps.prepareProviderExtraParams;
        providerRuntimeDeps.wrapProviderStreamFn =
            deps?.wrapProviderStreamFn ?? defaultProviderRuntimeDeps.wrapProviderStreamFn;
    },
    resetProviderRuntimeDepsForTest() {
        providerRuntimeDeps.prepareProviderExtraParams =
            defaultProviderRuntimeDeps.prepareProviderExtraParams;
        providerRuntimeDeps.wrapProviderStreamFn = defaultProviderRuntimeDeps.wrapProviderStreamFn;
    },
};
/**
 * Resolve provider-specific extra params from model config.
 * Used to pass through stream params like temperature/maxTokens.
 *
 * @internal Exported for testing only
 */
function resolveExtraParams(params) {
    const defaultParams = params.cfg?.agents?.defaults?.params ?? undefined;
    const modelKey = `${params.provider}/${params.modelId}`;
    const modelConfig = params.cfg?.agents?.defaults?.models?.[modelKey];
    const globalParams = modelConfig?.params ? { ...modelConfig.params } : undefined;
    const agentParams = params.agentId && params.cfg?.agents?.list
        ? params.cfg.agents.list.find((agent) => agent.id === params.agentId)?.params
        : undefined;
    const merged = Object.assign({}, defaultParams, globalParams, agentParams);
    const resolvedParallelToolCalls = resolveAliasedParamValue([defaultParams, globalParams, agentParams], "parallel_tool_calls", "parallelToolCalls");
    if (resolvedParallelToolCalls !== undefined) {
        merged.parallel_tool_calls = resolvedParallelToolCalls;
        delete merged.parallelToolCalls;
    }
    const resolvedTextVerbosity = resolveAliasedParamValue([globalParams, agentParams], "text_verbosity", "textVerbosity");
    if (resolvedTextVerbosity !== undefined) {
        merged.text_verbosity = resolvedTextVerbosity;
        delete merged.textVerbosity;
    }
    const resolvedCachedContent = resolveAliasedParamValue([defaultParams, globalParams, agentParams], "cached_content", "cachedContent");
    if (resolvedCachedContent !== undefined) {
        merged.cachedContent = resolvedCachedContent;
        delete merged.cached_content;
    }
    applyDefaultOpenAIGptRuntimeParams(params, merged);
    return Object.keys(merged).length > 0 ? merged : undefined;
}
function resolveSupportedTransport(value) {
    return value === "sse" || value === "websocket" || value === "auto" ? value : undefined;
}
function hasExplicitTransportSetting(settings) {
    return Object.hasOwn(settings, "transport");
}
function resolvePreparedExtraParams(params) {
    const resolvedExtraParams = params.resolvedExtraParams ??
        resolveExtraParams({
            cfg: params.cfg,
            provider: params.provider,
            modelId: params.modelId,
            agentId: params.agentId,
        });
    const override = params.extraParamsOverride && Object.keys(params.extraParamsOverride).length > 0
        ? sanitizeExtraParamsRecord(Object.fromEntries(Object.entries(params.extraParamsOverride).filter(([, value]) => value !== undefined)))
        : undefined;
    const merged = {
        ...sanitizeExtraParamsRecord(resolvedExtraParams),
        ...override,
    };
    const resolvedCachedContent = resolveAliasedParamValue([resolvedExtraParams, override], "cached_content", "cachedContent");
    if (resolvedCachedContent !== undefined) {
        merged.cachedContent = resolvedCachedContent;
        delete merged.cached_content;
    }
    return (providerRuntimeDeps.prepareProviderExtraParams({
        provider: params.provider,
        config: params.cfg,
        context: {
            config: params.cfg,
            provider: params.provider,
            modelId: params.modelId,
            extraParams: merged,
            thinkingLevel: params.thinkingLevel,
        },
    }) ?? merged);
}
function sanitizeExtraParamsRecord(value) {
    if (!value) {
        return undefined;
    }
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "__proto__" && key !== "prototype" && key !== "constructor"));
}
function shouldApplyDefaultOpenAIGptRuntimeParams(params) {
    if (params.provider !== "openai" && params.provider !== "openai-codex") {
        return false;
    }
    return /^gpt-5(?:[.-]|$)/i.test(params.modelId);
}
function applyDefaultOpenAIGptRuntimeParams(params, merged) {
    if (!shouldApplyDefaultOpenAIGptRuntimeParams(params)) {
        return;
    }
    if (!Object.hasOwn(merged, "parallel_tool_calls") &&
        !Object.hasOwn(merged, "parallelToolCalls")) {
        merged.parallel_tool_calls = true;
    }
    if (!Object.hasOwn(merged, "text_verbosity") && !Object.hasOwn(merged, "textVerbosity")) {
        merged.text_verbosity = "low";
    }
    if (!Object.hasOwn(merged, "openaiWsWarmup")) {
        merged.openaiWsWarmup = true;
    }
}
function resolveAgentTransportOverride(params) {
    const globalSettings = params.settingsManager.getGlobalSettings();
    const projectSettings = params.settingsManager.getProjectSettings();
    if (hasExplicitTransportSetting(globalSettings) || hasExplicitTransportSetting(projectSettings)) {
        return undefined;
    }
    return resolveSupportedTransport(params.effectiveExtraParams?.transport);
}
function createStreamFnWithExtraParams(baseStreamFn, extraParams, provider, model) {
    if (!extraParams || Object.keys(extraParams).length === 0) {
        return undefined;
    }
    const streamParams = {};
    if (typeof extraParams.temperature === "number") {
        streamParams.temperature = extraParams.temperature;
    }
    if (typeof extraParams.maxTokens === "number") {
        streamParams.maxTokens = extraParams.maxTokens;
    }
    const transport = resolveSupportedTransport(extraParams.transport);
    if (transport) {
        streamParams.transport = transport;
    }
    else if (extraParams.transport != null) {
        const transportSummary = typeof extraParams.transport === "string"
            ? extraParams.transport
            : typeof extraParams.transport;
        logger_js_1.log.warn(`ignoring invalid transport param: ${transportSummary}`);
    }
    if (typeof extraParams.openaiWsWarmup === "boolean") {
        streamParams.openaiWsWarmup = extraParams.openaiWsWarmup;
    }
    const cachedContent = typeof extraParams.cachedContent === "string"
        ? extraParams.cachedContent
        : typeof extraParams.cached_content === "string"
            ? extraParams.cached_content
            : undefined;
    if (typeof cachedContent === "string" && cachedContent.trim()) {
        streamParams.cachedContent = cachedContent.trim();
    }
    const initialCacheRetention = (0, prompt_cache_retention_js_1.resolveCacheRetention)(extraParams, provider, typeof model?.api === "string" ? model.api : undefined, typeof model?.id === "string" ? model.id : undefined);
    if (Object.keys(streamParams).length > 0 || initialCacheRetention) {
        const debugParams = initialCacheRetention
            ? { ...streamParams, cacheRetention: initialCacheRetention }
            : streamParams;
        logger_js_1.log.debug(`creating streamFn wrapper with params: ${JSON.stringify(debugParams)}`);
    }
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    const wrappedStreamFn = (callModel, context, options) => {
        const cacheRetention = (0, prompt_cache_retention_js_1.resolveCacheRetention)(extraParams, provider, typeof callModel.api === "string" ? callModel.api : undefined, typeof callModel.id === "string" ? callModel.id : undefined);
        if (Object.keys(streamParams).length === 0 && !cacheRetention) {
            return underlying(callModel, context, options);
        }
        return underlying(callModel, context, {
            ...streamParams,
            ...(cacheRetention ? { cacheRetention } : {}),
            ...options,
        });
    };
    return wrappedStreamFn;
}
function resolveAliasedParamValue(sources, snakeCaseKey, camelCaseKey) {
    let resolved = undefined;
    let seen = false;
    for (const source of sources) {
        if (!source) {
            continue;
        }
        const hasSnakeCaseKey = Object.hasOwn(source, snakeCaseKey);
        const hasCamelCaseKey = Object.hasOwn(source, camelCaseKey);
        if (!hasSnakeCaseKey && !hasCamelCaseKey) {
            continue;
        }
        resolved = hasSnakeCaseKey ? source[snakeCaseKey] : source[camelCaseKey];
        seen = true;
    }
    return seen ? resolved : undefined;
}
function createParallelToolCallsWrapper(baseStreamFn, enabled) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        if (model.api !== "openai-completions" &&
            model.api !== "openai-responses" &&
            model.api !== "azure-openai-responses") {
            return underlying(model, context, options);
        }
        logger_js_1.log.debug(`applying parallel_tool_calls=${enabled} for ${model.provider ?? "unknown"}/${model.id ?? "unknown"} api=${model.api}`);
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
            payloadObj.parallel_tool_calls = enabled;
        });
    };
}
function applyPrePluginStreamWrappers(ctx) {
    const wrappedStreamFn = createStreamFnWithExtraParams(ctx.agent.streamFn, ctx.effectiveExtraParams, ctx.provider, ctx.model);
    if (wrappedStreamFn) {
        logger_js_1.log.debug(`applying extraParams to agent streamFn for ${ctx.provider}/${ctx.modelId}`);
        ctx.agent.streamFn = wrappedStreamFn;
    }
    if ((0, moonshot_stream_wrappers_js_1.shouldApplySiliconFlowThinkingOffCompat)({
        provider: ctx.provider,
        modelId: ctx.modelId,
        thinkingLevel: ctx.thinkingLevel,
    })) {
        logger_js_1.log.debug(`normalizing thinking=off to thinking=null for SiliconFlow compatibility (${ctx.provider}/${ctx.modelId})`);
        ctx.agent.streamFn = (0, moonshot_stream_wrappers_js_1.createSiliconFlowThinkingWrapper)(ctx.agent.streamFn);
    }
}
function applyPostPluginStreamWrappers(ctx) {
    ctx.agent.streamFn = (0, proxy_stream_wrappers_js_1.createOpenRouterSystemCacheWrapper)(ctx.agent.streamFn);
    ctx.agent.streamFn = (0, openai_stream_wrappers_js_1.createOpenAIStringContentWrapper)(ctx.agent.streamFn);
    if (!ctx.providerWrapperHandled) {
        // Guard Google-family payloads against invalid negative thinking budgets
        // emitted by upstream model-ID heuristics for Gemini 3.1 variants.
        ctx.agent.streamFn = (0, google_stream_wrappers_js_1.createGoogleThinkingPayloadWrapper)(ctx.agent.streamFn, ctx.thinkingLevel);
        // Work around upstream pi-ai hardcoding `store: false` for Responses API.
        // Force `store=true` for direct OpenAI Responses models and auto-enable
        // server-side compaction for compatible Responses payloads.
        ctx.agent.streamFn = (0, openai_stream_wrappers_js_1.createOpenAIResponsesContextManagementWrapper)(ctx.agent.streamFn, ctx.effectiveExtraParams);
    }
    // MiniMax's Anthropic-compatible stream can leak reasoning_content into the
    // visible reply path because it does not emit native Anthropic thinking
    // blocks. Disable thinking unless an earlier wrapper already set it.
    ctx.agent.streamFn = (0, minimax_stream_wrappers_js_1.createMinimaxThinkingDisabledWrapper)(ctx.agent.streamFn);
    const rawParallelToolCalls = resolveAliasedParamValue([ctx.resolvedExtraParams, ctx.override], "parallel_tool_calls", "parallelToolCalls");
    if (rawParallelToolCalls === undefined) {
        return;
    }
    if (typeof rawParallelToolCalls === "boolean") {
        ctx.agent.streamFn = createParallelToolCallsWrapper(ctx.agent.streamFn, rawParallelToolCalls);
        return;
    }
    if (rawParallelToolCalls === null) {
        logger_js_1.log.debug("parallel_tool_calls suppressed by null override, skipping injection");
        return;
    }
    const summary = typeof rawParallelToolCalls === "string" ? rawParallelToolCalls : typeof rawParallelToolCalls;
    logger_js_1.log.warn(`ignoring invalid parallel_tool_calls param: ${summary}`);
}
/**
 * Apply extra params (like temperature) to an agent's streamFn.
 * Also applies verified provider-specific request wrappers, such as OpenRouter attribution.
 *
 * @internal Exported for testing
 */
function applyExtraParamsToAgent(agent, cfg, provider, modelId, extraParamsOverride, thinkingLevel, agentId, workspaceDir, model, agentDir) {
    const resolvedExtraParams = resolveExtraParams({
        cfg,
        provider,
        modelId,
        agentId,
    });
    const override = extraParamsOverride && Object.keys(extraParamsOverride).length > 0
        ? Object.fromEntries(Object.entries(extraParamsOverride).filter(([, value]) => value !== undefined))
        : undefined;
    const effectiveExtraParams = resolvePreparedExtraParams({
        cfg,
        provider,
        modelId,
        extraParamsOverride,
        thinkingLevel,
        agentId,
        resolvedExtraParams,
    });
    const wrapperContext = {
        agent,
        cfg,
        provider,
        modelId,
        agentDir,
        workspaceDir,
        thinkingLevel,
        model,
        effectiveExtraParams,
        resolvedExtraParams,
        override,
    };
    const providerStreamBase = agent.streamFn;
    const pluginWrappedStreamFn = providerRuntimeDeps.wrapProviderStreamFn({
        provider,
        config: cfg,
        context: {
            config: cfg,
            provider,
            modelId,
            extraParams: effectiveExtraParams,
            thinkingLevel,
            model,
            streamFn: providerStreamBase,
        },
    });
    agent.streamFn = pluginWrappedStreamFn ?? providerStreamBase;
    // Apply caller/config extra params outside provider defaults so explicit values
    // like `openaiWsWarmup=false` can override provider-added defaults.
    applyPrePluginStreamWrappers(wrapperContext);
    const providerWrapperHandled = pluginWrappedStreamFn !== undefined && pluginWrappedStreamFn !== providerStreamBase;
    applyPostPluginStreamWrappers({
        ...wrapperContext,
        providerWrapperHandled,
    });
    return { effectiveExtraParams };
}
