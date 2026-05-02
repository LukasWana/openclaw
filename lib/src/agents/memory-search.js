"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMemorySearchConfig = resolveMemorySearchConfig;
exports.resolveMemorySearchSyncConfig = resolveMemorySearchSyncConfig;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const multimodal_js_1 = require("../memory-host-sdk/multimodal.js");
const memory_embedding_providers_js_1 = require("../plugins/memory-embedding-providers.js");
const utils_js_1 = require("../utils.js");
const agent_scope_js_1 = require("./agent-scope.js");
const DEFAULT_CHUNK_TOKENS = 400;
const DEFAULT_CHUNK_OVERLAP = 80;
const DEFAULT_WATCH_DEBOUNCE_MS = 1500;
const DEFAULT_SESSION_DELTA_BYTES = 100000;
const DEFAULT_SESSION_DELTA_MESSAGES = 50;
const DEFAULT_MAX_RESULTS = 6;
const DEFAULT_MIN_SCORE = 0.35;
const DEFAULT_HYBRID_ENABLED = true;
const DEFAULT_HYBRID_VECTOR_WEIGHT = 0.7;
const DEFAULT_HYBRID_TEXT_WEIGHT = 0.3;
const DEFAULT_HYBRID_CANDIDATE_MULTIPLIER = 4;
const DEFAULT_MMR_ENABLED = false;
const DEFAULT_MMR_LAMBDA = 0.7;
const DEFAULT_TEMPORAL_DECAY_ENABLED = false;
const DEFAULT_TEMPORAL_DECAY_HALF_LIFE_DAYS = 30;
const DEFAULT_CACHE_ENABLED = true;
const DEFAULT_SOURCES = ["memory"];
function normalizeSources(sources, sessionMemoryEnabled) {
    const normalized = new Set();
    const input = sources?.length ? sources : DEFAULT_SOURCES;
    for (const source of input) {
        if (source === "memory") {
            normalized.add("memory");
        }
        if (source === "sessions" && sessionMemoryEnabled) {
            normalized.add("sessions");
        }
    }
    if (normalized.size === 0) {
        normalized.add("memory");
    }
    return Array.from(normalized);
}
function resolveStorePath(agentId, raw) {
    const stateDir = (0, paths_js_1.resolveStateDir)(process.env, node_os_1.default.homedir);
    const fallback = node_path_1.default.join(stateDir, "memory", `${agentId}.sqlite`);
    if (!raw) {
        return fallback;
    }
    const withToken = raw.includes("{agentId}") ? raw.replaceAll("{agentId}", agentId) : raw;
    return (0, utils_js_1.resolveUserPath)(withToken);
}
function mergeConfig(defaults, overrides, agentId) {
    const enabled = overrides?.enabled ?? defaults?.enabled ?? true;
    const sessionMemory = overrides?.experimental?.sessionMemory ?? defaults?.experimental?.sessionMemory ?? false;
    const provider = overrides?.provider ?? defaults?.provider ?? "auto";
    const primaryAdapter = provider === "auto" ? undefined : (0, memory_embedding_providers_js_1.getMemoryEmbeddingProvider)(provider);
    const defaultRemote = defaults?.remote;
    const overrideRemote = overrides?.remote;
    const fallback = overrides?.fallback ?? defaults?.fallback ?? "none";
    const fallbackAdapter = fallback && fallback !== "none" ? (0, memory_embedding_providers_js_1.getMemoryEmbeddingProvider)(fallback) : undefined;
    const hasRemoteConfig = Boolean(overrideRemote?.baseUrl ||
        overrideRemote?.apiKey ||
        overrideRemote?.headers ||
        defaultRemote?.baseUrl ||
        defaultRemote?.apiKey ||
        defaultRemote?.headers);
    const includeRemote = hasRemoteConfig ||
        provider === "auto" ||
        primaryAdapter?.transport !== "local" ||
        fallbackAdapter?.transport === "remote";
    const batch = {
        enabled: overrideRemote?.batch?.enabled ?? defaultRemote?.batch?.enabled ?? false,
        wait: overrideRemote?.batch?.wait ?? defaultRemote?.batch?.wait ?? true,
        concurrency: Math.max(1, overrideRemote?.batch?.concurrency ?? defaultRemote?.batch?.concurrency ?? 2),
        pollIntervalMs: overrideRemote?.batch?.pollIntervalMs ?? defaultRemote?.batch?.pollIntervalMs ?? 2000,
        timeoutMinutes: overrideRemote?.batch?.timeoutMinutes ?? defaultRemote?.batch?.timeoutMinutes ?? 60,
    };
    const remote = includeRemote
        ? {
            baseUrl: overrideRemote?.baseUrl ?? defaultRemote?.baseUrl,
            apiKey: overrideRemote?.apiKey ?? defaultRemote?.apiKey,
            headers: overrideRemote?.headers ?? defaultRemote?.headers,
            batch,
        }
        : undefined;
    const modelDefault = provider === "auto" ? undefined : primaryAdapter?.defaultModel;
    const model = overrides?.model ?? defaults?.model ?? modelDefault ?? "";
    const outputDimensionality = overrides?.outputDimensionality ?? defaults?.outputDimensionality;
    const local = {
        modelPath: overrides?.local?.modelPath ?? defaults?.local?.modelPath,
        modelCacheDir: overrides?.local?.modelCacheDir ?? defaults?.local?.modelCacheDir,
    };
    const sources = normalizeSources(overrides?.sources ?? defaults?.sources, sessionMemory);
    const rawPaths = [...(defaults?.extraPaths ?? []), ...(overrides?.extraPaths ?? [])]
        .map((value) => value.trim())
        .filter(Boolean);
    const extraPaths = Array.from(new Set(rawPaths));
    const multimodal = (0, multimodal_js_1.normalizeMemoryMultimodalSettings)({
        enabled: overrides?.multimodal?.enabled ?? defaults?.multimodal?.enabled,
        modalities: overrides?.multimodal?.modalities ?? defaults?.multimodal?.modalities,
        maxFileBytes: overrides?.multimodal?.maxFileBytes ?? defaults?.multimodal?.maxFileBytes,
    });
    const vector = {
        enabled: overrides?.store?.vector?.enabled ?? defaults?.store?.vector?.enabled ?? true,
        extensionPath: overrides?.store?.vector?.extensionPath ?? defaults?.store?.vector?.extensionPath,
    };
    const fts = {
        tokenizer: overrides?.store?.fts?.tokenizer ?? defaults?.store?.fts?.tokenizer ?? "unicode61",
    };
    const store = {
        driver: overrides?.store?.driver ?? defaults?.store?.driver ?? "sqlite",
        path: resolveStorePath(agentId, overrides?.store?.path ?? defaults?.store?.path),
        fts,
        vector,
    };
    const chunking = {
        tokens: overrides?.chunking?.tokens ?? defaults?.chunking?.tokens ?? DEFAULT_CHUNK_TOKENS,
        overlap: overrides?.chunking?.overlap ?? defaults?.chunking?.overlap ?? DEFAULT_CHUNK_OVERLAP,
    };
    const sync = resolveSyncConfig(defaults, overrides);
    const query = {
        maxResults: overrides?.query?.maxResults ?? defaults?.query?.maxResults ?? DEFAULT_MAX_RESULTS,
        minScore: overrides?.query?.minScore ?? defaults?.query?.minScore ?? DEFAULT_MIN_SCORE,
    };
    const hybrid = {
        enabled: overrides?.query?.hybrid?.enabled ??
            defaults?.query?.hybrid?.enabled ??
            DEFAULT_HYBRID_ENABLED,
        vectorWeight: overrides?.query?.hybrid?.vectorWeight ??
            defaults?.query?.hybrid?.vectorWeight ??
            DEFAULT_HYBRID_VECTOR_WEIGHT,
        textWeight: overrides?.query?.hybrid?.textWeight ??
            defaults?.query?.hybrid?.textWeight ??
            DEFAULT_HYBRID_TEXT_WEIGHT,
        candidateMultiplier: overrides?.query?.hybrid?.candidateMultiplier ??
            defaults?.query?.hybrid?.candidateMultiplier ??
            DEFAULT_HYBRID_CANDIDATE_MULTIPLIER,
        mmr: {
            enabled: overrides?.query?.hybrid?.mmr?.enabled ??
                defaults?.query?.hybrid?.mmr?.enabled ??
                DEFAULT_MMR_ENABLED,
            lambda: overrides?.query?.hybrid?.mmr?.lambda ??
                defaults?.query?.hybrid?.mmr?.lambda ??
                DEFAULT_MMR_LAMBDA,
        },
        temporalDecay: {
            enabled: overrides?.query?.hybrid?.temporalDecay?.enabled ??
                defaults?.query?.hybrid?.temporalDecay?.enabled ??
                DEFAULT_TEMPORAL_DECAY_ENABLED,
            halfLifeDays: overrides?.query?.hybrid?.temporalDecay?.halfLifeDays ??
                defaults?.query?.hybrid?.temporalDecay?.halfLifeDays ??
                DEFAULT_TEMPORAL_DECAY_HALF_LIFE_DAYS,
        },
    };
    const cache = {
        enabled: overrides?.cache?.enabled ?? defaults?.cache?.enabled ?? DEFAULT_CACHE_ENABLED,
        maxEntries: overrides?.cache?.maxEntries ?? defaults?.cache?.maxEntries,
    };
    const overlap = (0, utils_js_1.clampNumber)(chunking.overlap, 0, Math.max(0, chunking.tokens - 1));
    const minScore = (0, utils_js_1.clampNumber)(query.minScore, 0, 1);
    const vectorWeight = (0, utils_js_1.clampNumber)(hybrid.vectorWeight, 0, 1);
    const textWeight = (0, utils_js_1.clampNumber)(hybrid.textWeight, 0, 1);
    const sum = vectorWeight + textWeight;
    const normalizedVectorWeight = sum > 0 ? vectorWeight / sum : DEFAULT_HYBRID_VECTOR_WEIGHT;
    const normalizedTextWeight = sum > 0 ? textWeight / sum : DEFAULT_HYBRID_TEXT_WEIGHT;
    const candidateMultiplier = (0, utils_js_1.clampInt)(hybrid.candidateMultiplier, 1, 20);
    const temporalDecayHalfLifeDays = Math.max(1, Math.floor(Number.isFinite(hybrid.temporalDecay.halfLifeDays)
        ? hybrid.temporalDecay.halfLifeDays
        : DEFAULT_TEMPORAL_DECAY_HALF_LIFE_DAYS));
    const deltaBytes = (0, utils_js_1.clampInt)(sync.sessions.deltaBytes, 0, Number.MAX_SAFE_INTEGER);
    const deltaMessages = (0, utils_js_1.clampInt)(sync.sessions.deltaMessages, 0, Number.MAX_SAFE_INTEGER);
    const postCompactionForce = sync.sessions.postCompactionForce;
    return {
        enabled,
        sources,
        extraPaths,
        multimodal,
        provider,
        remote,
        experimental: {
            sessionMemory,
        },
        fallback,
        model,
        outputDimensionality,
        local,
        store,
        chunking: { tokens: Math.max(1, chunking.tokens), overlap },
        sync: {
            ...sync,
            sessions: {
                deltaBytes,
                deltaMessages,
                postCompactionForce,
            },
        },
        query: {
            ...query,
            minScore,
            hybrid: {
                enabled: hybrid.enabled,
                vectorWeight: normalizedVectorWeight,
                textWeight: normalizedTextWeight,
                candidateMultiplier,
                mmr: {
                    enabled: hybrid.mmr.enabled,
                    lambda: Number.isFinite(hybrid.mmr.lambda)
                        ? Math.max(0, Math.min(1, hybrid.mmr.lambda))
                        : DEFAULT_MMR_LAMBDA,
                },
                temporalDecay: {
                    enabled: hybrid.temporalDecay.enabled,
                    halfLifeDays: temporalDecayHalfLifeDays,
                },
            },
        },
        cache: {
            enabled: cache.enabled,
            maxEntries: typeof cache.maxEntries === "number" && Number.isFinite(cache.maxEntries)
                ? Math.max(1, Math.floor(cache.maxEntries))
                : undefined,
        },
    };
}
function resolveSyncConfig(defaults, overrides) {
    return {
        onSessionStart: overrides?.sync?.onSessionStart ?? defaults?.sync?.onSessionStart ?? true,
        onSearch: overrides?.sync?.onSearch ?? defaults?.sync?.onSearch ?? true,
        watch: overrides?.sync?.watch ?? defaults?.sync?.watch ?? true,
        watchDebounceMs: overrides?.sync?.watchDebounceMs ??
            defaults?.sync?.watchDebounceMs ??
            DEFAULT_WATCH_DEBOUNCE_MS,
        intervalMinutes: overrides?.sync?.intervalMinutes ?? defaults?.sync?.intervalMinutes ?? 0,
        sessions: {
            deltaBytes: overrides?.sync?.sessions?.deltaBytes ??
                defaults?.sync?.sessions?.deltaBytes ??
                DEFAULT_SESSION_DELTA_BYTES,
            deltaMessages: overrides?.sync?.sessions?.deltaMessages ??
                defaults?.sync?.sessions?.deltaMessages ??
                DEFAULT_SESSION_DELTA_MESSAGES,
            postCompactionForce: overrides?.sync?.sessions?.postCompactionForce ??
                defaults?.sync?.sessions?.postCompactionForce ??
                true,
        },
    };
}
function resolveMemorySearchConfig(cfg, agentId) {
    const defaults = cfg.agents?.defaults?.memorySearch;
    const overrides = (0, agent_scope_js_1.resolveAgentConfig)(cfg, agentId)?.memorySearch;
    const resolved = mergeConfig(defaults, overrides, agentId);
    if (!resolved.enabled) {
        return null;
    }
    const multimodalActive = (0, multimodal_js_1.isMemoryMultimodalEnabled)(resolved.multimodal);
    const multimodalProvider = resolved.provider === "auto" ? undefined : (0, memory_embedding_providers_js_1.getMemoryEmbeddingProvider)(resolved.provider);
    // Config resolution is a startup/doctor hot path; only validate adapters
    // already registered by the active runtime instead of cold-loading plugins.
    if (multimodalActive &&
        multimodalProvider &&
        !(multimodalProvider.supportsMultimodalEmbeddings?.({ model: resolved.model }) ?? false)) {
        throw new Error("agents.*.memorySearch.multimodal requires a provider adapter that supports multimodal embeddings for the configured model.");
    }
    if (multimodalActive && resolved.fallback !== "none") {
        throw new Error('agents.*.memorySearch.multimodal does not support memorySearch.fallback. Set fallback to "none".');
    }
    return resolved;
}
function resolveMemorySearchSyncConfig(cfg, agentId) {
    const defaults = cfg.agents?.defaults?.memorySearch;
    const overrides = (0, agent_scope_js_1.resolveAgentConfig)(cfg, agentId)?.memorySearch;
    const enabled = overrides?.enabled ?? defaults?.enabled ?? true;
    if (!enabled) {
        return null;
    }
    return resolveSyncConfig(defaults, overrides);
}
