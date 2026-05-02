"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAttemptBootstrapContext = resolveAttemptBootstrapContext;
exports.buildContextEnginePromptCacheInfo = buildContextEnginePromptCacheInfo;
exports.findCurrentAttemptAssistantMessage = findCurrentAttemptAssistantMessage;
exports.resolvePromptCacheTouchTimestamp = resolvePromptCacheTouchTimestamp;
exports.buildLoopPromptCacheInfo = buildLoopPromptCacheInfo;
exports.runAttemptContextEngineBootstrap = runAttemptContextEngineBootstrap;
exports.assembleAttemptContextEngine = assembleAttemptContextEngine;
exports.finalizeAttemptContextEngineTurn = finalizeAttemptContextEngineTurn;
const usage_js_1 = require("../../usage.js");
async function resolveAttemptBootstrapContext(params) {
    const isContinuationTurn = params.bootstrapMode !== "full" &&
        params.contextInjectionMode === "continuation-skip" &&
        params.bootstrapContextRunKind !== "heartbeat" &&
        (await params.hasCompletedBootstrapTurn(params.sessionFile));
    const shouldRecordCompletedBootstrapTurn = !isContinuationTurn &&
        params.bootstrapContextMode !== "lightweight" &&
        params.bootstrapContextRunKind !== "heartbeat" &&
        params.bootstrapMode === "full";
    const context = isContinuationTurn
        ? { bootstrapFiles: [], contextFiles: [] }
        : await params.resolveBootstrapContextForRun();
    return {
        ...context,
        isContinuationTurn,
        shouldRecordCompletedBootstrapTurn,
    };
}
function buildContextEnginePromptCacheInfo(params) {
    const promptCache = {};
    if (params.retention) {
        promptCache.retention = params.retention;
    }
    if (params.lastCallUsage) {
        promptCache.lastCallUsage = { ...params.lastCallUsage };
    }
    if (params.observation) {
        promptCache.observation = {
            broke: params.observation.broke,
            ...(typeof params.observation.previousCacheRead === "number"
                ? { previousCacheRead: params.observation.previousCacheRead }
                : {}),
            ...(typeof params.observation.cacheRead === "number"
                ? { cacheRead: params.observation.cacheRead }
                : {}),
            ...(params.observation.changes && params.observation.changes.length > 0
                ? {
                    changes: params.observation.changes.map((change) => ({
                        code: change.code,
                        detail: change.detail,
                    })),
                }
                : {}),
        };
    }
    if (typeof params.lastCacheTouchAt === "number" && Number.isFinite(params.lastCacheTouchAt)) {
        promptCache.lastCacheTouchAt = params.lastCacheTouchAt;
    }
    return Object.keys(promptCache).length > 0 ? promptCache : undefined;
}
function findCurrentAttemptAssistantMessage(params) {
    return params.messagesSnapshot
        .slice(Math.max(0, params.prePromptMessageCount))
        .toReversed()
        .find((message) => message.role === "assistant");
}
function parsePromptCacheTouchTimestamp(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string") {
        const parsed = Date.parse(value);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return null;
}
/** Resolve the effective prompt-cache touch timestamp for the current assistant turn. */
function resolvePromptCacheTouchTimestamp(params) {
    const hasCacheUsage = typeof params.lastCallUsage?.cacheRead === "number" ||
        typeof params.lastCallUsage?.cacheWrite === "number";
    if (!hasCacheUsage) {
        return params.fallbackLastCacheTouchAt ?? null;
    }
    return (parsePromptCacheTouchTimestamp(params.assistantTimestamp) ??
        params.fallbackLastCacheTouchAt ??
        null);
}
function buildLoopPromptCacheInfo(params) {
    const currentAttemptAssistant = findCurrentAttemptAssistantMessage({
        messagesSnapshot: params.messagesSnapshot,
        prePromptMessageCount: params.prePromptMessageCount,
    });
    const lastCallUsage = (0, usage_js_1.normalizeUsage)(currentAttemptAssistant?.usage);
    return buildContextEnginePromptCacheInfo({
        retention: params.retention,
        lastCallUsage,
        lastCacheTouchAt: resolvePromptCacheTouchTimestamp({
            lastCallUsage,
            assistantTimestamp: currentAttemptAssistant?.timestamp,
            fallbackLastCacheTouchAt: params.fallbackLastCacheTouchAt,
        }),
    });
}
async function runAttemptContextEngineBootstrap(params) {
    if (!params.hadSessionFile ||
        !(params.contextEngine?.bootstrap || params.contextEngine?.maintain)) {
        return;
    }
    try {
        if (typeof params.contextEngine?.bootstrap === "function") {
            await params.contextEngine.bootstrap({
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                sessionFile: params.sessionFile,
            });
        }
        await params.runMaintenance({
            contextEngine: params.contextEngine,
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            sessionFile: params.sessionFile,
            reason: "bootstrap",
            sessionManager: params.sessionManager,
            runtimeContext: params.runtimeContext,
        });
    }
    catch (bootstrapErr) {
        params.warn(`context engine bootstrap failed: ${String(bootstrapErr)}`);
    }
}
async function assembleAttemptContextEngine(params) {
    if (!params.contextEngine) {
        return undefined;
    }
    return await params.contextEngine.assemble({
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        messages: params.messages,
        tokenBudget: params.tokenBudget,
        ...(params.availableTools ? { availableTools: params.availableTools } : {}),
        ...(params.citationsMode ? { citationsMode: params.citationsMode } : {}),
        model: params.modelId,
        ...(params.prompt !== undefined ? { prompt: params.prompt } : {}),
    });
}
async function finalizeAttemptContextEngineTurn(params) {
    if (!params.contextEngine) {
        return { postTurnFinalizationSucceeded: true };
    }
    let postTurnFinalizationSucceeded = true;
    if (typeof params.contextEngine.afterTurn === "function") {
        try {
            await params.contextEngine.afterTurn({
                sessionId: params.sessionIdUsed,
                sessionKey: params.sessionKey,
                sessionFile: params.sessionFile,
                messages: params.messagesSnapshot,
                prePromptMessageCount: params.prePromptMessageCount,
                tokenBudget: params.tokenBudget,
                runtimeContext: params.runtimeContext,
            });
        }
        catch (afterTurnErr) {
            postTurnFinalizationSucceeded = false;
            params.warn(`context engine afterTurn failed: ${String(afterTurnErr)}`);
        }
    }
    else {
        const newMessages = params.messagesSnapshot.slice(params.prePromptMessageCount);
        if (newMessages.length > 0) {
            if (typeof params.contextEngine.ingestBatch === "function") {
                try {
                    await params.contextEngine.ingestBatch({
                        sessionId: params.sessionIdUsed,
                        sessionKey: params.sessionKey,
                        messages: newMessages,
                    });
                }
                catch (ingestErr) {
                    postTurnFinalizationSucceeded = false;
                    params.warn(`context engine ingest failed: ${String(ingestErr)}`);
                }
            }
            else {
                for (const msg of newMessages) {
                    try {
                        await params.contextEngine.ingest?.({
                            sessionId: params.sessionIdUsed,
                            sessionKey: params.sessionKey,
                            message: msg,
                        });
                    }
                    catch (ingestErr) {
                        postTurnFinalizationSucceeded = false;
                        params.warn(`context engine ingest failed: ${String(ingestErr)}`);
                    }
                }
            }
        }
    }
    if (!params.promptError &&
        !params.aborted &&
        !params.yieldAborted &&
        postTurnFinalizationSucceeded) {
        await params.runMaintenance({
            contextEngine: params.contextEngine,
            sessionId: params.sessionIdUsed,
            sessionKey: params.sessionKey,
            sessionFile: params.sessionFile,
            reason: "turn",
            sessionManager: params.sessionManager,
            runtimeContext: params.runtimeContext,
        });
    }
    return { postTurnFinalizationSucceeded };
}
