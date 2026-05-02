"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RECENCY_TO_FRESHNESS = exports.FRESHNESS_TO_RECENCY = exports.SEARCH_CACHE = exports.MAX_SEARCH_COUNT = exports.DEFAULT_SEARCH_COUNT = void 0;
exports.resolveSearchTimeoutSeconds = resolveSearchTimeoutSeconds;
exports.resolveSearchCacheTtlMs = resolveSearchCacheTtlMs;
exports.resolveSearchCount = resolveSearchCount;
exports.readConfiguredSecretString = readConfiguredSecretString;
exports.readProviderEnvValue = readProviderEnvValue;
exports.withTrustedWebSearchEndpoint = withTrustedWebSearchEndpoint;
exports.postTrustedWebToolsJson = postTrustedWebToolsJson;
exports.throwWebSearchApiError = throwWebSearchApiError;
exports.resolveSiteName = resolveSiteName;
exports.isoToPerplexityDate = isoToPerplexityDate;
exports.normalizeToIsoDate = normalizeToIsoDate;
exports.parseIsoDateRange = parseIsoDateRange;
exports.normalizeFreshness = normalizeFreshness;
exports.readCachedSearchPayload = readCachedSearchPayload;
exports.buildSearchCacheKey = buildSearchCacheKey;
exports.writeCachedSearchPayload = writeCachedSearchPayload;
exports.buildUnsupportedSearchFilterResponse = buildUnsupportedSearchFilterResponse;
const types_secrets_js_1 = require("../../config/types.secrets.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const normalize_secret_input_js_1 = require("../../utils/normalize-secret-input.js");
const web_guarded_fetch_js_1 = require("./web-guarded-fetch.js");
const web_shared_js_1 = require("./web-shared.js");
exports.DEFAULT_SEARCH_COUNT = 5;
exports.MAX_SEARCH_COUNT = 10;
exports.SEARCH_CACHE = new Map();
function resolveSearchTimeoutSeconds(searchConfig) {
    return (0, web_shared_js_1.resolveTimeoutSeconds)(searchConfig?.timeoutSeconds, web_shared_js_1.DEFAULT_TIMEOUT_SECONDS);
}
function resolveSearchCacheTtlMs(searchConfig) {
    return (0, web_shared_js_1.resolveCacheTtlMs)(searchConfig?.cacheTtlMinutes, web_shared_js_1.DEFAULT_CACHE_TTL_MINUTES);
}
function resolveSearchCount(value, fallback) {
    const parsed = typeof value === "number" && Number.isFinite(value) ? value : fallback;
    const clamped = Math.max(1, Math.min(exports.MAX_SEARCH_COUNT, Math.floor(parsed)));
    return clamped;
}
function readConfiguredSecretString(value, path) {
    return (0, normalize_secret_input_js_1.normalizeSecretInput)((0, types_secrets_js_1.normalizeResolvedSecretInputString)({ value, path })) || undefined;
}
function readProviderEnvValue(envVars) {
    for (const envVar of envVars) {
        const value = (0, normalize_secret_input_js_1.normalizeSecretInput)(process.env[envVar]);
        if (value) {
            return value;
        }
    }
    return undefined;
}
async function withTrustedWebSearchEndpoint(params, run) {
    return (0, web_guarded_fetch_js_1.withTrustedWebToolsEndpoint)({
        url: params.url,
        init: params.init,
        timeoutSeconds: params.timeoutSeconds,
    }, async ({ response }) => run(response));
}
async function postTrustedWebToolsJson(params, parseResponse) {
    return (0, web_guarded_fetch_js_1.withTrustedWebToolsEndpoint)({
        url: params.url,
        timeoutSeconds: params.timeoutSeconds,
        init: {
            method: "POST",
            headers: {
                ...params.extraHeaders,
                Accept: "application/json",
                Authorization: `Bearer ${params.apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(params.body),
        },
    }, async ({ response }) => {
        if (!response.ok) {
            const detail = await (0, web_shared_js_1.readResponseText)(response, {
                maxBytes: params.maxErrorBytes ?? 64000,
            });
            throw new Error(`${params.errorLabel} API error (${response.status}): ${detail.text || response.statusText}`);
        }
        return await parseResponse(response);
    });
}
async function throwWebSearchApiError(res, providerLabel) {
    const detailResult = await (0, web_shared_js_1.readResponseText)(res, { maxBytes: 64000 });
    const detail = detailResult.text;
    throw new Error(`${providerLabel} API error (${res.status}): ${detail || res.statusText}`);
}
function resolveSiteName(url) {
    if (!url) {
        return undefined;
    }
    try {
        return new URL(url).hostname;
    }
    catch {
        return undefined;
    }
}
const BRAVE_FRESHNESS_SHORTCUTS = new Set(["pd", "pw", "pm", "py"]);
const BRAVE_FRESHNESS_RANGE = /^(\d{4}-\d{2}-\d{2})to(\d{4}-\d{2}-\d{2})$/;
const PERPLEXITY_RECENCY_VALUES = new Set(["day", "week", "month", "year"]);
exports.FRESHNESS_TO_RECENCY = {
    pd: "day",
    pw: "week",
    pm: "month",
    py: "year",
};
exports.RECENCY_TO_FRESHNESS = {
    day: "pd",
    week: "pw",
    month: "pm",
    year: "py",
};
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERPLEXITY_DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
function isValidIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const [year, month, day] = value.split("-").map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
        return false;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    return (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day);
}
function isoToPerplexityDate(iso) {
    const match = iso.match(ISO_DATE_PATTERN);
    if (!match) {
        return undefined;
    }
    const [, year, month, day] = match;
    return `${parseInt(month, 10)}/${parseInt(day, 10)}/${year}`;
}
function normalizeToIsoDate(value) {
    const trimmed = value.trim();
    if (ISO_DATE_PATTERN.test(trimmed)) {
        return isValidIsoDate(trimmed) ? trimmed : undefined;
    }
    const match = trimmed.match(PERPLEXITY_DATE_PATTERN);
    if (match) {
        const [, month, day, year] = match;
        const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
        return isValidIsoDate(iso) ? iso : undefined;
    }
    return undefined;
}
function parseIsoDateRange(params) {
    const docs = params.docs ?? "https://docs.openclaw.ai/tools/web";
    const dateAfter = params.rawDateAfter ? normalizeToIsoDate(params.rawDateAfter) : undefined;
    if (params.rawDateAfter && !dateAfter) {
        return {
            error: "invalid_date",
            message: params.invalidDateAfterMessage,
            docs,
        };
    }
    const dateBefore = params.rawDateBefore ? normalizeToIsoDate(params.rawDateBefore) : undefined;
    if (params.rawDateBefore && !dateBefore) {
        return {
            error: "invalid_date",
            message: params.invalidDateBeforeMessage,
            docs,
        };
    }
    if (dateAfter && dateBefore && dateAfter > dateBefore) {
        return {
            error: "invalid_date_range",
            message: params.invalidDateRangeMessage,
            docs,
        };
    }
    return { dateAfter, dateBefore };
}
function normalizeFreshness(value, provider) {
    if (!value) {
        return undefined;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return undefined;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (BRAVE_FRESHNESS_SHORTCUTS.has(lower)) {
        return provider === "brave" ? lower : exports.FRESHNESS_TO_RECENCY[lower];
    }
    if (PERPLEXITY_RECENCY_VALUES.has(lower)) {
        return provider === "perplexity" ? lower : exports.RECENCY_TO_FRESHNESS[lower];
    }
    if (provider === "brave") {
        const match = trimmed.match(BRAVE_FRESHNESS_RANGE);
        if (match) {
            const [, start, end] = match;
            if (isValidIsoDate(start) && isValidIsoDate(end) && start <= end) {
                return `${start}to${end}`;
            }
        }
    }
    return undefined;
}
function readCachedSearchPayload(cacheKey) {
    const cached = (0, web_shared_js_1.readCache)(exports.SEARCH_CACHE, cacheKey);
    return cached ? { ...cached.value, cached: true } : undefined;
}
function buildSearchCacheKey(parts) {
    return (0, web_shared_js_1.normalizeCacheKey)(parts.map((part) => (part === undefined ? "default" : String(part))).join(":"));
}
function writeCachedSearchPayload(cacheKey, payload, ttlMs) {
    (0, web_shared_js_1.writeCache)(exports.SEARCH_CACHE, cacheKey, payload, ttlMs);
}
function readUnsupportedSearchFilter(params) {
    for (const name of ["country", "language", "freshness", "date_after", "date_before"]) {
        const value = params[name];
        if (typeof value === "string" && value.trim()) {
            return name;
        }
    }
    return undefined;
}
function describeUnsupportedSearchFilter(name) {
    switch (name) {
        case "country":
            return "country filtering";
        case "language":
            return "language filtering";
        case "freshness":
            return "freshness filtering";
        case "date_after":
        case "date_before":
            return "date_after/date_before filtering";
    }
    throw new Error("Unsupported web search filter");
}
function buildUnsupportedSearchFilterResponse(params, provider, docs = "https://docs.openclaw.ai/tools/web") {
    const unsupported = readUnsupportedSearchFilter(params);
    if (!unsupported) {
        return undefined;
    }
    const label = describeUnsupportedSearchFilter(unsupported);
    const supportedLabel = unsupported === "date_after" || unsupported === "date_before" ? "date filtering" : label;
    return {
        error: unsupported.startsWith("date_")
            ? "unsupported_date_filter"
            : `unsupported_${unsupported}`,
        message: `${label} is not supported by the ${provider} provider. Only Brave and Perplexity support ${supportedLabel}.`,
        docs,
    };
}
