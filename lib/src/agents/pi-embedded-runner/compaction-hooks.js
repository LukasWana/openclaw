"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPostCompactionSideEffects = runPostCompactionSideEffects;
exports.asCompactionHookRunner = asCompactionHookRunner;
exports.buildBeforeCompactionHookMetrics = buildBeforeCompactionHookMetrics;
exports.runBeforeCompactionHooks = runBeforeCompactionHooks;
exports.estimateTokensAfterCompaction = estimateTokensAfterCompaction;
exports.runAfterCompactionHooks = runAfterCompactionHooks;
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const errors_js_1 = require("../../infra/errors.js");
const memory_runtime_js_1 = require("../../plugins/memory-runtime.js");
const transcript_events_js_1 = require("../../sessions/transcript-events.js");
const agent_scope_js_1 = require("../agent-scope.js");
const memory_search_js_1 = require("../memory-search.js");
const logger_js_1 = require("./logger.js");
function resolvePostCompactionIndexSyncMode(config) {
    const mode = config?.agents?.defaults?.compaction?.postIndexSync;
    if (mode === "off" || mode === "async" || mode === "await") {
        return mode;
    }
    return "async";
}
async function runPostCompactionSessionMemorySync(params) {
    if (!params.config) {
        return;
    }
    try {
        const sessionFile = params.sessionFile.trim();
        if (!sessionFile) {
            return;
        }
        const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: params.config,
        });
        const resolvedMemory = (0, memory_search_js_1.resolveMemorySearchConfig)(params.config, agentId);
        if (!resolvedMemory || !resolvedMemory.sources.includes("sessions")) {
            return;
        }
        if (!resolvedMemory.sync.sessions.postCompactionForce) {
            return;
        }
        const { manager } = await (0, memory_runtime_js_1.getActiveMemorySearchManager)({
            cfg: params.config,
            agentId,
        });
        if (!manager?.sync) {
            return;
        }
        await manager.sync({
            reason: "post-compaction",
            sessionFiles: [sessionFile],
        });
    }
    catch (err) {
        logger_js_1.log.warn(`memory sync skipped (post-compaction): ${(0, errors_js_1.formatErrorMessage)(err)}`);
    }
}
function syncPostCompactionSessionMemory(params) {
    if (params.mode === "off" || !params.config) {
        return Promise.resolve();
    }
    const syncTask = runPostCompactionSessionMemorySync({
        config: params.config,
        sessionKey: params.sessionKey,
        sessionFile: params.sessionFile,
    });
    if (params.mode === "await") {
        return syncTask;
    }
    void syncTask;
    return Promise.resolve();
}
async function runPostCompactionSideEffects(params) {
    const sessionFile = params.sessionFile.trim();
    if (!sessionFile) {
        return;
    }
    (0, transcript_events_js_1.emitSessionTranscriptUpdate)(sessionFile);
    await syncPostCompactionSessionMemory({
        config: params.config,
        sessionKey: params.sessionKey,
        sessionFile,
        mode: resolvePostCompactionIndexSyncMode(params.config),
    });
}
function asCompactionHookRunner(hookRunner) {
    if (!hookRunner) {
        return null;
    }
    return {
        hasHooks: (hookName) => hookRunner.hasHooks?.(hookName) ?? false,
        runBeforeCompaction: hookRunner.runBeforeCompaction?.bind(hookRunner),
        runAfterCompaction: hookRunner.runAfterCompaction?.bind(hookRunner),
    };
}
function estimateTokenCountSafe(messages, estimateTokensFn) {
    try {
        let total = 0;
        for (const message of messages) {
            total += estimateTokensFn(message);
        }
        return total;
    }
    catch {
        return undefined;
    }
}
function buildBeforeCompactionHookMetrics(params) {
    return {
        messageCountOriginal: params.originalMessages.length,
        tokenCountOriginal: estimateTokenCountSafe(params.originalMessages, params.estimateTokensFn),
        messageCountBefore: params.currentMessages.length,
        tokenCountBefore: params.observedTokenCount ??
            estimateTokenCountSafe(params.currentMessages, params.estimateTokensFn),
    };
}
async function runBeforeCompactionHooks(params) {
    const missingSessionKey = !params.sessionKey || !params.sessionKey.trim();
    const hookSessionKey = params.sessionKey?.trim() || params.sessionId;
    try {
        const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("session", "compact:before", hookSessionKey, {
            sessionId: params.sessionId,
            missingSessionKey,
            messageCount: params.metrics.messageCountBefore,
            tokenCount: params.metrics.tokenCountBefore,
            messageCountOriginal: params.metrics.messageCountOriginal,
            tokenCountOriginal: params.metrics.tokenCountOriginal,
        });
        await (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
    }
    catch (err) {
        logger_js_1.log.warn("session:compact:before hook failed", {
            errorMessage: (0, errors_js_1.formatErrorMessage)(err),
            errorStack: err instanceof Error ? err.stack : undefined,
        });
    }
    if (params.hookRunner?.hasHooks?.("before_compaction")) {
        try {
            await params.hookRunner.runBeforeCompaction?.({
                messageCount: params.metrics.messageCountBefore,
                tokenCount: params.metrics.tokenCountBefore,
            }, {
                sessionId: params.sessionId,
                agentId: params.sessionAgentId,
                sessionKey: hookSessionKey,
                workspaceDir: params.workspaceDir,
                messageProvider: params.messageProvider,
            });
        }
        catch (err) {
            logger_js_1.log.warn("before_compaction hook failed", {
                errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                errorStack: err instanceof Error ? err.stack : undefined,
            });
        }
    }
    return {
        hookSessionKey,
        missingSessionKey,
    };
}
function estimateTokensAfterCompaction(params) {
    const tokensAfter = estimateTokenCountSafe(params.messagesAfter, params.estimateTokensFn);
    if (tokensAfter === undefined) {
        return undefined;
    }
    const sanityCheckBaseline = params.observedTokenCount ?? params.fullSessionTokensBefore;
    if (sanityCheckBaseline > 0 &&
        tokensAfter >
            (params.observedTokenCount !== undefined ? sanityCheckBaseline : sanityCheckBaseline * 1.1)) {
        return undefined;
    }
    return tokensAfter;
}
async function runAfterCompactionHooks(params) {
    try {
        const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("session", "compact:after", params.hookSessionKey, {
            sessionId: params.sessionId,
            missingSessionKey: params.missingSessionKey,
            messageCount: params.messageCountAfter,
            tokenCount: params.tokensAfter,
            compactedCount: params.compactedCount,
            summaryLength: params.summaryLength,
            tokensBefore: params.tokensBefore,
            tokensAfter: params.tokensAfter,
            firstKeptEntryId: params.firstKeptEntryId,
        });
        await (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
    }
    catch (err) {
        logger_js_1.log.warn("session:compact:after hook failed", {
            errorMessage: (0, errors_js_1.formatErrorMessage)(err),
            errorStack: err instanceof Error ? err.stack : undefined,
        });
    }
    if (params.hookRunner?.hasHooks?.("after_compaction")) {
        try {
            await params.hookRunner.runAfterCompaction?.({
                messageCount: params.messageCountAfter,
                tokenCount: params.tokensAfter,
                compactedCount: params.compactedCount,
                sessionFile: params.sessionFile,
            }, {
                sessionId: params.sessionId,
                agentId: params.sessionAgentId,
                sessionKey: params.hookSessionKey,
                workspaceDir: params.workspaceDir,
                messageProvider: params.messageProvider,
            });
        }
        catch (err) {
            logger_js_1.log.warn("after_compaction hook failed", {
                errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                errorStack: err instanceof Error ? err.stack : undefined,
            });
        }
    }
}
