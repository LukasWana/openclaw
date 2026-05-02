"use strict";
// Lazy-load pi-coding-agent model metadata so we can infer context windows when
// the agent reports a model id. This includes custom models.json entries.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANTHROPIC_CONTEXT_1M_TOKENS = exports.resetContextWindowCacheForTest = void 0;
exports.applyDiscoveredContextWindows = applyDiscoveredContextWindows;
exports.applyConfiguredContextWindows = applyConfiguredContextWindows;
exports.lookupContextTokens = lookupContextTokens;
exports.resolveContextTokensForModel = resolveContextTokensForModel;
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const backoff_js_1 = require("../infra/backoff.js");
const cli_root_options_js_1 = require("../infra/cli-root-options.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_paths_js_1 = require("./agent-paths.js");
const context_cache_js_1 = require("./context-cache.js");
const context_runtime_state_js_1 = require("./context-runtime-state.js");
const model_selection_js_1 = require("./model-selection.js");
var context_runtime_state_js_2 = require("./context-runtime-state.js");
Object.defineProperty(exports, "resetContextWindowCacheForTest", { enumerable: true, get: function () { return context_runtime_state_js_2.resetContextWindowCacheForTest; } });
const ANTHROPIC_1M_MODEL_PREFIXES = ["claude-opus-4", "claude-sonnet-4"];
exports.ANTHROPIC_CONTEXT_1M_TOKENS = 1048576;
const CONFIG_LOAD_RETRY_POLICY = {
    initialMs: 1000,
    maxMs: 60000,
    factor: 2,
    jitter: 0,
};
function applyDiscoveredContextWindows(params) {
    for (const model of params.models) {
        if (!model?.id) {
            continue;
        }
        const contextTokens = typeof model.contextTokens === "number"
            ? Math.trunc(model.contextTokens)
            : typeof model.contextWindow === "number"
                ? Math.trunc(model.contextWindow)
                : undefined;
        if (!contextTokens || contextTokens <= 0) {
            continue;
        }
        const existing = params.cache.get(model.id);
        // Cache the most conservative effective limit. Provider/runtime callers that
        // know the active provider should still prefer qualified lookups first.
        if (existing === undefined || contextTokens < existing) {
            params.cache.set(model.id, contextTokens);
        }
    }
}
function applyConfiguredContextWindows(params) {
    const providers = params.modelsConfig?.providers;
    if (!providers || typeof providers !== "object") {
        return;
    }
    for (const provider of Object.values(providers)) {
        if (!Array.isArray(provider?.models)) {
            continue;
        }
        for (const model of provider.models) {
            const modelId = typeof model?.id === "string" ? model.id : undefined;
            const contextTokens = typeof model?.contextTokens === "number"
                ? model.contextTokens
                : typeof model?.contextWindow === "number"
                    ? model.contextWindow
                    : undefined;
            if (!modelId || !contextTokens || contextTokens <= 0) {
                continue;
            }
            params.cache.set(modelId, contextTokens);
        }
    }
}
function loadModelsConfigRuntime() {
    context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.modelsConfigRuntimePromise ?? (context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.modelsConfigRuntimePromise = Promise.resolve().then(() => __importStar(require("./models-config.runtime.js"))));
    return context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.modelsConfigRuntimePromise;
}
function isLikelyOpenClawCliProcess(argv = process.argv) {
    const entryBasename = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(argv[1] ?? ""));
    return (entryBasename === "openclaw" ||
        entryBasename === "openclaw.mjs" ||
        entryBasename === "entry.js" ||
        entryBasename === "entry.mjs");
}
function getCommandPathFromArgv(argv) {
    const args = argv.slice(2);
    const tokens = [];
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (!arg || arg === cli_root_options_js_1.FLAG_TERMINATOR) {
            break;
        }
        const consumed = (0, cli_root_options_js_1.consumeRootOptionToken)(args, i);
        if (consumed > 0) {
            i += consumed - 1;
            continue;
        }
        if (arg.startsWith("-")) {
            continue;
        }
        tokens.push(arg);
        if (tokens.length >= 2) {
            break;
        }
    }
    return tokens;
}
const SKIP_EAGER_WARMUP_PRIMARY_COMMANDS = new Set([
    "agent",
    "backup",
    "completion",
    "config",
    "directory",
    "doctor",
    "gateway",
    "health",
    "hooks",
    "logs",
    "models",
    "plugins",
    "secrets",
    "status",
    "update",
    "webhooks",
]);
function shouldEagerWarmContextWindowCache(argv = process.argv) {
    // Keep this gate tied to the real OpenClaw CLI entrypoints.
    //
    // This module can also land inside shared dist chunks that are imported from
    // plugin-sdk/library surfaces during smoke tests and plugin loading. If we do
    // eager warmup for those generic Node script imports, merely importing the
    // built plugin-sdk can call ensureOpenClawModelsJson(), which cascades into
    // plugin discovery and breaks dist/source singleton assumptions.
    if (!isLikelyOpenClawCliProcess(argv)) {
        return false;
    }
    const [primary] = getCommandPathFromArgv(argv);
    return Boolean(primary) && !SKIP_EAGER_WARMUP_PRIMARY_COMMANDS.has(primary);
}
function primeConfiguredContextWindows() {
    if (context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configuredConfig) {
        applyConfiguredContextWindows({
            cache: context_cache_js_1.MODEL_CONTEXT_TOKEN_CACHE,
            modelsConfig: context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configuredConfig.models,
        });
        return context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configuredConfig;
    }
    if (Date.now() < context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.nextConfigLoadAttemptAtMs) {
        return undefined;
    }
    try {
        const cfg = (0, config_js_1.loadConfig)();
        applyConfiguredContextWindows({
            cache: context_cache_js_1.MODEL_CONTEXT_TOKEN_CACHE,
            modelsConfig: cfg.models,
        });
        context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configuredConfig = cfg;
        context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configLoadFailures = 0;
        context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.nextConfigLoadAttemptAtMs = 0;
        return cfg;
    }
    catch {
        context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configLoadFailures += 1;
        const backoffMs = (0, backoff_js_1.computeBackoff)(CONFIG_LOAD_RETRY_POLICY, context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.configLoadFailures);
        context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.nextConfigLoadAttemptAtMs = Date.now() + backoffMs;
        // If config can't be loaded, leave cache empty and retry after backoff.
        return undefined;
    }
}
function ensureContextWindowCacheLoaded() {
    if (context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.loadPromise) {
        return context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.loadPromise;
    }
    const cfg = primeConfiguredContextWindows();
    if (!cfg) {
        return Promise.resolve();
    }
    context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.loadPromise = (async () => {
        try {
            await (await loadModelsConfigRuntime()).ensureOpenClawModelsJson(cfg);
        }
        catch {
            // Continue with best-effort discovery/overrides.
        }
        try {
            const { discoverAuthStorage, discoverModels } = await Promise.resolve().then(() => __importStar(require("./pi-model-discovery-runtime.js")));
            const agentDir = (0, agent_paths_js_1.resolveOpenClawAgentDir)();
            const authStorage = discoverAuthStorage(agentDir);
            const modelRegistry = discoverModels(authStorage, agentDir);
            const models = typeof modelRegistry.getAvailable === "function"
                ? modelRegistry.getAvailable()
                : modelRegistry.getAll();
            applyDiscoveredContextWindows({
                cache: context_cache_js_1.MODEL_CONTEXT_TOKEN_CACHE,
                models,
            });
        }
        catch {
            // If model discovery fails, continue with config overrides only.
        }
        applyConfiguredContextWindows({
            cache: context_cache_js_1.MODEL_CONTEXT_TOKEN_CACHE,
            modelsConfig: cfg.models,
        });
    })().catch(() => {
        // Keep lookup best-effort.
    });
    return context_runtime_state_js_1.CONTEXT_WINDOW_RUNTIME_STATE.loadPromise;
}
function lookupContextTokens(modelId, options) {
    if (!modelId) {
        return undefined;
    }
    if (options?.allowAsyncLoad === false) {
        // Read-only callers still need synchronous config-backed overrides, but they
        // should not start background model discovery or models.json writes.
        primeConfiguredContextWindows();
    }
    else {
        // Best-effort: kick off loading on demand, but don't block lookups.
        void ensureContextWindowCacheLoaded();
    }
    return (0, context_cache_js_1.lookupCachedContextTokens)(modelId);
}
if (shouldEagerWarmContextWindowCache()) {
    // Keep startup warmth for the real CLI, but avoid import-time side effects
    // when this module is pulled in through library/plugin-sdk surfaces.
    void ensureContextWindowCacheLoaded();
}
function resolveConfiguredModelParams(cfg, provider, model) {
    const models = cfg?.agents?.defaults?.models;
    if (!models) {
        return undefined;
    }
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(`${provider}/${model}`);
    for (const [rawKey, entry] of Object.entries(models)) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawKey) === key) {
            const params = entry?.params;
            return params && typeof params === "object" ? params : undefined;
        }
    }
    return undefined;
}
function resolveProviderModelRef(params) {
    const modelRaw = params.model?.trim();
    if (!modelRaw) {
        return undefined;
    }
    const providerRaw = params.provider?.trim();
    if (providerRaw) {
        const provider = (0, model_selection_js_1.normalizeProviderId)(providerRaw);
        if (!provider) {
            return undefined;
        }
        return { provider, model: modelRaw };
    }
    const slash = modelRaw.indexOf("/");
    if (slash <= 0) {
        return undefined;
    }
    const provider = (0, model_selection_js_1.normalizeProviderId)(modelRaw.slice(0, slash));
    const model = modelRaw.slice(slash + 1).trim();
    if (!provider || !model) {
        return undefined;
    }
    return { provider, model };
}
// Look up an explicit runtime context cap for a specific provider+model
// directly from config, without going through the shared discovery cache.
// This avoids the cache keyspace collision where "provider/model" synthetic
// keys overlap with raw slash-containing model IDs (e.g. OpenRouter's
// "google/gemini-2.5-pro" stored as a raw catalog entry).
function resolveConfiguredProviderContextTokens(cfg, provider, model) {
    const providers = cfg?.models?.providers;
    if (!providers) {
        return undefined;
    }
    // Mirror the lookup order in pi-embedded-runner/model.ts: exact key first,
    // then normalized fallback. This prevents alias collisions from picking the
    // wrong configured cap based on Object.entries iteration order.
    function findContextTokens(matchProviderId) {
        for (const [providerId, providerConfig] of Object.entries(providers)) {
            if (!matchProviderId(providerId)) {
                continue;
            }
            if (!Array.isArray(providerConfig?.models)) {
                continue;
            }
            for (const m of providerConfig.models) {
                const contextTokens = typeof m?.contextTokens === "number"
                    ? m.contextTokens
                    : typeof m?.contextWindow === "number"
                        ? m.contextWindow
                        : undefined;
                if (typeof m?.id === "string" &&
                    m.id === model &&
                    typeof contextTokens === "number" &&
                    contextTokens > 0) {
                    return contextTokens;
                }
            }
        }
        return undefined;
    }
    // 1. Exact match (case-insensitive, no alias expansion).
    const exactResult = findContextTokens((id) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(id) === (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(provider));
    if (exactResult !== undefined) {
        return exactResult;
    }
    // 2. Normalized fallback: covers alias keys such as "z.ai" → "zai".
    const normalizedProvider = (0, model_selection_js_1.normalizeProviderId)(provider);
    return findContextTokens((id) => (0, model_selection_js_1.normalizeProviderId)(id) === normalizedProvider);
}
function isAnthropic1MModel(provider, model) {
    if (provider !== "anthropic") {
        return false;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model);
    const modelId = normalized.includes("/")
        ? (normalized.split("/").at(-1) ?? normalized)
        : normalized;
    return ANTHROPIC_1M_MODEL_PREFIXES.some((prefix) => modelId.startsWith(prefix));
}
function resolveContextTokensForModel(params) {
    if (typeof params.contextTokensOverride === "number" && params.contextTokensOverride > 0) {
        return params.contextTokensOverride;
    }
    const ref = resolveProviderModelRef({
        provider: params.provider,
        model: params.model,
    });
    const explicitProvider = params.provider?.trim();
    if (ref) {
        const modelParams = resolveConfiguredModelParams(params.cfg, ref.provider, ref.model);
        if (modelParams?.context1m === true && isAnthropic1MModel(ref.provider, ref.model)) {
            return exports.ANTHROPIC_CONTEXT_1M_TOKENS;
        }
        // Only do the config direct scan when the caller explicitly passed a
        // provider. When provider is inferred from a slash in the model string
        // (e.g. "google/gemini-2.5-pro" → ref.provider = "google"), the model ID
        // may belong to a DIFFERENT provider (e.g. an OpenRouter session). Scanning
        // cfg.models.providers.google in that case would return Google's configured
        // window and misreport context limits for the OpenRouter session.
        // See status.ts log-usage fallback which calls with only { model } set.
        if (explicitProvider) {
            const configuredWindow = resolveConfiguredProviderContextTokens(params.cfg, explicitProvider, ref.model);
            if (configuredWindow !== undefined) {
                return configuredWindow;
            }
        }
    }
    // When provider is explicitly given and the model ID is bare (no slash),
    // try the provider-qualified cache key BEFORE the bare key.  Discovery
    // entries are stored under qualified IDs (e.g. "google-gemini-cli/
    // gemini-3.1-pro-preview → 1M"), while the bare key may hold a cross-
    // provider minimum (128k).  Returning the qualified entry gives the correct
    // provider-specific window for /status and session context-token persistence.
    //
    // Guard: only when params.provider is explicit (not inferred from a slash in
    // the model string). For model-only callers (e.g. status.ts log-usage
    // fallback with model="google/gemini-2.5-pro"), the inferred provider would
    // construct "google/gemini-2.5-pro" as the qualified key which accidentally
    // matches OpenRouter's raw discovery entry — the bare lookup is correct there.
    if (params.provider && ref && !ref.model.includes("/")) {
        const qualifiedResult = lookupContextTokens(`${(0, model_selection_js_1.normalizeProviderId)(ref.provider)}/${ref.model}`, { allowAsyncLoad: params.allowAsyncLoad });
        if (qualifiedResult !== undefined) {
            return qualifiedResult;
        }
    }
    // Bare key fallback.  For model-only calls with slash-containing IDs
    // (e.g. "google/gemini-2.5-pro") this IS the raw discovery cache key.
    const bareResult = lookupContextTokens(params.model, {
        allowAsyncLoad: params.allowAsyncLoad,
    });
    if (bareResult !== undefined) {
        return bareResult;
    }
    // When provider is implicit, try qualified as a last resort so inferred
    // provider/model pairs (e.g. model="google-gemini-cli/gemini-3.1-pro")
    // still find discovery entries stored under that qualified ID.
    if (!params.provider && ref && !ref.model.includes("/")) {
        const qualifiedResult = lookupContextTokens(`${(0, model_selection_js_1.normalizeProviderId)(ref.provider)}/${ref.model}`, { allowAsyncLoad: params.allowAsyncLoad });
        if (qualifiedResult !== undefined) {
            return qualifiedResult;
        }
    }
    return params.fallbackContextTokens;
}
