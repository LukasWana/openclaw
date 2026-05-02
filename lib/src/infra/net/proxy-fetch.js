"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROXY_FETCH_PROXY_URL = void 0;
exports.makeProxyFetch = makeProxyFetch;
exports.getProxyUrlFromFetch = getProxyUrlFromFetch;
exports.resolveProxyFetchFromEnv = resolveProxyFetchFromEnv;
const undici_1 = require("undici");
const logger_js_1 = require("../../logger.js");
const errors_js_1 = require("../errors.js");
const proxy_env_js_1 = require("./proxy-env.js");
exports.PROXY_FETCH_PROXY_URL = Symbol.for("openclaw.proxyFetch.proxyUrl");
/**
 * Create a fetch function that routes requests through the given HTTP proxy.
 * Uses undici's ProxyAgent under the hood.
 */
function makeProxyFetch(proxyUrl) {
    let agent = null;
    const resolveAgent = () => {
        if (!agent) {
            agent = new undici_1.ProxyAgent(proxyUrl);
        }
        return agent;
    };
    // undici's fetch is runtime-compatible with global fetch but the types diverge
    // on stream/body internals. Single cast at the boundary keeps the rest type-safe.
    const proxyFetch = ((input, init) => (0, undici_1.fetch)(input, {
        ...init,
        dispatcher: resolveAgent(),
    }));
    Object.defineProperty(proxyFetch, exports.PROXY_FETCH_PROXY_URL, {
        value: proxyUrl,
        enumerable: false,
        configurable: false,
        writable: false,
    });
    return proxyFetch;
}
function getProxyUrlFromFetch(fetchImpl) {
    const proxyUrl = fetchImpl?.[exports.PROXY_FETCH_PROXY_URL];
    if (typeof proxyUrl !== "string") {
        return undefined;
    }
    const trimmed = proxyUrl.trim();
    return trimmed ? trimmed : undefined;
}
/**
 * Resolve a proxy-aware fetch from standard environment variables
 * (HTTPS_PROXY, HTTP_PROXY, https_proxy, http_proxy).
 * Respects NO_PROXY / no_proxy exclusions via undici's EnvHttpProxyAgent.
 * Returns undefined when no proxy is configured.
 * Gracefully returns undefined if the proxy URL is malformed.
 */
function resolveProxyFetchFromEnv(env = process.env) {
    if (!(0, proxy_env_js_1.hasEnvHttpProxyConfigured)("https", env)) {
        return undefined;
    }
    try {
        const agent = new undici_1.EnvHttpProxyAgent();
        return ((input, init) => (0, undici_1.fetch)(input, {
            ...init,
            dispatcher: agent,
        }));
    }
    catch (err) {
        (0, logger_js_1.logWarn)(`Proxy env var set but agent creation failed — falling back to direct fetch: ${(0, errors_js_1.formatErrorMessage)(err)}`);
        return undefined;
    }
}
