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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setAgentRunnerMemoryTestDeps = setAgentRunnerMemoryTestDeps;
exports.estimatePromptTokensForMemoryFlush = estimatePromptTokensForMemoryFlush;
exports.resolveEffectivePromptTokens = resolveEffectivePromptTokens;
exports.readPromptTokensFromSessionLog = readPromptTokensFromSessionLog;
exports.runPreflightCompactionIfNeeded = runPreflightCompactionIfNeeded;
exports.runMemoryFlushIfNeeded = runMemoryFlushIfNeeded;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const bootstrap_budget_js_1 = require("../../agents/bootstrap-budget.js");
const compaction_js_1 = require("../../agents/compaction.js");
const model_fallback_js_1 = require("../../agents/model-fallback.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const sandbox_js_1 = require("../../agents/sandbox.js");
const usage_js_1 = require("../../agents/usage.js");
const sessions_js_1 = require("../../config/sessions.js");
const session_utils_fs_js_1 = require("../../gateway/session-utils.fs.js");
const globals_js_1 = require("../../globals.js");
const agent_events_js_1 = require("../../infra/agent-events.js");
const memory_state_js_1 = require("../../plugins/memory-state.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const agent_runner_utils_js_1 = require("./agent-runner-utils.js");
const memory_flush_js_1 = require("./memory-flush.js");
const post_compaction_context_js_1 = require("./post-compaction-context.js");
const queue_js_1 = require("./queue.js");
const session_updates_js_1 = require("./session-updates.js");
async function compactEmbeddedPiSessionDefault(...args) {
    const { compactEmbeddedPiSession } = await Promise.resolve().then(() => __importStar(require("../../agents/pi-embedded.js")));
    return await compactEmbeddedPiSession(...args);
}
async function runEmbeddedPiAgentDefault(...args) {
    const { runEmbeddedPiAgent } = await Promise.resolve().then(() => __importStar(require("../../agents/pi-embedded.js")));
    return await runEmbeddedPiAgent(...args);
}
const memoryDeps = {
    compactEmbeddedPiSession: compactEmbeddedPiSessionDefault,
    runWithModelFallback: model_fallback_js_1.runWithModelFallback,
    runEmbeddedPiAgent: runEmbeddedPiAgentDefault,
    registerAgentRunContext: agent_events_js_1.registerAgentRunContext,
    refreshQueuedFollowupSession: queue_js_1.refreshQueuedFollowupSession,
    incrementCompactionCount: session_updates_js_1.incrementCompactionCount,
    updateSessionStoreEntry: sessions_js_1.updateSessionStoreEntry,
    randomUUID: () => node_crypto_1.default.randomUUID(),
    now: () => Date.now(),
};
function setAgentRunnerMemoryTestDeps(overrides) {
    Object.assign(memoryDeps, {
        runWithModelFallback: model_fallback_js_1.runWithModelFallback,
        compactEmbeddedPiSession: compactEmbeddedPiSessionDefault,
        runEmbeddedPiAgent: runEmbeddedPiAgentDefault,
        registerAgentRunContext: agent_events_js_1.registerAgentRunContext,
        refreshQueuedFollowupSession: queue_js_1.refreshQueuedFollowupSession,
        incrementCompactionCount: session_updates_js_1.incrementCompactionCount,
        updateSessionStoreEntry: sessions_js_1.updateSessionStoreEntry,
        randomUUID: () => node_crypto_1.default.randomUUID(),
        now: () => Date.now(),
        ...overrides,
    });
}
function estimatePromptTokensForMemoryFlush(prompt) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(prompt);
    if (!trimmed) {
        return undefined;
    }
    const message = { role: "user", content: trimmed, timestamp: Date.now() };
    const tokens = (0, compaction_js_1.estimateMessagesTokens)([message]);
    if (!Number.isFinite(tokens) || tokens <= 0) {
        return undefined;
    }
    return Math.ceil(tokens);
}
function resolveEffectivePromptTokens(basePromptTokens, lastOutputTokens, promptTokenEstimate) {
    const base = Math.max(0, basePromptTokens ?? 0);
    const output = Math.max(0, lastOutputTokens ?? 0);
    const estimate = Math.max(0, promptTokenEstimate ?? 0);
    // Flush gating projects the next input context by adding the previous
    // completion and the current user prompt estimate.
    return base + output + estimate;
}
// Keep a generous near-threshold window so large assistant outputs still trigger
// transcript reads in time to flip memory-flush gating when needed.
const TRANSCRIPT_OUTPUT_READ_BUFFER_TOKENS = 8192;
const TRANSCRIPT_TAIL_CHUNK_BYTES = 64 * 1024;
function parseUsageFromTranscriptLine(line) {
    const trimmed = line.trim();
    if (!trimmed) {
        return undefined;
    }
    try {
        const parsed = JSON.parse(trimmed);
        const usageRaw = parsed.message?.usage ?? parsed.usage;
        const usage = (0, usage_js_1.normalizeUsage)(usageRaw);
        if (usage && (0, usage_js_1.hasNonzeroUsage)(usage)) {
            return usage;
        }
    }
    catch {
        // ignore bad lines
    }
    return undefined;
}
function resolveSessionLogPath(sessionId, sessionEntry, sessionKey, opts) {
    if (!sessionId) {
        return undefined;
    }
    try {
        const transcriptPath = (0, string_coerce_js_1.normalizeOptionalString)(sessionEntry?.transcriptPath);
        const sessionFile = (0, string_coerce_js_1.normalizeOptionalString)(sessionEntry?.sessionFile) || transcriptPath;
        const agentId = (0, sessions_js_1.resolveAgentIdFromSessionKey)(sessionKey);
        const pathOpts = (0, sessions_js_1.resolveSessionFilePathOptions)({
            agentId,
            storePath: opts?.storePath,
        });
        // Normalize sessionFile through resolveSessionFilePath so relative entries
        // are resolved against the sessions dir/store layout, not process.cwd().
        return (0, sessions_js_1.resolveSessionFilePath)(sessionId, sessionFile ? { sessionFile } : sessionEntry, pathOpts);
    }
    catch {
        return undefined;
    }
}
function deriveTranscriptUsageSnapshot(usage) {
    if (!usage) {
        return undefined;
    }
    const promptTokens = (0, usage_js_1.derivePromptTokens)(usage);
    const outputRaw = usage.output;
    const outputTokens = typeof outputRaw === "number" && Number.isFinite(outputRaw) && outputRaw > 0
        ? outputRaw
        : undefined;
    if (!(typeof promptTokens === "number") && !(typeof outputTokens === "number")) {
        return undefined;
    }
    return {
        promptTokens,
        outputTokens,
    };
}
async function appendPostCompactionRefreshPrompt(params) {
    const refreshPrompt = await (0, post_compaction_context_js_1.readPostCompactionContext)(params.followupRun.run.workspaceDir, {
        cfg: params.cfg,
        agentId: params.followupRun.run.agentId,
    });
    if (!refreshPrompt) {
        return;
    }
    const existingPrompt = (0, string_coerce_js_1.normalizeOptionalString)(params.followupRun.run.extraSystemPrompt);
    if (existingPrompt?.includes(refreshPrompt)) {
        return;
    }
    params.followupRun.run.extraSystemPrompt = [existingPrompt, refreshPrompt]
        .filter(Boolean)
        .join("\n\n");
}
async function readSessionLogSnapshot(params) {
    const logPath = resolveSessionLogPath(params.sessionId, params.sessionEntry, params.sessionKey, params.opts);
    if (!logPath) {
        return {};
    }
    const snapshot = {};
    if (params.includeByteSize) {
        try {
            const stat = await node_fs_1.default.promises.stat(logPath);
            const size = Math.floor(stat.size);
            snapshot.byteSize = Number.isFinite(size) && size >= 0 ? size : undefined;
        }
        catch {
            snapshot.byteSize = undefined;
        }
    }
    if (params.includeUsage) {
        try {
            const lastUsage = await readLastNonzeroUsageFromSessionLog(logPath);
            snapshot.usage = deriveTranscriptUsageSnapshot(lastUsage);
        }
        catch {
            snapshot.usage = undefined;
        }
    }
    return snapshot;
}
async function readLastNonzeroUsageFromSessionLog(logPath) {
    const handle = await node_fs_1.default.promises.open(logPath, "r");
    try {
        const stat = await handle.stat();
        let position = stat.size;
        let leadingPartial = "";
        while (position > 0) {
            const chunkSize = Math.min(TRANSCRIPT_TAIL_CHUNK_BYTES, position);
            const start = position - chunkSize;
            const buffer = Buffer.allocUnsafe(chunkSize);
            const { bytesRead } = await handle.read(buffer, 0, chunkSize, start);
            if (bytesRead <= 0) {
                break;
            }
            const chunk = buffer.toString("utf-8", 0, bytesRead);
            const combined = `${chunk}${leadingPartial}`;
            const lines = combined.split(/\n+/);
            leadingPartial = lines.shift() ?? "";
            for (let i = lines.length - 1; i >= 0; i -= 1) {
                const usage = parseUsageFromTranscriptLine(lines[i] ?? "");
                if (usage) {
                    return usage;
                }
            }
            position = start;
        }
        return parseUsageFromTranscriptLine(leadingPartial);
    }
    finally {
        await handle.close();
    }
}
function estimatePromptTokensFromSessionTranscript(params) {
    const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionId);
    if (!sessionId) {
        return undefined;
    }
    try {
        const messages = (0, session_utils_fs_js_1.readSessionMessages)(sessionId, params.storePath, params.sessionFile);
        if (messages.length === 0) {
            return undefined;
        }
        const estimatedTokens = (0, compaction_js_1.estimateMessagesTokens)(messages);
        if (!Number.isFinite(estimatedTokens) || estimatedTokens <= 0) {
            return undefined;
        }
        return Math.ceil(estimatedTokens);
    }
    catch {
        return undefined;
    }
}
async function readPromptTokensFromSessionLog(sessionId, sessionEntry, sessionKey, opts) {
    const snapshot = await readSessionLogSnapshot({
        sessionId,
        sessionEntry,
        sessionKey,
        opts,
        includeByteSize: false,
        includeUsage: true,
    });
    return snapshot.usage;
}
async function runPreflightCompactionIfNeeded(params) {
    if (!params.sessionKey) {
        return params.sessionEntry;
    }
    let entry = params.sessionEntry ??
        (params.sessionKey ? params.sessionStore?.[params.sessionKey] : undefined);
    if (!entry?.sessionId) {
        return entry ?? params.sessionEntry;
    }
    const isCli = (0, model_selection_js_1.isCliProvider)(params.followupRun.run.provider, params.cfg);
    if (params.isHeartbeat || isCli) {
        return entry ?? params.sessionEntry;
    }
    const contextWindowTokens = (0, memory_flush_js_1.resolveMemoryFlushContextWindowTokens)({
        cfg: params.cfg,
        provider: params.followupRun.run.provider,
        modelId: params.followupRun.run.model ?? params.defaultModel,
        agentCfgContextTokens: params.agentCfgContextTokens,
    });
    const memoryFlushPlan = (0, memory_state_js_1.resolveMemoryFlushPlan)({ cfg: params.cfg });
    const reserveTokensFloor = memoryFlushPlan?.reserveTokensFloor ??
        params.cfg.agents?.defaults?.compaction?.reserveTokensFloor ??
        20000;
    const softThresholdTokens = memoryFlushPlan?.softThresholdTokens ?? 4000;
    const freshPersistedTokens = (0, sessions_js_1.resolveFreshSessionTotalTokens)(entry);
    const persistedTotalTokens = entry.totalTokens;
    const hasPersistedTotalTokens = typeof persistedTotalTokens === "number" &&
        Number.isFinite(persistedTotalTokens) &&
        persistedTotalTokens > 0;
    const shouldUseTranscriptFallback = entry.totalTokensFresh === false || !hasPersistedTotalTokens;
    if (!shouldUseTranscriptFallback) {
        return entry ?? params.sessionEntry;
    }
    const promptTokenEstimate = estimatePromptTokensForMemoryFlush(params.promptForEstimate ?? params.followupRun.prompt);
    const transcriptPromptTokens = typeof freshPersistedTokens === "number"
        ? undefined
        : estimatePromptTokensFromSessionTranscript({
            sessionId: entry.sessionId,
            storePath: params.storePath,
            sessionFile: entry.sessionFile ?? params.followupRun.run.sessionFile,
        });
    const projectedTokenCount = typeof transcriptPromptTokens === "number"
        ? resolveEffectivePromptTokens(transcriptPromptTokens, undefined, promptTokenEstimate)
        : undefined;
    const tokenCountForCompaction = typeof projectedTokenCount === "number" &&
        Number.isFinite(projectedTokenCount) &&
        projectedTokenCount > 0
        ? projectedTokenCount
        : undefined;
    const threshold = contextWindowTokens - reserveTokensFloor - softThresholdTokens;
    (0, globals_js_1.logVerbose)(`preflightCompaction check: sessionKey=${params.sessionKey} ` +
        `tokenCount=${tokenCountForCompaction ?? freshPersistedTokens ?? "undefined"} ` +
        `contextWindow=${contextWindowTokens} threshold=${threshold} ` +
        `isHeartbeat=${params.isHeartbeat} isCli=${isCli} ` +
        `persistedFresh=${entry?.totalTokensFresh === true} ` +
        `transcriptPromptTokens=${transcriptPromptTokens ?? "undefined"} ` +
        `promptTokensEst=${promptTokenEstimate ?? "undefined"}`);
    const shouldCompact = (0, memory_flush_js_1.shouldRunPreflightCompaction)({
        entry,
        tokenCount: tokenCountForCompaction,
        contextWindowTokens,
        reserveTokensFloor,
        softThresholdTokens,
    });
    if (!shouldCompact) {
        return entry ?? params.sessionEntry;
    }
    (0, globals_js_1.logVerbose)(`preflightCompaction triggered: sessionKey=${params.sessionKey} ` +
        `tokenCount=${tokenCountForCompaction ?? freshPersistedTokens ?? "undefined"} ` +
        `threshold=${threshold}`);
    params.replyOperation.setPhase("preflight_compacting");
    const sessionFile = resolveSessionLogPath(entry.sessionId, entry.sessionFile ? entry : { ...entry, sessionFile: params.followupRun.run.sessionFile }, params.sessionKey ?? params.followupRun.run.sessionKey, { storePath: params.storePath });
    const result = await memoryDeps.compactEmbeddedPiSession({
        sessionId: entry.sessionId,
        sessionKey: params.sessionKey,
        allowGatewaySubagentBinding: true,
        messageChannel: params.followupRun.run.messageProvider,
        groupId: entry.groupId ?? params.followupRun.run.groupId,
        groupChannel: entry.groupChannel ?? params.followupRun.run.groupChannel,
        groupSpace: entry.space ?? params.followupRun.run.groupSpace,
        senderId: params.followupRun.run.senderId,
        senderName: params.followupRun.run.senderName,
        senderUsername: params.followupRun.run.senderUsername,
        senderE164: params.followupRun.run.senderE164,
        sessionFile: sessionFile ?? params.followupRun.run.sessionFile,
        workspaceDir: params.followupRun.run.workspaceDir,
        agentDir: params.followupRun.run.agentDir,
        config: params.cfg,
        skillsSnapshot: entry.skillsSnapshot ?? params.followupRun.run.skillsSnapshot,
        provider: params.followupRun.run.provider,
        model: params.followupRun.run.model,
        thinkLevel: params.followupRun.run.thinkLevel,
        bashElevated: params.followupRun.run.bashElevated,
        trigger: "budget",
        currentTokenCount: tokenCountForCompaction,
        senderIsOwner: params.followupRun.run.senderIsOwner,
        ownerNumbers: params.followupRun.run.ownerNumbers,
        abortSignal: params.replyOperation.abortSignal,
    });
    if (!result?.ok || !result.compacted) {
        (0, globals_js_1.logVerbose)(`preflightCompaction skipped: sessionKey=${params.sessionKey} reason=${result?.reason ?? "not_compacted"}`);
        return entry ?? params.sessionEntry;
    }
    await (0, session_updates_js_1.incrementCompactionCount)({
        cfg: params.cfg,
        sessionEntry: entry,
        sessionStore: params.sessionStore,
        sessionKey: params.sessionKey,
        storePath: params.storePath,
        tokensAfter: result.result?.tokensAfter,
    });
    await appendPostCompactionRefreshPrompt({
        cfg: params.cfg,
        followupRun: params.followupRun,
    });
    entry = params.sessionStore?.[params.sessionKey] ?? entry;
    return entry ?? params.sessionEntry;
}
async function runMemoryFlushIfNeeded(params) {
    const memoryFlushPlan = (0, memory_state_js_1.resolveMemoryFlushPlan)({ cfg: params.cfg });
    if (!memoryFlushPlan) {
        return params.sessionEntry;
    }
    const memoryFlushWritable = (() => {
        if (!params.sessionKey) {
            return true;
        }
        const runtime = (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
            cfg: params.cfg,
            sessionKey: params.sessionKey,
        });
        if (!runtime.sandboxed) {
            return true;
        }
        const sandboxCfg = (0, sandbox_js_1.resolveSandboxConfigForAgent)(params.cfg, runtime.agentId);
        return sandboxCfg.workspaceAccess === "rw";
    })();
    const isCli = (0, model_selection_js_1.isCliProvider)(params.followupRun.run.provider, params.cfg);
    const canAttemptFlush = memoryFlushWritable && !params.isHeartbeat && !isCli;
    let entry = params.sessionEntry ??
        (params.sessionKey ? params.sessionStore?.[params.sessionKey] : undefined);
    const contextWindowTokens = (0, memory_flush_js_1.resolveMemoryFlushContextWindowTokens)({
        cfg: params.cfg,
        provider: params.followupRun.run.provider,
        modelId: params.followupRun.run.model ?? params.defaultModel,
        agentCfgContextTokens: params.agentCfgContextTokens,
    });
    const promptTokenEstimate = estimatePromptTokensForMemoryFlush(params.promptForEstimate ?? params.followupRun.prompt);
    const persistedPromptTokensRaw = entry?.totalTokens;
    const persistedPromptTokens = typeof persistedPromptTokensRaw === "number" &&
        Number.isFinite(persistedPromptTokensRaw) &&
        persistedPromptTokensRaw > 0
        ? persistedPromptTokensRaw
        : undefined;
    const hasFreshPersistedPromptTokens = typeof persistedPromptTokens === "number" && entry?.totalTokensFresh === true;
    const flushThreshold = contextWindowTokens - memoryFlushPlan.reserveTokensFloor - memoryFlushPlan.softThresholdTokens;
    // When totals are stale/unknown, derive prompt + last output from transcript so memory
    // flush can still be evaluated against projected next-input size.
    //
    // When totals are fresh, only read the transcript when we're close enough to the
    // threshold that missing the last output tokens could flip the decision.
    const shouldReadTranscriptForOutput = canAttemptFlush &&
        entry &&
        hasFreshPersistedPromptTokens &&
        typeof promptTokenEstimate === "number" &&
        Number.isFinite(promptTokenEstimate) &&
        flushThreshold > 0 &&
        (persistedPromptTokens ?? 0) + promptTokenEstimate >=
            flushThreshold - TRANSCRIPT_OUTPUT_READ_BUFFER_TOKENS;
    const shouldReadTranscript = Boolean(canAttemptFlush && entry && (!hasFreshPersistedPromptTokens || shouldReadTranscriptForOutput));
    const forceFlushTranscriptBytes = memoryFlushPlan.forceFlushTranscriptBytes;
    const shouldCheckTranscriptSizeForForcedFlush = Boolean(canAttemptFlush &&
        entry &&
        Number.isFinite(forceFlushTranscriptBytes) &&
        forceFlushTranscriptBytes > 0);
    const shouldReadSessionLog = shouldReadTranscript || shouldCheckTranscriptSizeForForcedFlush;
    const sessionLogSnapshot = shouldReadSessionLog
        ? await readSessionLogSnapshot({
            sessionId: params.followupRun.run.sessionId,
            sessionEntry: entry,
            sessionKey: params.sessionKey ?? params.followupRun.run.sessionKey,
            opts: { storePath: params.storePath },
            includeByteSize: shouldCheckTranscriptSizeForForcedFlush,
            includeUsage: shouldReadTranscript,
        })
        : undefined;
    const transcriptByteSize = sessionLogSnapshot?.byteSize;
    const shouldForceFlushByTranscriptSize = typeof transcriptByteSize === "number" && transcriptByteSize >= forceFlushTranscriptBytes;
    const transcriptUsageSnapshot = sessionLogSnapshot?.usage;
    const transcriptPromptTokens = transcriptUsageSnapshot?.promptTokens;
    const transcriptOutputTokens = transcriptUsageSnapshot?.outputTokens;
    const hasReliableTranscriptPromptTokens = typeof transcriptPromptTokens === "number" &&
        Number.isFinite(transcriptPromptTokens) &&
        transcriptPromptTokens > 0;
    const shouldPersistTranscriptPromptTokens = hasReliableTranscriptPromptTokens &&
        (!hasFreshPersistedPromptTokens ||
            (transcriptPromptTokens ?? 0) > (persistedPromptTokens ?? 0));
    if (entry && shouldPersistTranscriptPromptTokens) {
        const nextEntry = {
            ...entry,
            totalTokens: transcriptPromptTokens,
            totalTokensFresh: true,
        };
        entry = nextEntry;
        if (params.sessionKey && params.sessionStore) {
            params.sessionStore[params.sessionKey] = nextEntry;
        }
        if (params.storePath && params.sessionKey) {
            try {
                const updatedEntry = await (0, sessions_js_1.updateSessionStoreEntry)({
                    storePath: params.storePath,
                    sessionKey: params.sessionKey,
                    update: async () => ({ totalTokens: transcriptPromptTokens, totalTokensFresh: true }),
                });
                if (updatedEntry) {
                    entry = updatedEntry;
                    if (params.sessionStore) {
                        params.sessionStore[params.sessionKey] = updatedEntry;
                    }
                }
            }
            catch (err) {
                (0, globals_js_1.logVerbose)(`failed to persist derived prompt totalTokens: ${String(err)}`);
            }
        }
    }
    const promptTokensSnapshot = Math.max(hasFreshPersistedPromptTokens ? (persistedPromptTokens ?? 0) : 0, hasReliableTranscriptPromptTokens ? (transcriptPromptTokens ?? 0) : 0);
    const hasFreshPromptTokensSnapshot = promptTokensSnapshot > 0 &&
        (hasFreshPersistedPromptTokens || hasReliableTranscriptPromptTokens);
    const projectedTokenCount = hasFreshPromptTokensSnapshot
        ? resolveEffectivePromptTokens(promptTokensSnapshot, transcriptOutputTokens, promptTokenEstimate)
        : undefined;
    const tokenCountForFlush = typeof projectedTokenCount === "number" &&
        Number.isFinite(projectedTokenCount) &&
        projectedTokenCount > 0
        ? projectedTokenCount
        : undefined;
    // Diagnostic logging to understand why memory flush may not trigger.
    (0, globals_js_1.logVerbose)(`memoryFlush check: sessionKey=${params.sessionKey} ` +
        `tokenCount=${tokenCountForFlush ?? "undefined"} ` +
        `contextWindow=${contextWindowTokens} threshold=${flushThreshold} ` +
        `isHeartbeat=${params.isHeartbeat} isCli=${isCli} memoryFlushWritable=${memoryFlushWritable} ` +
        `compactionCount=${entry?.compactionCount ?? 0} memoryFlushCompactionCount=${entry?.memoryFlushCompactionCount ?? "undefined"} ` +
        `persistedPromptTokens=${persistedPromptTokens ?? "undefined"} persistedFresh=${entry?.totalTokensFresh === true} ` +
        `promptTokensEst=${promptTokenEstimate ?? "undefined"} transcriptPromptTokens=${transcriptPromptTokens ?? "undefined"} transcriptOutputTokens=${transcriptOutputTokens ?? "undefined"} ` +
        `projectedTokenCount=${projectedTokenCount ?? "undefined"} transcriptBytes=${transcriptByteSize ?? "undefined"} ` +
        `forceFlushTranscriptBytes=${forceFlushTranscriptBytes} forceFlushByTranscriptSize=${shouldForceFlushByTranscriptSize}`);
    const shouldFlushMemory = (memoryFlushWritable &&
        !params.isHeartbeat &&
        !isCli &&
        (0, memory_flush_js_1.shouldRunMemoryFlush)({
            entry,
            tokenCount: tokenCountForFlush,
            contextWindowTokens,
            reserveTokensFloor: memoryFlushPlan.reserveTokensFloor,
            softThresholdTokens: memoryFlushPlan.softThresholdTokens,
        })) ||
        (shouldForceFlushByTranscriptSize &&
            entry != null &&
            !(0, memory_flush_js_1.hasAlreadyFlushedForCurrentCompaction)(entry));
    if (!shouldFlushMemory) {
        return entry ?? params.sessionEntry;
    }
    (0, globals_js_1.logVerbose)(`memoryFlush triggered: sessionKey=${params.sessionKey} tokenCount=${tokenCountForFlush ?? "undefined"} threshold=${flushThreshold}`);
    params.replyOperation.setPhase("memory_flushing");
    let activeSessionEntry = entry ?? params.sessionEntry;
    const activeSessionStore = params.sessionStore;
    let bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(activeSessionEntry?.systemPromptReport ??
        (params.sessionKey ? activeSessionStore?.[params.sessionKey]?.systemPromptReport : undefined));
    const flushRunId = memoryDeps.randomUUID();
    if (params.sessionKey) {
        memoryDeps.registerAgentRunContext(flushRunId, {
            sessionKey: params.sessionKey,
            verboseLevel: params.resolvedVerboseLevel,
        });
    }
    let memoryCompactionCompleted = false;
    const memoryFlushNowMs = memoryDeps.now();
    const activeMemoryFlushPlan = (0, memory_state_js_1.resolveMemoryFlushPlan)({
        cfg: params.cfg,
        nowMs: memoryFlushNowMs,
    }) ?? memoryFlushPlan;
    const memoryFlushWritePath = activeMemoryFlushPlan.relativePath;
    const flushSystemPrompt = [
        params.followupRun.run.extraSystemPrompt,
        activeMemoryFlushPlan.systemPrompt,
    ]
        .filter(Boolean)
        .join("\n\n");
    let postCompactionSessionId;
    try {
        await memoryDeps.runWithModelFallback({
            ...(0, agent_runner_utils_js_1.resolveModelFallbackOptions)(params.followupRun.run),
            runId: flushRunId,
            run: async (provider, model, runOptions) => {
                const { embeddedContext, senderContext, runBaseParams } = (0, agent_runner_utils_js_1.buildEmbeddedRunExecutionParams)({
                    run: params.followupRun.run,
                    sessionCtx: params.sessionCtx,
                    hasRepliedRef: params.opts?.hasRepliedRef,
                    provider,
                    model,
                    runId: flushRunId,
                    allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                });
                const result = await memoryDeps.runEmbeddedPiAgent({
                    ...embeddedContext,
                    ...senderContext,
                    ...runBaseParams,
                    allowGatewaySubagentBinding: true,
                    silentExpected: true,
                    trigger: "memory",
                    memoryFlushWritePath,
                    prompt: activeMemoryFlushPlan.prompt,
                    extraSystemPrompt: flushSystemPrompt,
                    bootstrapPromptWarningSignaturesSeen,
                    bootstrapPromptWarningSignature: bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1],
                    abortSignal: params.replyOperation.abortSignal,
                    replyOperation: params.replyOperation,
                    onAgentEvent: (evt) => {
                        if (evt.stream === "compaction") {
                            const phase = typeof evt.data.phase === "string" ? evt.data.phase : "";
                            if (phase === "end") {
                                memoryCompactionCompleted = true;
                            }
                        }
                    },
                });
                if (result.meta?.agentMeta?.sessionId) {
                    postCompactionSessionId = result.meta.agentMeta.sessionId;
                }
                bootstrapPromptWarningSignaturesSeen = (0, bootstrap_budget_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                return result;
            },
        });
        let memoryFlushCompactionCount = activeSessionEntry?.compactionCount ??
            (params.sessionKey ? activeSessionStore?.[params.sessionKey]?.compactionCount : 0) ??
            0;
        if (memoryCompactionCompleted) {
            const previousSessionId = activeSessionEntry?.sessionId ?? params.followupRun.run.sessionId;
            const nextCount = await memoryDeps.incrementCompactionCount({
                cfg: params.cfg,
                sessionEntry: activeSessionEntry,
                sessionStore: activeSessionStore,
                sessionKey: params.sessionKey,
                storePath: params.storePath,
                newSessionId: postCompactionSessionId,
            });
            const updatedEntry = params.sessionKey ? activeSessionStore?.[params.sessionKey] : undefined;
            if (updatedEntry) {
                activeSessionEntry = updatedEntry;
                params.followupRun.run.sessionId = updatedEntry.sessionId;
                params.replyOperation.updateSessionId(updatedEntry.sessionId);
                if (updatedEntry.sessionFile) {
                    params.followupRun.run.sessionFile = updatedEntry.sessionFile;
                }
                const queueKey = params.followupRun.run.sessionKey ?? params.sessionKey;
                if (queueKey) {
                    memoryDeps.refreshQueuedFollowupSession({
                        key: queueKey,
                        previousSessionId,
                        nextSessionId: updatedEntry.sessionId,
                        nextSessionFile: updatedEntry.sessionFile,
                    });
                }
            }
            if (typeof nextCount === "number") {
                memoryFlushCompactionCount = nextCount;
            }
        }
        if (params.storePath && params.sessionKey) {
            try {
                const updatedEntry = await memoryDeps.updateSessionStoreEntry({
                    storePath: params.storePath,
                    sessionKey: params.sessionKey,
                    update: async () => ({
                        memoryFlushAt: memoryDeps.now(),
                        memoryFlushCompactionCount,
                    }),
                });
                if (updatedEntry) {
                    activeSessionEntry = updatedEntry;
                    params.followupRun.run.sessionId = updatedEntry.sessionId;
                    params.replyOperation.updateSessionId(updatedEntry.sessionId);
                    if (updatedEntry.sessionFile) {
                        params.followupRun.run.sessionFile = updatedEntry.sessionFile;
                    }
                }
            }
            catch (err) {
                (0, globals_js_1.logVerbose)(`failed to persist memory flush metadata: ${String(err)}`);
            }
        }
    }
    catch (err) {
        (0, globals_js_1.logVerbose)(`memory flush run failed: ${String(err)}`);
    }
    return activeSessionEntry;
}
