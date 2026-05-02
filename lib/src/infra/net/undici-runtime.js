"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TEST_UNDICI_RUNTIME_DEPS_KEY = void 0;
exports.loadUndiciRuntimeDeps = loadUndiciRuntimeDeps;
exports.createHttp1Agent = createHttp1Agent;
exports.createHttp1EnvHttpProxyAgent = createHttp1EnvHttpProxyAgent;
exports.createHttp1ProxyAgent = createHttp1ProxyAgent;
const node_module_1 = require("node:module");
exports.TEST_UNDICI_RUNTIME_DEPS_KEY = "__OPENCLAW_TEST_UNDICI_RUNTIME_DEPS__";
// Guarded fetch dispatchers intentionally stay on HTTP/1.1. Undici 8 enables
// HTTP/2 ALPN by default, but our guarded paths rely on dispatcher overrides
// that have not been reliable on the HTTP/2 path yet.
const HTTP1_ONLY_DISPATCHER_OPTIONS = Object.freeze({
    allowH2: false,
});
function isUndiciRuntimeDeps(value) {
    return (typeof value === "object" &&
        value !== null &&
        typeof value.Agent === "function" &&
        typeof value.EnvHttpProxyAgent === "function" &&
        typeof value.ProxyAgent === "function" &&
        typeof value.fetch === "function");
}
function loadUndiciRuntimeDeps() {
    const override = globalThis[exports.TEST_UNDICI_RUNTIME_DEPS_KEY];
    if (isUndiciRuntimeDeps(override)) {
        return override;
    }
    const require = (0, node_module_1.createRequire)(import.meta.url);
    const undici = require("undici");
    return {
        Agent: undici.Agent,
        EnvHttpProxyAgent: undici.EnvHttpProxyAgent,
        FormData: undici.FormData,
        ProxyAgent: undici.ProxyAgent,
        fetch: undici.fetch,
    };
}
function withHttp1OnlyDispatcherOptions(options) {
    if (!options) {
        return { ...HTTP1_ONLY_DISPATCHER_OPTIONS };
    }
    return {
        ...options,
        ...HTTP1_ONLY_DISPATCHER_OPTIONS,
    };
}
function createHttp1Agent(options) {
    const { Agent } = loadUndiciRuntimeDeps();
    return new Agent(withHttp1OnlyDispatcherOptions(options));
}
function createHttp1EnvHttpProxyAgent(options) {
    const { EnvHttpProxyAgent } = loadUndiciRuntimeDeps();
    return new EnvHttpProxyAgent(withHttp1OnlyDispatcherOptions(options));
}
function createHttp1ProxyAgent(options) {
    const { ProxyAgent } = loadUndiciRuntimeDeps();
    if (typeof options === "string" || options instanceof URL) {
        return new ProxyAgent(withHttp1OnlyDispatcherOptions({ uri: options.toString() }));
    }
    return new ProxyAgent(withHttp1OnlyDispatcherOptions(options));
}
