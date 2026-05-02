"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchWithRuntimeDispatcher = exports.GUARDED_FETCH_MODE = void 0;
exports.withStrictGuardedFetchMode = withStrictGuardedFetchMode;
exports.withTrustedEnvProxyGuardedFetchMode = withTrustedEnvProxyGuardedFetchMode;
exports.withTrustedExplicitProxyGuardedFetchMode = withTrustedExplicitProxyGuardedFetchMode;
exports.retainSafeHeadersForCrossOriginRedirectHeaders = retainSafeHeadersForCrossOriginRedirectHeaders;
exports.fetchWithSsrFGuard = fetchWithSsrFGuard;
const logger_js_1 = require("../../logger.js");
const runtime_js_1 = require("../../proxy-capture/runtime.js");
const fetch_timeout_js_1 = require("../../utils/fetch-timeout.js");
const proxy_env_js_1 = require("./proxy-env.js");
const redirect_headers_js_1 = require("./redirect-headers.js");
const runtime_fetch_js_1 = require("./runtime-fetch.js");
const ssrf_js_1 = require("./ssrf.js");
const undici_runtime_js_1 = require("./undici-runtime.js");
exports.GUARDED_FETCH_MODE = {
    STRICT: "strict",
    TRUSTED_ENV_PROXY: "trusted_env_proxy",
    TRUSTED_EXPLICIT_PROXY: "trusted_explicit_proxy",
};
const DEFAULT_MAX_REDIRECTS = 3;
function withStrictGuardedFetchMode(params) {
    return { ...params, mode: exports.GUARDED_FETCH_MODE.STRICT };
}
function withTrustedEnvProxyGuardedFetchMode(params) {
    return { ...params, mode: exports.GUARDED_FETCH_MODE.TRUSTED_ENV_PROXY };
}
function withTrustedExplicitProxyGuardedFetchMode(params) {
    return { ...params, mode: exports.GUARDED_FETCH_MODE.TRUSTED_EXPLICIT_PROXY };
}
function resolveGuardedFetchMode(params) {
    if (params.mode) {
        return params.mode;
    }
    if (params.proxy === "env" && params.dangerouslyAllowEnvProxyWithoutPinnedDns === true) {
        return exports.GUARDED_FETCH_MODE.TRUSTED_ENV_PROXY;
    }
    return exports.GUARDED_FETCH_MODE.STRICT;
}
function assertExplicitProxySupportsPinnedDns(url, dispatcherPolicy, pinDns) {
    if (pinDns !== false &&
        dispatcherPolicy?.mode === "explicit-proxy" &&
        url.protocol !== "https:") {
        throw new Error("Explicit proxy SSRF pinning requires HTTPS targets; plain HTTP targets are not supported");
    }
}
function createPolicyDispatcherWithoutPinnedDns(dispatcherPolicy) {
    if (!dispatcherPolicy) {
        return null;
    }
    if (dispatcherPolicy.mode === "direct") {
        return (0, undici_runtime_js_1.createHttp1Agent)(dispatcherPolicy.connect ? { connect: { ...dispatcherPolicy.connect } } : undefined);
    }
    if (dispatcherPolicy.mode === "env-proxy") {
        return (0, undici_runtime_js_1.createHttp1EnvHttpProxyAgent)({
            ...(dispatcherPolicy.connect ? { connect: { ...dispatcherPolicy.connect } } : {}),
            ...(dispatcherPolicy.proxyTls ? { proxyTls: { ...dispatcherPolicy.proxyTls } } : {}),
        });
    }
    const proxyUrl = dispatcherPolicy.proxyUrl.trim();
    return dispatcherPolicy.proxyTls
        ? (0, undici_runtime_js_1.createHttp1ProxyAgent)({
            uri: proxyUrl,
            requestTls: { ...dispatcherPolicy.proxyTls },
        })
        : (0, undici_runtime_js_1.createHttp1ProxyAgent)({ uri: proxyUrl });
}
async function assertExplicitProxyAllowed(dispatcherPolicy, lookupFn, policy) {
    if (!dispatcherPolicy || dispatcherPolicy.mode !== "explicit-proxy") {
        return;
    }
    let parsedProxyUrl;
    try {
        parsedProxyUrl = new URL(dispatcherPolicy.proxyUrl);
    }
    catch {
        throw new Error("Invalid explicit proxy URL");
    }
    if (!["http:", "https:"].includes(parsedProxyUrl.protocol)) {
        throw new Error("Explicit proxy URL must use http or https");
    }
    await (0, ssrf_js_1.resolvePinnedHostnameWithPolicy)(parsedProxyUrl.hostname, {
        lookupFn,
        policy: dispatcherPolicy.allowPrivateProxy === true
            ? {
                // The proxy hostname is operator-configured, not user input.
                // Clear the target-scoped hostnameAllowlist so configured proxies
                // like localhost or internal hosts aren't rejected by an allowlist
                // that was built for the target URL (e.g. api.telegram.org).
                // Private-network IP checks still apply via allowPrivateNetwork.
                ...policy,
                allowPrivateNetwork: true,
                hostnameAllowlist: undefined,
            }
            : policy,
    });
}
function isRedirectStatus(status) {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}
function isAmbientGlobalFetch(params) {
    return (typeof params.fetchImpl === "function" &&
        typeof params.globalFetch === "function" &&
        params.fetchImpl === params.globalFetch);
}
function retainSafeHeadersForCrossOriginRedirectHeaders(headers) {
    return (0, redirect_headers_js_1.retainSafeHeadersForCrossOriginRedirect)(headers);
}
function retainSafeHeadersForCrossOriginRedirect(init) {
    if (!init?.headers) {
        return init;
    }
    return { ...init, headers: (0, redirect_headers_js_1.retainSafeHeadersForCrossOriginRedirect)(init.headers) };
}
function dropBodyHeaders(headers) {
    if (!headers) {
        return headers;
    }
    const nextHeaders = new Headers(headers);
    nextHeaders.delete("content-encoding");
    nextHeaders.delete("content-language");
    nextHeaders.delete("content-length");
    nextHeaders.delete("content-location");
    nextHeaders.delete("content-type");
    nextHeaders.delete("transfer-encoding");
    return nextHeaders;
}
function rewriteRedirectInitForMethod(params) {
    const { init, status } = params;
    if (!init) {
        return init;
    }
    const currentMethod = init.method?.toUpperCase() ?? "GET";
    const shouldForceGet = status === 303
        ? currentMethod !== "GET" && currentMethod !== "HEAD"
        : (status === 301 || status === 302) && currentMethod === "POST";
    if (!shouldForceGet) {
        return init;
    }
    return {
        ...init,
        method: "GET",
        body: undefined,
        headers: dropBodyHeaders(init.headers),
    };
}
function rewriteRedirectInitForCrossOrigin(params) {
    const { init, allowUnsafeReplay } = params;
    if (!init || allowUnsafeReplay) {
        return init;
    }
    const currentMethod = init.method?.toUpperCase() ?? "GET";
    if (currentMethod === "GET" || currentMethod === "HEAD") {
        return init;
    }
    return {
        ...init,
        body: undefined,
        headers: dropBodyHeaders(init.headers),
    };
}
var runtime_fetch_js_2 = require("./runtime-fetch.js");
Object.defineProperty(exports, "fetchWithRuntimeDispatcher", { enumerable: true, get: function () { return runtime_fetch_js_2.fetchWithRuntimeDispatcher; } });
async function fetchWithSsrFGuard(params) {
    const defaultFetch = params.fetchImpl ?? globalThis.fetch;
    if (!defaultFetch) {
        throw new Error("fetch is not available");
    }
    const maxRedirects = typeof params.maxRedirects === "number" && Number.isFinite(params.maxRedirects)
        ? Math.max(0, Math.floor(params.maxRedirects))
        : DEFAULT_MAX_REDIRECTS;
    const mode = resolveGuardedFetchMode(params);
    const { signal, cleanup } = (0, fetch_timeout_js_1.buildTimeoutAbortSignal)({
        timeoutMs: params.timeoutMs,
        signal: params.signal,
    });
    let released = false;
    const release = async (dispatcher) => {
        if (released) {
            return;
        }
        released = true;
        cleanup();
        await (0, ssrf_js_1.closeDispatcher)(dispatcher ?? undefined);
    };
    const visited = new Set([params.url]);
    let currentUrl = params.url;
    let currentInit = params.init ? { ...params.init } : undefined;
    let redirectCount = 0;
    while (true) {
        let parsedUrl;
        try {
            parsedUrl = new URL(currentUrl);
        }
        catch {
            await release();
            throw new Error("Invalid URL: must be http or https");
        }
        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            await release();
            throw new Error("Invalid URL: must be http or https");
        }
        let dispatcher = null;
        try {
            const usesTrustedExplicitProxyMode = mode === exports.GUARDED_FETCH_MODE.TRUSTED_EXPLICIT_PROXY &&
                params.dispatcherPolicy?.mode === "explicit-proxy";
            assertExplicitProxySupportsPinnedDns(parsedUrl, params.dispatcherPolicy, usesTrustedExplicitProxyMode ? false : params.pinDns);
            await assertExplicitProxyAllowed(params.dispatcherPolicy, params.lookupFn, params.policy);
            const canUseTrustedEnvProxy = mode === exports.GUARDED_FETCH_MODE.TRUSTED_ENV_PROXY && (0, proxy_env_js_1.hasProxyEnvConfigured)();
            if (canUseTrustedEnvProxy) {
                dispatcher = (0, undici_runtime_js_1.createHttp1EnvHttpProxyAgent)();
            }
            else if (usesTrustedExplicitProxyMode) {
                // Explicit proxy targets are still checked against the caller's hostname
                // policy, but the proxy does the DNS resolution for the final target.
                (0, ssrf_js_1.assertHostnameAllowedWithPolicy)(parsedUrl.hostname, params.policy);
                dispatcher = createPolicyDispatcherWithoutPinnedDns(params.dispatcherPolicy);
            }
            else if (params.pinDns === false) {
                await (0, ssrf_js_1.resolvePinnedHostnameWithPolicy)(parsedUrl.hostname, {
                    lookupFn: params.lookupFn,
                    policy: params.policy,
                });
                dispatcher = createPolicyDispatcherWithoutPinnedDns(params.dispatcherPolicy);
            }
            else {
                const pinned = await (0, ssrf_js_1.resolvePinnedHostnameWithPolicy)(parsedUrl.hostname, {
                    lookupFn: params.lookupFn,
                    policy: params.policy,
                });
                dispatcher = (0, ssrf_js_1.createPinnedDispatcher)(pinned, params.dispatcherPolicy, params.policy);
            }
            const init = {
                ...(currentInit ? { ...currentInit } : {}),
                redirect: "manual",
                ...(dispatcher ? { dispatcher } : {}),
                ...(signal ? { signal } : {}),
            };
            const supportsDispatcherInit = (params.fetchImpl !== undefined &&
                !isAmbientGlobalFetch({
                    fetchImpl: params.fetchImpl,
                    globalFetch: globalThis.fetch,
                })) ||
                (0, runtime_fetch_js_1.isMockedFetch)(defaultFetch);
            // Explicit caller stubs and test-installed fetch mocks should win.
            // Otherwise, fall back to undici's fetch whenever we attach a dispatcher,
            // because the default global fetch path will not honor per-request
            // dispatchers.
            const shouldUseRuntimeFetch = Boolean(dispatcher) && !supportsDispatcherInit;
            const response = shouldUseRuntimeFetch
                ? await (0, runtime_fetch_js_1.fetchWithRuntimeDispatcher)(parsedUrl.toString(), init)
                : await defaultFetch(parsedUrl.toString(), init);
            if (params.capture !== false) {
                (0, runtime_js_1.captureHttpExchange)({
                    url: parsedUrl.toString(),
                    method: currentInit?.method ?? "GET",
                    requestHeaders: currentInit?.headers,
                    requestBody: currentInit?.body ?? null,
                    response,
                    transport: "http",
                    flowId: params.capture?.flowId,
                    meta: {
                        captureOrigin: "guarded-fetch",
                        ...(params.auditContext ? { auditContext: params.auditContext } : {}),
                        ...params.capture?.meta,
                    },
                });
            }
            if (isRedirectStatus(response.status)) {
                const location = response.headers.get("location");
                if (!location) {
                    await release(dispatcher);
                    throw new Error(`Redirect missing location header (${response.status})`);
                }
                redirectCount += 1;
                if (redirectCount > maxRedirects) {
                    await release(dispatcher);
                    throw new Error(`Too many redirects (limit: ${maxRedirects})`);
                }
                const nextParsedUrl = new URL(location, parsedUrl);
                const nextUrl = nextParsedUrl.toString();
                if (visited.has(nextUrl)) {
                    await release(dispatcher);
                    throw new Error("Redirect loop detected");
                }
                currentInit = rewriteRedirectInitForMethod({ init: currentInit, status: response.status });
                if (nextParsedUrl.origin !== parsedUrl.origin) {
                    currentInit = rewriteRedirectInitForCrossOrigin({
                        init: currentInit,
                        allowUnsafeReplay: params.allowCrossOriginUnsafeRedirectReplay === true,
                    });
                    currentInit = retainSafeHeadersForCrossOriginRedirect(currentInit);
                }
                visited.add(nextUrl);
                void response.body?.cancel();
                await (0, ssrf_js_1.closeDispatcher)(dispatcher);
                currentUrl = nextUrl;
                continue;
            }
            return {
                response,
                finalUrl: currentUrl,
                release: async () => release(dispatcher),
            };
        }
        catch (err) {
            if (err instanceof ssrf_js_1.SsrFBlockedError) {
                const context = params.auditContext ?? "url-fetch";
                (0, logger_js_1.logWarn)(`security: blocked URL fetch (${context}) target=${parsedUrl.origin}${parsedUrl.pathname} reason=${err.message}`);
            }
            await release(dispatcher);
            throw err;
        }
    }
}
