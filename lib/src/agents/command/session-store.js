"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSessionStoreAfterAgentRun = updateSessionStoreAfterAgentRun;
const sessions_js_1 = require("../../config/sessions.js");
const cli_session_js_1 = require("../cli-session.js");
const defaults_js_1 = require("../defaults.js");
const model_selection_js_1 = require("../model-selection.js");
const usage_js_1 = require("../usage.js");
let usageFormatModulePromise;
let contextModulePromise;
async function getUsageFormatModule() {
    usageFormatModulePromise ?? (usageFormatModulePromise = Promise.resolve().then(() => __importStar(require("../../utils/usage-format.js"))));
    return await usageFormatModulePromise;
}
async function getContextModule() {
    contextModulePromise ?? (contextModulePromise = Promise.resolve().then(() => __importStar(require("../context.js"))));
    return await contextModulePromise;
}
function resolveNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}
async function updateSessionStoreAfterAgentRun(params) {
    const { cfg, sessionId, sessionKey, storePath, sessionStore, defaultProvider, defaultModel, fallbackProvider, fallbackModel, result, } = params;
    const usage = result.meta.agentMeta?.usage;
    const promptTokens = result.meta.agentMeta?.promptTokens;
    const compactionsThisRun = Math.max(0, result.meta.agentMeta?.compactionCount ?? 0);
    const modelUsed = result.meta.agentMeta?.model ?? fallbackModel ?? defaultModel;
    const providerUsed = result.meta.agentMeta?.provider ?? fallbackProvider ?? defaultProvider;
    const contextTokens = typeof params.contextTokensOverride === "number" && params.contextTokensOverride > 0
        ? params.contextTokensOverride
        : ((await getContextModule()).resolveContextTokensForModel({
            cfg,
            provider: providerUsed,
            model: modelUsed,
            fallbackContextTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
            allowAsyncLoad: false,
        }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS);
    const entry = sessionStore[sessionKey] ?? {
        sessionId,
        updatedAt: Date.now(),
    };
    const next = {
        ...entry,
        sessionId,
        updatedAt: Date.now(),
        contextTokens,
    };
    (0, sessions_js_1.setSessionRuntimeModel)(next, {
        provider: providerUsed,
        model: modelUsed,
    });
    if ((0, model_selection_js_1.isCliProvider)(providerUsed, cfg)) {
        const cliSessionBinding = result.meta.agentMeta?.cliSessionBinding;
        if (cliSessionBinding?.sessionId?.trim()) {
            (0, cli_session_js_1.setCliSessionBinding)(next, providerUsed, cliSessionBinding);
        }
        else {
            const cliSessionId = result.meta.agentMeta?.sessionId?.trim();
            if (cliSessionId) {
                (0, cli_session_js_1.setCliSessionId)(next, providerUsed, cliSessionId);
            }
        }
    }
    next.abortedLastRun = result.meta.aborted ?? false;
    if (result.meta.systemPromptReport) {
        next.systemPromptReport = result.meta.systemPromptReport;
    }
    if ((0, usage_js_1.hasNonzeroUsage)(usage)) {
        const { estimateUsageCost, resolveModelCostConfig } = await getUsageFormatModule();
        const input = usage.input ?? 0;
        const output = usage.output ?? 0;
        const totalTokens = (0, usage_js_1.deriveSessionTotalTokens)({
            usage: promptTokens ? undefined : usage,
            contextTokens,
            promptTokens,
        });
        const runEstimatedCostUsd = resolveNonNegativeNumber(estimateUsageCost({
            usage,
            cost: resolveModelCostConfig({
                provider: providerUsed,
                model: modelUsed,
                config: cfg,
            }),
        }));
        next.inputTokens = input;
        next.outputTokens = output;
        if (typeof totalTokens === "number" && Number.isFinite(totalTokens) && totalTokens > 0) {
            next.totalTokens = totalTokens;
            next.totalTokensFresh = true;
        }
        else {
            next.totalTokens = undefined;
            next.totalTokensFresh = false;
        }
        next.cacheRead = usage.cacheRead ?? 0;
        next.cacheWrite = usage.cacheWrite ?? 0;
        if (runEstimatedCostUsd !== undefined) {
            next.estimatedCostUsd =
                (resolveNonNegativeNumber(entry.estimatedCostUsd) ?? 0) + runEstimatedCostUsd;
        }
    }
    if (compactionsThisRun > 0) {
        next.compactionCount = (entry.compactionCount ?? 0) + compactionsThisRun;
    }
    const persisted = await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
        const merged = (0, sessions_js_1.mergeSessionEntry)(store[sessionKey], next);
        store[sessionKey] = merged;
        return merged;
    });
    sessionStore[sessionKey] = persisted;
}
