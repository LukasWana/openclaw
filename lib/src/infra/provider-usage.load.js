"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadProviderUsageSummary = loadProviderUsageSummary;
const config_js_1 = require("../config/config.js");
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const fetch_js_1 = require("./fetch.js");
const provider_usage_auth_js_1 = require("./provider-usage.auth.js");
const provider_usage_shared_js_1 = require("./provider-usage.shared.js");
async function fetchProviderUsageSnapshotFallback(params) {
    void params.timeoutMs;
    void params.fetchFn;
    return {
        provider: params.auth.provider,
        displayName: provider_usage_shared_js_1.PROVIDER_LABELS[params.auth.provider] ?? params.auth.provider,
        windows: [],
        error: "Unsupported provider",
    };
}
async function fetchProviderUsageSnapshot(params) {
    const pluginSnapshot = await (0, provider_runtime_js_1.resolveProviderUsageSnapshotWithPlugin)({
        provider: params.auth.provider,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: {
            config: params.config,
            agentDir: params.agentDir,
            workspaceDir: params.workspaceDir,
            env: params.env,
            provider: params.auth.provider,
            token: params.auth.token,
            accountId: params.auth.accountId,
            timeoutMs: params.timeoutMs,
            fetchFn: params.fetchFn,
        },
    });
    if (pluginSnapshot) {
        return pluginSnapshot;
    }
    return await fetchProviderUsageSnapshotFallback({
        auth: params.auth,
        timeoutMs: params.timeoutMs,
        fetchFn: params.fetchFn,
    });
}
async function loadProviderUsageSummary(opts = {}) {
    const now = opts.now ?? Date.now();
    const timeoutMs = opts.timeoutMs ?? provider_usage_shared_js_1.DEFAULT_TIMEOUT_MS;
    const config = opts.config ?? (0, config_js_1.loadConfig)();
    const env = opts.env ?? process.env;
    const fetchFn = (0, fetch_js_1.resolveFetch)(opts.fetch);
    if (!fetchFn) {
        throw new Error("fetch is not available");
    }
    const auths = await (0, provider_usage_auth_js_1.resolveProviderAuths)({
        providers: opts.providers ?? provider_usage_shared_js_1.usageProviders,
        auth: opts.auth,
        agentDir: opts.agentDir,
        config,
        env,
    });
    if (auths.length === 0) {
        return { updatedAt: now, providers: [] };
    }
    const tasks = auths.map((auth) => (0, provider_usage_shared_js_1.withTimeout)(fetchProviderUsageSnapshot({
        auth,
        config,
        env,
        agentDir: opts.agentDir,
        workspaceDir: opts.workspaceDir,
        timeoutMs,
        fetchFn,
    }), timeoutMs + 1000, {
        provider: auth.provider,
        displayName: provider_usage_shared_js_1.PROVIDER_LABELS[auth.provider],
        windows: [],
        error: "Timeout",
    }));
    const snapshots = await Promise.all(tasks);
    const providers = snapshots.filter((entry) => {
        if (entry.windows.length > 0) {
            return true;
        }
        if (!entry.error) {
            return true;
        }
        return !provider_usage_shared_js_1.ignoredErrors.has(entry.error);
    });
    return { updatedAt: now, providers };
}
