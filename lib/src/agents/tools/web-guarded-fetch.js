"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchWithWebToolsNetworkGuard = fetchWithWebToolsNetworkGuard;
exports.withTrustedWebToolsEndpoint = withTrustedWebToolsEndpoint;
exports.withStrictWebToolsEndpoint = withStrictWebToolsEndpoint;
const fetch_guard_js_1 = require("../../infra/net/fetch-guard.js");
const WEB_TOOLS_TRUSTED_NETWORK_SSRF_POLICY = {
    dangerouslyAllowPrivateNetwork: true,
    allowRfc2544BenchmarkRange: true,
};
function resolveTimeoutMs(params) {
    if (typeof params.timeoutMs === "number" && Number.isFinite(params.timeoutMs)) {
        return params.timeoutMs;
    }
    if (typeof params.timeoutSeconds === "number" && Number.isFinite(params.timeoutSeconds)) {
        return params.timeoutSeconds * 1000;
    }
    return undefined;
}
async function fetchWithWebToolsNetworkGuard(params) {
    const { timeoutSeconds, useEnvProxy, ...rest } = params;
    const resolved = {
        ...rest,
        timeoutMs: resolveTimeoutMs({ timeoutMs: rest.timeoutMs, timeoutSeconds }),
    };
    return (0, fetch_guard_js_1.fetchWithSsrFGuard)(useEnvProxy
        ? (0, fetch_guard_js_1.withTrustedEnvProxyGuardedFetchMode)(resolved)
        : (0, fetch_guard_js_1.withStrictGuardedFetchMode)(resolved));
}
async function withWebToolsNetworkGuard(params, run) {
    const { response, finalUrl, release } = await fetchWithWebToolsNetworkGuard(params);
    try {
        return await run({ response, finalUrl });
    }
    finally {
        await release();
    }
}
async function withTrustedWebToolsEndpoint(params, run) {
    return await withWebToolsNetworkGuard({
        ...params,
        policy: WEB_TOOLS_TRUSTED_NETWORK_SSRF_POLICY,
        useEnvProxy: true,
    }, run);
}
async function withStrictWebToolsEndpoint(params, run) {
    return await withWebToolsNetworkGuard(params, run);
}
