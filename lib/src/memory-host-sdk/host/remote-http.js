"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRemoteBaseUrlPolicy = buildRemoteBaseUrlPolicy;
exports.withRemoteHttpResponse = withRemoteHttpResponse;
const fetch_guard_js_1 = require("../../infra/net/fetch-guard.js");
function buildRemoteBaseUrlPolicy(baseUrl) {
    const trimmed = baseUrl.trim();
    if (!trimmed) {
        return undefined;
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return undefined;
        }
        // Keep policy tied to the configured host so private operator endpoints
        // continue to work, while cross-host redirects stay blocked.
        return { allowedHostnames: [parsed.hostname] };
    }
    catch {
        return undefined;
    }
}
async function withRemoteHttpResponse(params) {
    const { response, release } = await (0, fetch_guard_js_1.fetchWithSsrFGuard)({
        url: params.url,
        fetchImpl: params.fetchImpl,
        init: params.init,
        policy: params.ssrfPolicy,
        auditContext: params.auditContext ?? "memory-remote",
    });
    try {
        return await params.onResponse(response);
    }
    finally {
        await release();
    }
}
