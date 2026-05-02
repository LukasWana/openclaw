"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensurePiCompactionReserveTokens = void 0;
exports.buildEmbeddedExtensionFactories = buildEmbeddedExtensionFactories;
const context_window_guard_js_1 = require("../context-window-guard.js");
const defaults_js_1 = require("../defaults.js");
const compaction_safeguard_runtime_js_1 = require("../pi-hooks/compaction-safeguard-runtime.js");
const compaction_safeguard_js_1 = __importDefault(require("../pi-hooks/compaction-safeguard.js"));
const context_pruning_js_1 = __importDefault(require("../pi-hooks/context-pruning.js"));
const runtime_js_1 = require("../pi-hooks/context-pruning/runtime.js");
const settings_js_1 = require("../pi-hooks/context-pruning/settings.js");
const tools_js_1 = require("../pi-hooks/context-pruning/tools.js");
const pi_settings_js_1 = require("../pi-settings.js");
Object.defineProperty(exports, "ensurePiCompactionReserveTokens", { enumerable: true, get: function () { return pi_settings_js_1.ensurePiCompactionReserveTokens; } });
const transcript_policy_js_1 = require("../transcript-policy.js");
const cache_ttl_js_1 = require("./cache-ttl.js");
function resolveContextWindowTokens(params) {
    return (0, context_window_guard_js_1.resolveContextWindowInfo)({
        cfg: params.cfg,
        provider: params.provider,
        modelId: params.modelId,
        modelContextTokens: params.model?.contextTokens,
        modelContextWindow: params.model?.contextWindow,
        defaultTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
    }).tokens;
}
function buildContextPruningFactory(params) {
    const raw = params.cfg?.agents?.defaults?.contextPruning;
    if (raw?.mode !== "cache-ttl") {
        return undefined;
    }
    if (!(0, cache_ttl_js_1.isCacheTtlEligibleProvider)(params.provider, params.modelId, params.model?.api)) {
        return undefined;
    }
    const settings = (0, settings_js_1.computeEffectiveSettings)(raw);
    if (!settings) {
        return undefined;
    }
    const transcriptPolicy = (0, transcript_policy_js_1.resolveTranscriptPolicy)({
        modelApi: params.model?.api,
        provider: params.provider,
        modelId: params.modelId,
    });
    (0, runtime_js_1.setContextPruningRuntime)(params.sessionManager, {
        settings,
        contextWindowTokens: resolveContextWindowTokens(params),
        isToolPrunable: (0, tools_js_1.makeToolPrunablePredicate)(settings.tools),
        dropThinkingBlocks: transcriptPolicy.dropThinkingBlocks,
        lastCacheTouchAt: (0, cache_ttl_js_1.readLastCacheTtlTimestamp)(params.sessionManager, {
            provider: params.provider,
            modelId: params.modelId,
        }),
    });
    return context_pruning_js_1.default;
}
function resolveCompactionMode(cfg) {
    const compaction = cfg?.agents?.defaults?.compaction;
    // A registered compaction provider requires the safeguard extension path
    if (compaction?.provider) {
        return "safeguard";
    }
    return compaction?.mode === "safeguard" ? "safeguard" : "default";
}
function buildEmbeddedExtensionFactories(params) {
    const factories = [];
    if (resolveCompactionMode(params.cfg) === "safeguard") {
        const compactionCfg = params.cfg?.agents?.defaults?.compaction;
        const qualityGuardCfg = compactionCfg?.qualityGuard;
        const contextWindowInfo = (0, context_window_guard_js_1.resolveContextWindowInfo)({
            cfg: params.cfg,
            provider: params.provider,
            modelId: params.modelId,
            modelContextTokens: params.model?.contextTokens,
            modelContextWindow: params.model?.contextWindow,
            defaultTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
        });
        (0, compaction_safeguard_runtime_js_1.setCompactionSafeguardRuntime)(params.sessionManager, {
            maxHistoryShare: compactionCfg?.maxHistoryShare,
            contextWindowTokens: contextWindowInfo.tokens,
            identifierPolicy: compactionCfg?.identifierPolicy,
            identifierInstructions: compactionCfg?.identifierInstructions,
            customInstructions: compactionCfg?.customInstructions,
            qualityGuardEnabled: qualityGuardCfg?.enabled ?? false,
            qualityGuardMaxRetries: qualityGuardCfg?.maxRetries,
            model: params.model,
            recentTurnsPreserve: compactionCfg?.recentTurnsPreserve,
            provider: compactionCfg?.provider,
        });
        factories.push(compaction_safeguard_js_1.default);
    }
    const pruningFactory = buildContextPruningFactory(params);
    if (pruningFactory) {
        factories.push(pruningFactory);
    }
    return factories;
}
