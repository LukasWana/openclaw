"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistSessionUsageUpdate = persistSessionUsageUpdate;
const cli_session_js_1 = require("../../agents/cli-session.js");
const usage_js_1 = require("../../agents/usage.js");
const config_js_1 = require("../../config/config.js");
const sessions_js_1 = require("../../config/sessions.js");
const globals_js_1 = require("../../globals.js");
const usage_format_js_1 = require("../../utils/usage-format.js");
function applyCliSessionIdToSessionPatch(params, entry, patch) {
    const cliProvider = params.providerUsed ?? entry.modelProvider;
    if (params.cliSessionBinding && cliProvider) {
        const nextEntry = { ...entry, ...patch };
        (0, cli_session_js_1.setCliSessionBinding)(nextEntry, cliProvider, params.cliSessionBinding);
        return {
            ...patch,
            cliSessionIds: nextEntry.cliSessionIds,
            cliSessionBindings: nextEntry.cliSessionBindings,
            claudeCliSessionId: nextEntry.claudeCliSessionId,
        };
    }
    if (params.cliSessionId && cliProvider) {
        const nextEntry = { ...entry, ...patch };
        (0, cli_session_js_1.setCliSessionId)(nextEntry, cliProvider, params.cliSessionId);
        return {
            ...patch,
            cliSessionIds: nextEntry.cliSessionIds,
            cliSessionBindings: nextEntry.cliSessionBindings,
            claudeCliSessionId: nextEntry.claudeCliSessionId,
        };
    }
    return patch;
}
function resolveNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}
function estimateSessionRunCostUsd(params) {
    if (!(0, usage_js_1.hasNonzeroUsage)(params.usage)) {
        return undefined;
    }
    const cost = (0, usage_format_js_1.resolveModelCostConfig)({
        provider: params.providerUsed,
        model: params.modelUsed,
        config: params.cfg,
    });
    return resolveNonNegativeNumber((0, usage_format_js_1.estimateUsageCost)({ usage: params.usage, cost }));
}
async function persistSessionUsageUpdate(params) {
    const { storePath, sessionKey } = params;
    if (!storePath || !sessionKey) {
        return;
    }
    const label = params.logLabel ? `${params.logLabel} ` : "";
    const cfg = params.cfg ?? (0, config_js_1.loadConfig)();
    const hasUsage = (0, usage_js_1.hasNonzeroUsage)(params.usage);
    const hasPromptTokens = typeof params.promptTokens === "number" &&
        Number.isFinite(params.promptTokens) &&
        params.promptTokens > 0;
    const hasFreshContextSnapshot = Boolean(params.lastCallUsage) || hasPromptTokens || params.usageIsContextSnapshot === true;
    if (hasUsage || hasFreshContextSnapshot) {
        try {
            await (0, sessions_js_1.updateSessionStoreEntry)({
                storePath,
                sessionKey,
                update: async (entry) => {
                    const resolvedContextTokens = params.contextTokensUsed ?? entry.contextTokens;
                    // Use last-call usage for totalTokens when available. The accumulated
                    // `usage.input` sums input tokens from every API call in the run
                    // (tool-use loops, compaction retries), overstating actual context.
                    // `lastCallUsage` reflects only the final API call — the true context.
                    const usageForContext = params.lastCallUsage ??
                        (params.usageIsContextSnapshot === true ? params.usage : undefined);
                    const totalTokens = hasFreshContextSnapshot
                        ? (0, usage_js_1.deriveSessionTotalTokens)({
                            usage: usageForContext,
                            contextTokens: resolvedContextTokens,
                            promptTokens: params.promptTokens,
                        })
                        : undefined;
                    const runEstimatedCostUsd = estimateSessionRunCostUsd({
                        cfg,
                        usage: params.usage,
                        providerUsed: params.providerUsed ?? entry.modelProvider,
                        modelUsed: params.modelUsed ?? entry.model,
                    });
                    const existingEstimatedCostUsd = resolveNonNegativeNumber(entry.estimatedCostUsd) ?? 0;
                    const patch = {
                        modelProvider: params.providerUsed ?? entry.modelProvider,
                        model: params.modelUsed ?? entry.model,
                        contextTokens: resolvedContextTokens,
                        systemPromptReport: params.systemPromptReport ?? entry.systemPromptReport,
                        updatedAt: Date.now(),
                    };
                    if (hasUsage) {
                        patch.inputTokens = params.usage?.input ?? 0;
                        patch.outputTokens = params.usage?.output ?? 0;
                        // Cache counters should reflect the latest context snapshot when
                        // available, not accumulated per-call totals across a whole run.
                        const cacheUsage = params.lastCallUsage ?? params.usage;
                        patch.cacheRead = cacheUsage?.cacheRead ?? 0;
                        patch.cacheWrite = cacheUsage?.cacheWrite ?? 0;
                    }
                    if (runEstimatedCostUsd !== undefined) {
                        patch.estimatedCostUsd = existingEstimatedCostUsd + runEstimatedCostUsd;
                    }
                    else if (entry.estimatedCostUsd !== undefined) {
                        patch.estimatedCostUsd = entry.estimatedCostUsd;
                    }
                    // Missing a last-call snapshot (and promptTokens fallback) means
                    // context utilization is stale/unknown.
                    patch.totalTokens = totalTokens;
                    patch.totalTokensFresh = typeof totalTokens === "number";
                    return applyCliSessionIdToSessionPatch(params, entry, patch);
                },
            });
        }
        catch (err) {
            (0, globals_js_1.logVerbose)(`failed to persist ${label}usage update: ${String(err)}`);
        }
        return;
    }
    if (params.modelUsed || params.contextTokensUsed) {
        try {
            await (0, sessions_js_1.updateSessionStoreEntry)({
                storePath,
                sessionKey,
                update: async (entry) => {
                    const patch = {
                        modelProvider: params.providerUsed ?? entry.modelProvider,
                        model: params.modelUsed ?? entry.model,
                        contextTokens: params.contextTokensUsed ?? entry.contextTokens,
                        systemPromptReport: params.systemPromptReport ?? entry.systemPromptReport,
                        updatedAt: Date.now(),
                    };
                    return applyCliSessionIdToSessionPatch(params, entry, patch);
                },
            });
        }
        catch (err) {
            (0, globals_js_1.logVerbose)(`failed to persist ${label}model/context update: ${String(err)}`);
        }
    }
}
