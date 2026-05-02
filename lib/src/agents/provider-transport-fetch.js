"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGuardedModelFetch = buildGuardedModelFetch;
const fetch_guard_js_1 = require("../infra/net/fetch-guard.js");
const env_js_1 = require("../proxy-capture/env.js");
const provider_request_config_js_1 = require("./provider-request-config.js");
function buildManagedResponse(response, release) {
    if (!response.body) {
        void release();
        return response;
    }
    const source = response.body;
    let reader;
    let released = false;
    const finalize = async () => {
        if (released) {
            return;
        }
        released = true;
        await release().catch(() => undefined);
    };
    const wrappedBody = new ReadableStream({
        start() {
            reader = source.getReader();
        },
        async pull(controller) {
            try {
                const chunk = await reader?.read();
                if (!chunk || chunk.done) {
                    controller.close();
                    await finalize();
                    return;
                }
                controller.enqueue(chunk.value);
            }
            catch (error) {
                controller.error(error);
                await finalize();
            }
        },
        async cancel(reason) {
            try {
                await reader?.cancel(reason);
            }
            finally {
                await finalize();
            }
        },
    });
    return new Response(wrappedBody, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
    });
}
function resolveModelRequestPolicy(model) {
    const debugProxy = (0, env_js_1.resolveDebugProxySettings)();
    let explicitDebugProxyUrl;
    if (debugProxy.enabled && debugProxy.proxyUrl) {
        try {
            if (new URL(model.baseUrl).protocol === "https:") {
                explicitDebugProxyUrl = debugProxy.proxyUrl;
            }
        }
        catch {
            // Non-URL provider base URLs cannot use the debug proxy override safely.
        }
    }
    const request = (0, provider_request_config_js_1.mergeModelProviderRequestOverrides)((0, provider_request_config_js_1.getModelProviderRequestTransport)(model), {
        proxy: explicitDebugProxyUrl
            ? {
                mode: "explicit-proxy",
                url: explicitDebugProxyUrl,
            }
            : undefined,
    });
    return (0, provider_request_config_js_1.resolveProviderRequestPolicyConfig)({
        provider: model.provider,
        api: model.api,
        baseUrl: model.baseUrl,
        capability: "llm",
        transport: "stream",
        request,
        allowPrivateNetwork: request?.allowPrivateNetwork === true,
    });
}
function buildGuardedModelFetch(model) {
    const requestConfig = resolveModelRequestPolicy(model);
    const dispatcherPolicy = (0, provider_request_config_js_1.buildProviderRequestDispatcherPolicy)(requestConfig);
    return async (input, init) => {
        const request = input instanceof Request ? new Request(input, init) : undefined;
        const url = request?.url ??
            (input instanceof URL
                ? input.toString()
                : typeof input === "string"
                    ? input
                    : (() => {
                        throw new Error("Unsupported fetch input for transport-aware model request");
                    })());
        const requestInit = request &&
            {
                method: request.method,
                headers: request.headers,
                body: request.body ?? undefined,
                redirect: request.redirect,
                signal: request.signal,
                ...(request.body ? { duplex: "half" } : {}),
            };
        const result = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
            url,
            init: requestInit ?? init,
            capture: {
                meta: {
                    provider: model.provider,
                    api: model.api,
                    model: model.id,
                },
            },
            dispatcherPolicy,
            // Provider transport intentionally keeps the secure default and never
            // replays unsafe request bodies across cross-origin redirects.
            allowCrossOriginUnsafeRedirectReplay: false,
            ...(requestConfig.allowPrivateNetwork ? { policy: { allowPrivateNetwork: true } } : {}),
        });
        return buildManagedResponse(result.response, result.release);
    };
}
