"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractReadableContent = void 0;
exports.createWebFetchTool = createWebFetchTool;
const typebox_1 = require("@sinclair/typebox");
const ssrf_js_1 = require("../../infra/net/ssrf.js");
const logger_js_1 = require("../../logger.js");
const external_content_js_1 = require("../../security/external-content.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const runtime_js_1 = require("../../web-fetch/runtime.js");
const provider_runtime_shared_js_1 = require("../../web/provider-runtime-shared.js");
const typebox_js_1 = require("../schema/typebox.js");
const common_js_1 = require("./common.js");
const web_fetch_utils_js_1 = require("./web-fetch-utils.js");
const web_guarded_fetch_js_1 = require("./web-guarded-fetch.js");
const web_shared_js_1 = require("./web-shared.js");
var web_fetch_utils_js_2 = require("./web-fetch-utils.js");
Object.defineProperty(exports, "extractReadableContent", { enumerable: true, get: function () { return web_fetch_utils_js_2.extractReadableContent; } });
const EXTRACT_MODES = ["markdown", "text"];
const DEFAULT_FETCH_MAX_CHARS = 20000;
const DEFAULT_FETCH_MAX_RESPONSE_BYTES = 750000;
const FETCH_MAX_RESPONSE_BYTES_MIN = 32000;
const FETCH_MAX_RESPONSE_BYTES_MAX = 10000000;
const DEFAULT_FETCH_MAX_REDIRECTS = 3;
const DEFAULT_ERROR_MAX_CHARS = 4000;
const DEFAULT_ERROR_MAX_BYTES = 64000;
const DEFAULT_FETCH_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const FETCH_CACHE = new Map();
const WebFetchSchema = typebox_1.Type.Object({
    url: typebox_1.Type.String({ description: "HTTP or HTTPS URL to fetch." }),
    extractMode: typebox_1.Type.Optional((0, typebox_js_1.stringEnum)(EXTRACT_MODES, {
        description: 'Extraction mode ("markdown" or "text").',
        default: "markdown",
    })),
    maxChars: typebox_1.Type.Optional(typebox_1.Type.Number({
        description: "Maximum characters to return (truncates when exceeded).",
        minimum: 100,
    })),
});
function resolveFetchConfig(cfg) {
    return (0, provider_runtime_shared_js_1.resolveWebProviderConfig)(cfg, "fetch");
}
function resolveFetchEnabled(params) {
    if (typeof params.fetch?.enabled === "boolean") {
        return params.fetch.enabled;
    }
    return true;
}
function resolveFetchReadabilityEnabled(fetch) {
    if (typeof fetch?.readability === "boolean") {
        return fetch.readability;
    }
    return true;
}
function resolveFetchMaxCharsCap(fetch) {
    const raw = fetch && "maxCharsCap" in fetch && typeof fetch.maxCharsCap === "number"
        ? fetch.maxCharsCap
        : undefined;
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return DEFAULT_FETCH_MAX_CHARS;
    }
    return Math.max(100, Math.floor(raw));
}
function resolveFetchMaxResponseBytes(fetch) {
    const raw = fetch && "maxResponseBytes" in fetch && typeof fetch.maxResponseBytes === "number"
        ? fetch.maxResponseBytes
        : undefined;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
        return DEFAULT_FETCH_MAX_RESPONSE_BYTES;
    }
    const value = Math.floor(raw);
    return Math.min(FETCH_MAX_RESPONSE_BYTES_MAX, Math.max(FETCH_MAX_RESPONSE_BYTES_MIN, value));
}
function resolveMaxChars(value, fallback, cap) {
    const parsed = typeof value === "number" && Number.isFinite(value) ? value : fallback;
    const clamped = Math.max(100, Math.floor(parsed));
    return Math.min(clamped, cap);
}
function resolveMaxRedirects(value, fallback) {
    const parsed = typeof value === "number" && Number.isFinite(value) ? value : fallback;
    return Math.max(0, Math.floor(parsed));
}
function looksLikeHtml(value) {
    const trimmed = value.trimStart();
    if (!trimmed) {
        return false;
    }
    const head = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed.slice(0, 256));
    return head.startsWith("<!doctype html") || head.startsWith("<html");
}
function formatWebFetchErrorDetail(params) {
    const { detail, contentType, maxChars } = params;
    if (!detail) {
        return "";
    }
    let text = detail;
    const contentTypeLower = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(contentType);
    if (contentTypeLower?.includes("text/html") || looksLikeHtml(detail)) {
        const rendered = (0, web_fetch_utils_js_1.htmlToMarkdown)(detail);
        const withTitle = rendered.title ? `${rendered.title}\n${rendered.text}` : rendered.text;
        text = (0, web_fetch_utils_js_1.markdownToText)(withTitle);
    }
    const truncated = (0, web_fetch_utils_js_1.truncateText)(text.trim(), maxChars);
    return truncated.text;
}
function redactUrlForDebugLog(rawUrl) {
    try {
        const parsed = new URL(rawUrl);
        return parsed.pathname && parsed.pathname !== "/" ? `${parsed.origin}/...` : parsed.origin;
    }
    catch {
        return "[invalid-url]";
    }
}
const WEB_FETCH_WRAPPER_WITH_WARNING_OVERHEAD = (0, external_content_js_1.wrapWebContent)("", "web_fetch").length;
const WEB_FETCH_WRAPPER_NO_WARNING_OVERHEAD = (0, external_content_js_1.wrapExternalContent)("", {
    source: "web_fetch",
    includeWarning: false,
}).length;
function wrapWebFetchContent(value, maxChars) {
    if (maxChars <= 0) {
        return { text: "", truncated: true, rawLength: 0, wrappedLength: 0 };
    }
    const includeWarning = maxChars >= WEB_FETCH_WRAPPER_WITH_WARNING_OVERHEAD;
    const wrapperOverhead = includeWarning
        ? WEB_FETCH_WRAPPER_WITH_WARNING_OVERHEAD
        : WEB_FETCH_WRAPPER_NO_WARNING_OVERHEAD;
    if (wrapperOverhead > maxChars) {
        const minimal = includeWarning
            ? (0, external_content_js_1.wrapWebContent)("", "web_fetch")
            : (0, external_content_js_1.wrapExternalContent)("", { source: "web_fetch", includeWarning: false });
        const truncatedWrapper = (0, web_fetch_utils_js_1.truncateText)(minimal, maxChars);
        return {
            text: truncatedWrapper.text,
            truncated: true,
            rawLength: 0,
            wrappedLength: truncatedWrapper.text.length,
        };
    }
    const maxInner = Math.max(0, maxChars - wrapperOverhead);
    let truncated = (0, web_fetch_utils_js_1.truncateText)(value, maxInner);
    let wrappedText = includeWarning
        ? (0, external_content_js_1.wrapWebContent)(truncated.text, "web_fetch")
        : (0, external_content_js_1.wrapExternalContent)(truncated.text, { source: "web_fetch", includeWarning: false });
    if (wrappedText.length > maxChars) {
        const excess = wrappedText.length - maxChars;
        const adjustedMaxInner = Math.max(0, maxInner - excess);
        truncated = (0, web_fetch_utils_js_1.truncateText)(value, adjustedMaxInner);
        wrappedText = includeWarning
            ? (0, external_content_js_1.wrapWebContent)(truncated.text, "web_fetch")
            : (0, external_content_js_1.wrapExternalContent)(truncated.text, { source: "web_fetch", includeWarning: false });
    }
    return {
        text: wrappedText,
        truncated: truncated.truncated,
        rawLength: truncated.text.length,
        wrappedLength: wrappedText.length,
    };
}
function wrapWebFetchField(value) {
    if (!value) {
        return value;
    }
    return (0, external_content_js_1.wrapExternalContent)(value, { source: "web_fetch", includeWarning: false });
}
function normalizeContentType(value) {
    if (!value) {
        return undefined;
    }
    const [raw] = value.split(";");
    const trimmed = raw?.trim();
    return trimmed || undefined;
}
function normalizeProviderFinalUrl(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    for (const char of trimmed) {
        const code = char.charCodeAt(0);
        if (code <= 0x20 || code === 0x7f) {
            return undefined;
        }
    }
    try {
        const url = new URL(trimmed);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            return undefined;
        }
        return url.toString();
    }
    catch {
        return undefined;
    }
}
function normalizeProviderWebFetchPayload(params) {
    const payload = (0, utils_js_1.isRecord)(params.payload) ? params.payload : {};
    const rawText = typeof payload.text === "string" ? payload.text : "";
    const wrapped = wrapWebFetchContent(rawText, params.maxChars);
    const url = params.requestedUrl;
    const finalUrl = normalizeProviderFinalUrl(payload.finalUrl) ?? url;
    const status = typeof payload.status === "number" && Number.isFinite(payload.status)
        ? Math.max(0, Math.floor(payload.status))
        : 200;
    const contentType = typeof payload.contentType === "string" ? normalizeContentType(payload.contentType) : undefined;
    const title = typeof payload.title === "string" ? wrapWebFetchField(payload.title) : undefined;
    const warning = typeof payload.warning === "string" ? wrapWebFetchField(payload.warning) : undefined;
    const extractor = typeof payload.extractor === "string" && payload.extractor.trim()
        ? payload.extractor
        : params.providerId;
    return {
        url,
        finalUrl,
        ...(contentType ? { contentType } : {}),
        status,
        ...(title ? { title } : {}),
        extractMode: params.extractMode,
        extractor,
        externalContent: {
            untrusted: true,
            source: "web_fetch",
            wrapped: true,
            provider: params.providerId,
        },
        truncated: wrapped.truncated,
        length: wrapped.wrappedLength,
        rawLength: wrapped.rawLength,
        wrappedLength: wrapped.wrappedLength,
        fetchedAt: typeof payload.fetchedAt === "string" && payload.fetchedAt
            ? payload.fetchedAt
            : new Date().toISOString(),
        tookMs: typeof payload.tookMs === "number" && Number.isFinite(payload.tookMs)
            ? Math.max(0, Math.floor(payload.tookMs))
            : params.tookMs,
        text: wrapped.text,
        ...(warning ? { warning } : {}),
    };
}
async function maybeFetchProviderWebFetchPayload(params) {
    const providerFallback = params.resolveProviderFallback();
    if (!providerFallback) {
        return null;
    }
    const rawPayload = await providerFallback.definition.execute({
        url: params.urlToFetch,
        extractMode: params.extractMode,
        maxChars: params.maxChars,
    });
    const payload = normalizeProviderWebFetchPayload({
        providerId: providerFallback.provider.id,
        payload: rawPayload,
        requestedUrl: params.url,
        extractMode: params.extractMode,
        maxChars: params.maxChars,
        tookMs: params.tookMs,
    });
    (0, web_shared_js_1.writeCache)(FETCH_CACHE, params.cacheKey, payload, params.cacheTtlMs);
    return payload;
}
async function runWebFetch(params) {
    const allowRfc2544BenchmarkRange = params.ssrfPolicy?.allowRfc2544BenchmarkRange === true;
    const cacheKey = (0, web_shared_js_1.normalizeCacheKey)(`fetch:${params.url}:${params.extractMode}:${params.maxChars}${allowRfc2544BenchmarkRange ? ":allow-rfc2544" : ""}`);
    const cached = (0, web_shared_js_1.readCache)(FETCH_CACHE, cacheKey);
    if (cached) {
        return { ...cached.value, cached: true };
    }
    let parsedUrl;
    try {
        parsedUrl = new URL(params.url);
    }
    catch {
        throw new Error("Invalid URL: must be http or https");
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Invalid URL: must be http or https");
    }
    const start = Date.now();
    let res;
    let release = null;
    let finalUrl = params.url;
    try {
        const result = await (0, web_guarded_fetch_js_1.fetchWithWebToolsNetworkGuard)({
            url: params.url,
            maxRedirects: params.maxRedirects,
            timeoutSeconds: params.timeoutSeconds,
            lookupFn: params.lookupFn,
            policy: allowRfc2544BenchmarkRange ? { allowRfc2544BenchmarkRange } : undefined,
            init: {
                headers: {
                    Accept: "text/markdown, text/html;q=0.9, */*;q=0.1",
                    "User-Agent": params.userAgent,
                    "Accept-Language": "en-US,en;q=0.9",
                },
            },
        });
        res = result.response;
        finalUrl = result.finalUrl;
        release = result.release;
        // Cloudflare Markdown for Agents — log token budget hint when present
        const markdownTokens = res.headers.get("x-markdown-tokens");
        if (markdownTokens) {
            (0, logger_js_1.logDebug)(`[web-fetch] x-markdown-tokens: ${markdownTokens} (${redactUrlForDebugLog(finalUrl)})`);
        }
    }
    catch (error) {
        if (error instanceof ssrf_js_1.SsrFBlockedError) {
            throw error;
        }
        const payload = await maybeFetchProviderWebFetchPayload({
            ...params,
            urlToFetch: finalUrl,
            cacheKey,
            tookMs: Date.now() - start,
        });
        if (payload) {
            return payload;
        }
        throw error;
    }
    try {
        if (!res.ok) {
            const payload = await maybeFetchProviderWebFetchPayload({
                ...params,
                urlToFetch: params.url,
                cacheKey,
                tookMs: Date.now() - start,
            });
            if (payload) {
                return payload;
            }
            const rawDetailResult = await (0, web_shared_js_1.readResponseText)(res, { maxBytes: DEFAULT_ERROR_MAX_BYTES });
            const rawDetail = rawDetailResult.text;
            const detail = formatWebFetchErrorDetail({
                detail: rawDetail,
                contentType: res.headers.get("content-type"),
                maxChars: DEFAULT_ERROR_MAX_CHARS,
            });
            const wrappedDetail = wrapWebFetchContent(detail || res.statusText, DEFAULT_ERROR_MAX_CHARS);
            throw new Error(`Web fetch failed (${res.status}): ${wrappedDetail.text}`);
        }
        const contentType = res.headers.get("content-type") ?? "application/octet-stream";
        const normalizedContentType = normalizeContentType(contentType) ?? "application/octet-stream";
        const bodyResult = await (0, web_shared_js_1.readResponseText)(res, { maxBytes: params.maxResponseBytes });
        const body = bodyResult.text;
        const responseTruncatedWarning = bodyResult.truncated
            ? `Response body truncated after ${params.maxResponseBytes} bytes.`
            : undefined;
        let title;
        let extractor = "raw";
        let text = body;
        if (contentType.includes("text/markdown")) {
            // Cloudflare Markdown for Agents: server returned pre-rendered markdown
            extractor = "cf-markdown";
            if (params.extractMode === "text") {
                text = (0, web_fetch_utils_js_1.markdownToText)(body);
            }
        }
        else if (contentType.includes("text/html")) {
            if (params.readabilityEnabled) {
                const readable = await (0, web_fetch_utils_js_1.extractReadableContent)({
                    html: body,
                    url: finalUrl,
                    extractMode: params.extractMode,
                });
                if (readable?.text) {
                    text = readable.text;
                    title = readable.title;
                    extractor = "readability";
                }
                else {
                    let payload = null;
                    try {
                        payload = await maybeFetchProviderWebFetchPayload({
                            ...params,
                            urlToFetch: finalUrl,
                            cacheKey,
                            tookMs: Date.now() - start,
                        });
                    }
                    catch {
                        payload = null;
                    }
                    if (payload) {
                        return payload;
                    }
                    const basic = await (0, web_fetch_utils_js_1.extractBasicHtmlContent)({
                        html: body,
                        extractMode: params.extractMode,
                    });
                    if (basic?.text) {
                        text = basic.text;
                        title = basic.title;
                        extractor = "raw-html";
                    }
                    else {
                        const providerLabel = params.resolveProviderFallback()?.provider.label ?? "provider fallback";
                        throw new Error(`Web fetch extraction failed: Readability, ${providerLabel}, and basic HTML cleanup returned no content.`);
                    }
                }
            }
            else {
                const payload = await maybeFetchProviderWebFetchPayload({
                    ...params,
                    urlToFetch: finalUrl,
                    cacheKey,
                    tookMs: Date.now() - start,
                });
                if (payload) {
                    return payload;
                }
                throw new Error("Web fetch extraction failed: Readability disabled and no fetch provider is available.");
            }
        }
        else if (contentType.includes("application/json")) {
            try {
                text = JSON.stringify(JSON.parse(body), null, 2);
                extractor = "json";
            }
            catch {
                text = body;
                extractor = "raw";
            }
        }
        const wrapped = wrapWebFetchContent(text, params.maxChars);
        const wrappedTitle = title ? wrapWebFetchField(title) : undefined;
        const wrappedWarning = wrapWebFetchField(responseTruncatedWarning);
        const payload = {
            url: params.url, // Keep raw for tool chaining
            finalUrl, // Keep raw
            status: res.status,
            contentType: normalizedContentType, // Protocol metadata, don't wrap
            title: wrappedTitle,
            extractMode: params.extractMode,
            extractor,
            externalContent: {
                untrusted: true,
                source: "web_fetch",
                wrapped: true,
            },
            truncated: wrapped.truncated,
            length: wrapped.wrappedLength,
            rawLength: wrapped.rawLength, // Actual content length, not wrapped
            wrappedLength: wrapped.wrappedLength,
            fetchedAt: new Date().toISOString(),
            tookMs: Date.now() - start,
            text: wrapped.text,
            warning: wrappedWarning,
        };
        (0, web_shared_js_1.writeCache)(FETCH_CACHE, cacheKey, payload, params.cacheTtlMs);
        return payload;
    }
    finally {
        if (release) {
            await release();
        }
    }
}
function createWebFetchTool(options) {
    const fetch = resolveFetchConfig(options?.config);
    if (!resolveFetchEnabled({ fetch, sandboxed: options?.sandboxed })) {
        return null;
    }
    const readabilityEnabled = resolveFetchReadabilityEnabled(fetch);
    const userAgent = (fetch && "userAgent" in fetch && typeof fetch.userAgent === "string" && fetch.userAgent) ||
        DEFAULT_FETCH_USER_AGENT;
    const maxResponseBytes = resolveFetchMaxResponseBytes(fetch);
    let providerFallbackResolved = false;
    let providerFallbackCache;
    const resolveProviderFallback = () => {
        if (!providerFallbackResolved) {
            providerFallbackCache = (0, runtime_js_1.resolveWebFetchDefinition)({
                config: options?.config,
                sandboxed: options?.sandboxed,
                runtimeWebFetch: options?.runtimeWebFetch,
                preferRuntimeProviders: true,
            });
            providerFallbackResolved = true;
        }
        return providerFallbackCache;
    };
    return {
        label: "Web Fetch",
        name: "web_fetch",
        description: "Fetch and extract readable content from a URL (HTML → markdown/text). Use for lightweight page access without browser automation.",
        parameters: WebFetchSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const url = (0, common_js_1.readStringParam)(params, "url", { required: true });
            const extractMode = (0, common_js_1.readStringParam)(params, "extractMode") === "text" ? "text" : "markdown";
            const maxChars = (0, common_js_1.readNumberParam)(params, "maxChars", { integer: true });
            const maxCharsCap = resolveFetchMaxCharsCap(fetch);
            const result = await runWebFetch({
                url,
                extractMode,
                maxChars: resolveMaxChars(maxChars ?? fetch?.maxChars, DEFAULT_FETCH_MAX_CHARS, maxCharsCap),
                maxResponseBytes,
                maxRedirects: resolveMaxRedirects(fetch?.maxRedirects, DEFAULT_FETCH_MAX_REDIRECTS),
                timeoutSeconds: (0, web_shared_js_1.resolveTimeoutSeconds)(fetch?.timeoutSeconds, web_shared_js_1.DEFAULT_TIMEOUT_SECONDS),
                cacheTtlMs: (0, web_shared_js_1.resolveCacheTtlMs)(fetch?.cacheTtlMinutes, web_shared_js_1.DEFAULT_CACHE_TTL_MINUTES),
                userAgent,
                readabilityEnabled,
                ssrfPolicy: fetch?.ssrfPolicy,
                lookupFn: options?.lookupFn,
                resolveProviderFallback,
            });
            return (0, common_js_1.jsonResult)(result);
        },
    };
}
