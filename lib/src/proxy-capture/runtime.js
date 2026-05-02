"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDebugProxyGlobalFetchPatchInstalled = isDebugProxyGlobalFetchPatchInstalled;
exports.initializeDebugProxyCapture = initializeDebugProxyCapture;
exports.finalizeDebugProxyCapture = finalizeDebugProxyCapture;
exports.captureHttpExchange = captureHttpExchange;
exports.captureWsEvent = captureWsEvent;
const node_crypto_1 = require("node:crypto");
const node_url_1 = require("node:url");
const env_js_1 = require("./env.js");
const store_sqlite_js_1 = require("./store.sqlite.js");
const DEBUG_PROXY_FETCH_PATCH_KEY = Symbol.for("openclaw.debugProxy.fetchPatch");
function protocolFromUrl(rawUrl) {
    try {
        const url = new node_url_1.URL(rawUrl);
        switch (url.protocol) {
            case "https:":
                return "https";
            case "wss:":
                return "wss";
            case "ws:":
                return "ws";
            default:
                return "http";
        }
    }
    catch {
        return "http";
    }
}
function resolveUrlString(input) {
    if (input instanceof node_url_1.URL) {
        return input.toString();
    }
    if (typeof input === "string") {
        return input;
    }
    if (typeof Request !== "undefined" && input instanceof Request) {
        return input.url;
    }
    return null;
}
function installDebugProxyGlobalFetchPatch(settings) {
    if (typeof globalThis.fetch !== "function") {
        return;
    }
    const patched = globalThis;
    if (patched[DEBUG_PROXY_FETCH_PATCH_KEY]) {
        return;
    }
    const originalFetch = globalThis.fetch.bind(globalThis);
    patched[DEBUG_PROXY_FETCH_PATCH_KEY] = { originalFetch };
    globalThis.fetch = (async (input, init) => {
        const url = resolveUrlString(input);
        try {
            const response = await originalFetch(input, init);
            if (url && /^https?:/i.test(url)) {
                captureHttpExchange({
                    url,
                    method: (typeof Request !== "undefined" && input instanceof Request
                        ? input.method
                        : undefined) ??
                        init?.method ??
                        "GET",
                    requestHeaders: (typeof Request !== "undefined" && input instanceof Request
                        ? input.headers
                        : undefined) ?? init?.headers,
                    requestBody: (typeof Request !== "undefined" && input instanceof Request
                        ? input.body
                        : undefined) ??
                        init?.body ??
                        null,
                    response,
                    transport: "http",
                    meta: {
                        captureOrigin: "global-fetch",
                        source: settings.sourceProcess,
                    },
                });
            }
            return response;
        }
        catch (error) {
            if (url && /^https?:/i.test(url)) {
                const store = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir);
                const parsed = new node_url_1.URL(url);
                store.recordEvent({
                    sessionId: settings.sessionId,
                    ts: Date.now(),
                    sourceScope: "openclaw",
                    sourceProcess: settings.sourceProcess,
                    protocol: protocolFromUrl(url),
                    direction: "local",
                    kind: "error",
                    flowId: (0, node_crypto_1.randomUUID)(),
                    method: (typeof Request !== "undefined" && input instanceof Request
                        ? input.method
                        : undefined) ??
                        init?.method ??
                        "GET",
                    host: parsed.host,
                    path: `${parsed.pathname}${parsed.search}`,
                    errorText: error instanceof Error ? error.message : String(error),
                    metaJson: (0, store_sqlite_js_1.safeJsonString)({ captureOrigin: "global-fetch" }),
                });
            }
            throw error;
        }
    });
}
function uninstallDebugProxyGlobalFetchPatch() {
    const patched = globalThis;
    const state = patched[DEBUG_PROXY_FETCH_PATCH_KEY];
    if (!state) {
        return;
    }
    globalThis.fetch = state.originalFetch;
    delete patched[DEBUG_PROXY_FETCH_PATCH_KEY];
}
function isDebugProxyGlobalFetchPatchInstalled() {
    return Boolean(globalThis[DEBUG_PROXY_FETCH_PATCH_KEY]);
}
function initializeDebugProxyCapture(mode, resolved) {
    const settings = resolved ?? (0, env_js_1.resolveDebugProxySettings)();
    if (!settings.enabled) {
        return;
    }
    (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).upsertSession({
        id: settings.sessionId,
        startedAt: Date.now(),
        mode,
        sourceScope: "openclaw",
        sourceProcess: settings.sourceProcess,
        proxyUrl: settings.proxyUrl,
        dbPath: settings.dbPath,
        blobDir: settings.blobDir,
    });
    installDebugProxyGlobalFetchPatch(settings);
}
function finalizeDebugProxyCapture(resolved) {
    const settings = resolved ?? (0, env_js_1.resolveDebugProxySettings)();
    if (!settings.enabled) {
        return;
    }
    (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir).endSession(settings.sessionId);
    uninstallDebugProxyGlobalFetchPatch();
    (0, store_sqlite_js_1.closeDebugProxyCaptureStore)();
}
function captureHttpExchange(params) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    if (!settings.enabled) {
        return;
    }
    const store = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir);
    const flowId = params.flowId ?? (0, node_crypto_1.randomUUID)();
    const url = new node_url_1.URL(params.url);
    const requestBody = typeof params.requestBody === "string" || Buffer.isBuffer(params.requestBody)
        ? params.requestBody
        : null;
    const requestPayload = (0, store_sqlite_js_1.persistEventPayload)(store, {
        data: requestBody,
        contentType: params.requestHeaders instanceof Headers
            ? (params.requestHeaders.get("content-type") ?? undefined)
            : params.requestHeaders?.["content-type"],
    });
    store.recordEvent({
        sessionId: settings.sessionId,
        ts: Date.now(),
        sourceScope: "openclaw",
        sourceProcess: settings.sourceProcess,
        protocol: params.transport ?? protocolFromUrl(params.url),
        direction: "outbound",
        kind: "request",
        flowId,
        method: params.method,
        host: url.host,
        path: `${url.pathname}${url.search}`,
        contentType: params.requestHeaders instanceof Headers
            ? (params.requestHeaders.get("content-type") ?? undefined)
            : params.requestHeaders?.["content-type"],
        headersJson: (0, store_sqlite_js_1.safeJsonString)(params.requestHeaders instanceof Headers
            ? Object.fromEntries(params.requestHeaders.entries())
            : params.requestHeaders),
        metaJson: (0, store_sqlite_js_1.safeJsonString)(params.meta),
        ...requestPayload,
    });
    const cloneable = params.response &&
        typeof params.response.clone === "function" &&
        typeof params.response.arrayBuffer === "function";
    if (!cloneable) {
        store.recordEvent({
            sessionId: settings.sessionId,
            ts: Date.now(),
            sourceScope: "openclaw",
            sourceProcess: settings.sourceProcess,
            protocol: params.transport ?? protocolFromUrl(params.url),
            direction: "inbound",
            kind: "response",
            flowId,
            method: params.method,
            host: url.host,
            path: `${url.pathname}${url.search}`,
            status: params.response.status,
            contentType: typeof params.response.headers?.get === "function"
                ? (params.response.headers.get("content-type") ?? undefined)
                : undefined,
            headersJson: params.response.headers && typeof params.response.headers.entries === "function"
                ? (0, store_sqlite_js_1.safeJsonString)(Object.fromEntries(params.response.headers.entries()))
                : undefined,
            metaJson: (0, store_sqlite_js_1.safeJsonString)({ ...params.meta, bodyCapture: "unavailable" }),
        });
        return;
    }
    void params.response
        .clone()
        .arrayBuffer()
        .then((buffer) => {
        const responsePayload = (0, store_sqlite_js_1.persistEventPayload)(store, {
            data: Buffer.from(buffer),
            contentType: params.response.headers.get("content-type") ?? undefined,
        });
        store.recordEvent({
            sessionId: settings.sessionId,
            ts: Date.now(),
            sourceScope: "openclaw",
            sourceProcess: settings.sourceProcess,
            protocol: params.transport ?? protocolFromUrl(params.url),
            direction: "inbound",
            kind: "response",
            flowId,
            method: params.method,
            host: url.host,
            path: `${url.pathname}${url.search}`,
            status: params.response.status,
            contentType: params.response.headers.get("content-type") ?? undefined,
            headersJson: (0, store_sqlite_js_1.safeJsonString)(Object.fromEntries(params.response.headers.entries())),
            metaJson: (0, store_sqlite_js_1.safeJsonString)(params.meta),
            ...responsePayload,
        });
    })
        .catch((error) => {
        store.recordEvent({
            sessionId: settings.sessionId,
            ts: Date.now(),
            sourceScope: "openclaw",
            sourceProcess: settings.sourceProcess,
            protocol: params.transport ?? protocolFromUrl(params.url),
            direction: "local",
            kind: "error",
            flowId,
            method: params.method,
            host: url.host,
            path: `${url.pathname}${url.search}`,
            errorText: error instanceof Error ? error.message : String(error),
        });
    });
}
function captureWsEvent(params) {
    const settings = (0, env_js_1.resolveDebugProxySettings)();
    if (!settings.enabled) {
        return;
    }
    const store = (0, store_sqlite_js_1.getDebugProxyCaptureStore)(settings.dbPath, settings.blobDir);
    const url = new node_url_1.URL(params.url);
    const payload = (0, store_sqlite_js_1.persistEventPayload)(store, {
        data: params.payload,
        contentType: "application/json",
    });
    store.recordEvent({
        sessionId: settings.sessionId,
        ts: Date.now(),
        sourceScope: "openclaw",
        sourceProcess: settings.sourceProcess,
        protocol: protocolFromUrl(params.url),
        direction: params.direction,
        kind: params.kind,
        flowId: params.flowId,
        host: url.host,
        path: `${url.pathname}${url.search}`,
        closeCode: params.closeCode,
        errorText: params.errorText,
        metaJson: (0, store_sqlite_js_1.safeJsonString)(params.meta),
        ...payload,
    });
}
