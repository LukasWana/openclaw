"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareGooglePromptCacheStreamFn = prepareGooglePromptCacheStreamFn;
const node_crypto_1 = __importDefault(require("node:crypto"));
const gemini_auth_js_1 = require("../../infra/gemini-auth.js");
const google_api_base_url_js_1 = require("../../infra/google-api-base-url.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_transport_fetch_js_1 = require("../provider-transport-fetch.js");
const stable_stringify_js_1 = require("../stable-stringify.js");
const system_prompt_cache_boundary_js_1 = require("../system-prompt-cache-boundary.js");
const transport_stream_shared_js_1 = require("../transport-stream-shared.js");
const logger_js_1 = require("./logger.js");
const prompt_cache_retention_js_1 = require("./prompt-cache-retention.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
const GOOGLE_PROMPT_CACHE_CUSTOM_TYPE = "openclaw.google-prompt-cache";
const GOOGLE_PROMPT_CACHE_RETRY_BACKOFF_MS = 10 * 60000;
const GOOGLE_PROMPT_CACHE_SHORT_REFRESH_WINDOW_MS = 30000;
const GOOGLE_PROMPT_CACHE_LONG_REFRESH_WINDOW_MS = 5 * 60000;
function resolveGooglePromptCacheTtl(cacheRetention) {
    return cacheRetention === "long" ? "3600s" : "300s";
}
function resolveGooglePromptCacheRefreshWindowMs(cacheRetention) {
    return cacheRetention === "long"
        ? GOOGLE_PROMPT_CACHE_LONG_REFRESH_WINDOW_MS
        : GOOGLE_PROMPT_CACHE_SHORT_REFRESH_WINDOW_MS;
}
function digestSystemPrompt(systemPrompt) {
    return node_crypto_1.default.createHash("sha256").update(systemPrompt).digest("hex");
}
function resolveManagedSystemPrompt(systemPrompt) {
    const stripped = typeof systemPrompt === "string" ? (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(systemPrompt) : "";
    const sanitized = (0, transport_stream_shared_js_1.sanitizeTransportPayloadText)(stripped);
    return sanitized.trim() ? sanitized : undefined;
}
function resolveExplicitCachedContent(extraParams) {
    const raw = typeof extraParams?.cachedContent === "string"
        ? extraParams.cachedContent
        : typeof extraParams?.cached_content === "string"
            ? extraParams.cached_content
            : undefined;
    const trimmed = raw?.trim();
    return trimmed ? trimmed : undefined;
}
function buildGooglePromptCacheMatchKey(params) {
    return (0, stable_stringify_js_1.stableStringify)(params);
}
function stringifyGooglePromptCacheKeyPart(value) {
    if (typeof value === "string") {
        return value;
    }
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
        return String(value);
    }
    return "";
}
function readLatestGooglePromptCacheEntry(sessionManager, matchKey) {
    try {
        const entries = sessionManager.getEntries();
        for (let i = entries.length - 1; i >= 0; i -= 1) {
            const entry = entries[i];
            if (entry?.type !== "custom" || entry?.customType !== GOOGLE_PROMPT_CACHE_CUSTOM_TYPE) {
                continue;
            }
            const data = entry.data;
            if (!data || typeof data !== "object") {
                continue;
            }
            const cacheData = data;
            const candidateKey = buildGooglePromptCacheMatchKey({
                provider: stringifyGooglePromptCacheKeyPart(cacheData.provider),
                modelId: stringifyGooglePromptCacheKeyPart(cacheData.modelId),
                modelApi: typeof cacheData.modelApi === "string" || cacheData.modelApi == null
                    ? cacheData.modelApi
                    : null,
                baseUrl: stringifyGooglePromptCacheKeyPart(cacheData.baseUrl),
                systemPromptDigest: stringifyGooglePromptCacheKeyPart(cacheData.systemPromptDigest),
            });
            if (candidateKey === matchKey) {
                return data;
            }
        }
    }
    catch {
        return null;
    }
    return null;
}
function appendGooglePromptCacheEntry(sessionManager, entry) {
    try {
        sessionManager.appendCustomEntry(GOOGLE_PROMPT_CACHE_CUSTOM_TYPE, entry);
    }
    catch {
        // ignore persistence failures
    }
}
function parseExpireTimeMs(expireTime) {
    if (!expireTime) {
        return null;
    }
    const timestamp = Date.parse(expireTime);
    return Number.isFinite(timestamp) ? timestamp : null;
}
function buildManagedContextWithoutSystemPrompt(context) {
    if (!context.systemPrompt) {
        return context;
    }
    return {
        ...context,
        systemPrompt: undefined,
    };
}
async function updateGooglePromptCacheTtl(params) {
    const response = await params.fetchImpl(`${params.baseUrl}/${params.cachedContent}?updateMask=ttl`, {
        method: "PATCH",
        headers: (0, transport_stream_shared_js_1.mergeTransportHeaders)((0, gemini_auth_js_1.parseGeminiAuth)(params.apiKey).headers, params.headers),
        body: JSON.stringify({
            ttl: resolveGooglePromptCacheTtl(params.cacheRetention),
        }),
        signal: params.signal,
    });
    if (!response.ok) {
        return null;
    }
    const json = (await response.json());
    return json;
}
async function createGooglePromptCache(params) {
    const response = await params.fetchImpl(`${params.baseUrl}/cachedContents`, {
        method: "POST",
        headers: (0, transport_stream_shared_js_1.mergeTransportHeaders)((0, gemini_auth_js_1.parseGeminiAuth)(params.apiKey).headers, params.headers),
        body: JSON.stringify({
            model: params.modelId.startsWith("models/") ? params.modelId : `models/${params.modelId}`,
            ttl: resolveGooglePromptCacheTtl(params.cacheRetention),
            systemInstruction: {
                parts: [{ text: params.systemPrompt }],
            },
        }),
        signal: params.signal,
    });
    if (!response.ok) {
        return null;
    }
    const json = (await response.json());
    const cachedContent = (0, string_coerce_js_1.normalizeOptionalString)(json.name) ?? "";
    return cachedContent ? { cachedContent, expireTime: json.expireTime } : null;
}
async function ensureGooglePromptCache(params, deps) {
    const baseUrl = (0, google_api_base_url_js_1.normalizeGoogleApiBaseUrl)(params.model.baseUrl);
    const now = deps.now?.() ?? Date.now();
    const systemPromptDigest = digestSystemPrompt(params.systemPrompt);
    const matchKey = buildGooglePromptCacheMatchKey({
        provider: params.provider,
        modelId: params.model.id,
        modelApi: params.model.api,
        baseUrl,
        systemPromptDigest,
    });
    const latestEntry = readLatestGooglePromptCacheEntry(params.sessionManager, matchKey);
    if (latestEntry?.status === "failed" && latestEntry.retryAfter > now) {
        return null;
    }
    const fetchImpl = (deps.buildGuardedFetch ?? provider_transport_fetch_js_1.buildGuardedModelFetch)(params.model);
    const refreshWindowMs = resolveGooglePromptCacheRefreshWindowMs(params.cacheRetention);
    if (latestEntry?.status === "ready" && latestEntry.cachedContent) {
        const expiresAt = parseExpireTimeMs(latestEntry.expireTime);
        const isExpired = expiresAt !== null && expiresAt <= now;
        if (!isExpired) {
            const needsRefresh = expiresAt !== null && expiresAt - now <= refreshWindowMs;
            if (!needsRefresh) {
                return latestEntry.cachedContent;
            }
            const refreshed = await updateGooglePromptCacheTtl({
                apiKey: params.apiKey,
                baseUrl,
                cacheRetention: params.cacheRetention,
                cachedContent: latestEntry.cachedContent,
                fetchImpl,
                headers: params.model.headers,
                signal: params.signal,
            }).catch(() => null);
            if (refreshed) {
                appendGooglePromptCacheEntry(params.sessionManager, {
                    status: "ready",
                    timestamp: now,
                    provider: params.provider,
                    modelId: params.model.id,
                    modelApi: params.model.api,
                    baseUrl,
                    systemPromptDigest,
                    cacheRetention: params.cacheRetention,
                    cachedContent: latestEntry.cachedContent,
                    expireTime: refreshed.expireTime ?? latestEntry.expireTime,
                });
                return latestEntry.cachedContent;
            }
            return latestEntry.cachedContent;
        }
    }
    const created = await createGooglePromptCache({
        apiKey: params.apiKey,
        baseUrl,
        cacheRetention: params.cacheRetention,
        fetchImpl,
        headers: params.model.headers,
        modelId: params.model.id,
        signal: params.signal,
        systemPrompt: params.systemPrompt,
    });
    if (!created) {
        appendGooglePromptCacheEntry(params.sessionManager, {
            status: "failed",
            timestamp: now,
            provider: params.provider,
            modelId: params.model.id,
            modelApi: params.model.api,
            baseUrl,
            systemPromptDigest,
            cacheRetention: params.cacheRetention,
            retryAfter: now + GOOGLE_PROMPT_CACHE_RETRY_BACKOFF_MS,
        });
        return null;
    }
    appendGooglePromptCacheEntry(params.sessionManager, {
        status: "ready",
        timestamp: now,
        provider: params.provider,
        modelId: params.model.id,
        modelApi: params.model.api,
        baseUrl,
        systemPromptDigest,
        cacheRetention: params.cacheRetention,
        cachedContent: created.cachedContent,
        expireTime: created.expireTime,
    });
    return created.cachedContent;
}
async function prepareGooglePromptCacheStreamFn(params, deps = {}) {
    if (!params.streamFn) {
        return undefined;
    }
    if (resolveExplicitCachedContent(params.extraParams)) {
        return undefined;
    }
    if (!(0, prompt_cache_retention_js_1.isGooglePromptCacheEligible)({ modelApi: params.model.api, modelId: params.modelId })) {
        return undefined;
    }
    const resolvedRetention = (0, prompt_cache_retention_js_1.resolveCacheRetention)(params.extraParams, params.provider, params.model.api, params.modelId);
    if (resolvedRetention !== "short" && resolvedRetention !== "long") {
        return undefined;
    }
    const systemPrompt = resolveManagedSystemPrompt(params.systemPrompt);
    const apiKey = params.apiKey?.trim();
    if (!systemPrompt || !apiKey) {
        return undefined;
    }
    const cachedContent = await ensureGooglePromptCache({
        apiKey,
        cacheRetention: resolvedRetention,
        model: params.model,
        provider: params.provider,
        sessionManager: params.sessionManager,
        signal: params.signal,
        systemPrompt,
    }, deps);
    if (!cachedContent) {
        logger_js_1.log.debug(`google prompt cache unavailable for ${params.provider}/${params.modelId}; continuing without cachedContent`);
        return undefined;
    }
    const inner = params.streamFn;
    return (model, context, options) => (0, stream_payload_utils_js_1.streamWithPayloadPatch)(inner, model, buildManagedContextWithoutSystemPrompt(context), options, (payload) => {
        payload.cachedContent = cachedContent;
    });
}
