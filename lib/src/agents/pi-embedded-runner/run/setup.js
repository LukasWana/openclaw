"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHookModelSelection = resolveHookModelSelection;
exports.resolveEffectiveRuntimeModel = resolveEffectiveRuntimeModel;
const context_window_guard_js_1 = require("../../context-window-guard.js");
const defaults_js_1 = require("../../defaults.js");
const failover_error_js_1 = require("../../failover-error.js");
const logger_js_1 = require("../logger.js");
const model_context_tokens_js_1 = require("../model-context-tokens.js");
async function resolveHookModelSelection(params) {
    let provider = params.provider;
    let modelId = params.modelId;
    let modelResolveOverride;
    let legacyBeforeAgentStartResult;
    const hookRunner = params.hookRunner;
    // Run before_model_resolve hooks early so plugins can override the
    // provider/model before resolveModel().
    //
    // Legacy compatibility: before_agent_start is also checked for override
    // fields if present. New hook takes precedence when both are set.
    if (hookRunner?.hasHooks("before_model_resolve")) {
        try {
            modelResolveOverride = await hookRunner.runBeforeModelResolve({ prompt: params.prompt }, params.hookContext);
        }
        catch (hookErr) {
            logger_js_1.log.warn(`before_model_resolve hook failed: ${String(hookErr)}`);
        }
    }
    if (hookRunner?.hasHooks("before_agent_start")) {
        try {
            legacyBeforeAgentStartResult = await hookRunner.runBeforeAgentStart({ prompt: params.prompt }, params.hookContext);
            modelResolveOverride = {
                providerOverride: modelResolveOverride?.providerOverride ?? legacyBeforeAgentStartResult?.providerOverride,
                modelOverride: modelResolveOverride?.modelOverride ?? legacyBeforeAgentStartResult?.modelOverride,
            };
        }
        catch (hookErr) {
            logger_js_1.log.warn(`before_agent_start hook (legacy model resolve path) failed: ${String(hookErr)}`);
        }
    }
    if (modelResolveOverride?.providerOverride) {
        provider = modelResolveOverride.providerOverride;
        logger_js_1.log.info(`[hooks] provider overridden to ${provider}`);
    }
    if (modelResolveOverride?.modelOverride) {
        modelId = modelResolveOverride.modelOverride;
        logger_js_1.log.info(`[hooks] model overridden to ${modelId}`);
    }
    return {
        provider,
        modelId,
        legacyBeforeAgentStartResult,
    };
}
function resolveEffectiveRuntimeModel(params) {
    const ctxInfo = (0, context_window_guard_js_1.resolveContextWindowInfo)({
        cfg: params.cfg,
        provider: params.provider,
        modelId: params.modelId,
        modelContextTokens: (0, model_context_tokens_js_1.readPiModelContextTokens)(params.runtimeModel),
        modelContextWindow: params.runtimeModel.contextWindow,
        defaultTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
    });
    // Apply contextTokens cap to model so pi-coding-agent's auto-compaction
    // threshold uses the effective limit, not the native context window.
    const effectiveModel = ctxInfo.tokens < (params.runtimeModel.contextWindow ?? Infinity)
        ? { ...params.runtimeModel, contextWindow: ctxInfo.tokens }
        : params.runtimeModel;
    const ctxGuard = (0, context_window_guard_js_1.evaluateContextWindowGuard)({
        info: ctxInfo,
        warnBelowTokens: context_window_guard_js_1.CONTEXT_WINDOW_WARN_BELOW_TOKENS,
        hardMinTokens: context_window_guard_js_1.CONTEXT_WINDOW_HARD_MIN_TOKENS,
    });
    const runtimeBaseUrl = typeof params.runtimeModel.baseUrl === "string"
        ? params.runtimeModel.baseUrl
        : undefined;
    if (ctxGuard.shouldWarn) {
        logger_js_1.log.warn((0, context_window_guard_js_1.formatContextWindowWarningMessage)({
            provider: params.provider,
            modelId: params.modelId,
            guard: ctxGuard,
            runtimeBaseUrl,
        }));
    }
    if (ctxGuard.shouldBlock) {
        const message = (0, context_window_guard_js_1.formatContextWindowBlockMessage)({
            guard: ctxGuard,
            runtimeBaseUrl,
        });
        logger_js_1.log.error(`blocked model (context window too small): ${params.provider}/${params.modelId} ctx=${ctxGuard.tokens} (min=${context_window_guard_js_1.CONTEXT_WINDOW_HARD_MIN_TOKENS}) source=${ctxGuard.source}; ${message}`);
        throw new failover_error_js_1.FailoverError(message, {
            reason: "unknown",
            provider: params.provider,
            model: params.modelId,
        });
    }
    return {
        ctxInfo,
        effectiveModel,
    };
}
