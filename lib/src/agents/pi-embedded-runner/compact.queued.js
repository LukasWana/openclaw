"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.compactEmbeddedPiSession = compactEmbeddedPiSession;
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const init_js_1 = require("../../context-engine/init.js");
const registry_js_1 = require("../../context-engine/registry.js");
const session_compaction_checkpoints_js_1 = require("../../gateway/session-compaction-checkpoints.js");
const errors_js_1 = require("../../infra/errors.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const command_queue_js_1 = require("../../process/command-queue.js");
const utils_js_1 = require("../../utils.js");
const agent_paths_js_1 = require("../agent-paths.js");
const agent_scope_js_1 = require("../agent-scope.js");
const context_window_guard_js_1 = require("../context-window-guard.js");
const defaults_js_1 = require("../defaults.js");
const selection_js_1 = require("../harness/selection.js");
const runtime_plugins_js_1 = require("../runtime-plugins.js");
const compaction_hooks_js_1 = require("./compaction-hooks.js");
const compaction_runtime_context_js_1 = require("./compaction-runtime-context.js");
const context_engine_maintenance_js_1 = require("./context-engine-maintenance.js");
const lanes_js_1 = require("./lanes.js");
const logger_js_1 = require("./logger.js");
const model_context_tokens_js_1 = require("./model-context-tokens.js");
const model_js_1 = require("./model.js");
/**
 * Compacts a session with lane queueing (session lane + global lane).
 * Use this from outside a lane context. If already inside a lane, use
 * `compactEmbeddedPiSessionDirect` to avoid deadlocks.
 */
async function compactEmbeddedPiSession(params) {
    const harnessResult = await (0, selection_js_1.maybeCompactAgentHarnessSession)(params);
    if (harnessResult) {
        return harnessResult;
    }
    const sessionLane = (0, lanes_js_1.resolveSessionLane)(params.sessionKey?.trim() || params.sessionId);
    const globalLane = (0, lanes_js_1.resolveGlobalLane)(params.lane);
    const enqueueGlobal = params.enqueue ?? ((task, opts) => (0, command_queue_js_1.enqueueCommandInLane)(globalLane, task, opts));
    return (0, command_queue_js_1.enqueueCommandInLane)(sessionLane, () => enqueueGlobal(async () => {
        (0, runtime_plugins_js_1.ensureRuntimePluginsLoaded)({
            config: params.config,
            workspaceDir: params.workspaceDir,
            allowGatewaySubagentBinding: params.allowGatewaySubagentBinding,
        });
        (0, init_js_1.ensureContextEnginesInitialized)();
        const contextEngine = await (0, registry_js_1.resolveContextEngine)(params.config);
        let checkpointSnapshot = null;
        let checkpointSnapshotRetained = false;
        try {
            const agentDir = params.agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)();
            const resolvedCompactionTarget = (0, compaction_runtime_context_js_1.resolveEmbeddedCompactionTarget)({
                config: params.config,
                provider: params.provider,
                modelId: params.model,
                authProfileId: params.authProfileId,
                defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
                defaultModel: defaults_js_1.DEFAULT_MODEL,
            });
            // Resolve token budget from the effective compaction model so engine-
            // owned /compact implementations see the same target as the runtime.
            const ceProvider = resolvedCompactionTarget.provider ?? defaults_js_1.DEFAULT_PROVIDER;
            const ceModelId = resolvedCompactionTarget.model ?? defaults_js_1.DEFAULT_MODEL;
            const { model: ceModel } = await (0, model_js_1.resolveModelAsync)(ceProvider, ceModelId, agentDir, params.config);
            const ceRuntimeModel = ceModel;
            const ceCtxInfo = (0, context_window_guard_js_1.resolveContextWindowInfo)({
                cfg: params.config,
                provider: ceProvider,
                modelId: ceModelId,
                modelContextTokens: (0, model_context_tokens_js_1.readPiModelContextTokens)(ceModel),
                modelContextWindow: ceRuntimeModel?.contextWindow,
                defaultTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
            });
            // When the context engine owns compaction, its compact() implementation
            // bypasses compactEmbeddedPiSessionDirect (which fires the hooks internally).
            // Fire before_compaction / after_compaction hooks here so plugin subscribers
            // are notified regardless of which engine is active.
            const engineOwnsCompaction = contextEngine.info.ownsCompaction === true;
            checkpointSnapshot = engineOwnsCompaction
                ? (0, session_compaction_checkpoints_js_1.captureCompactionCheckpointSnapshot)({
                    sessionManager: pi_coding_agent_1.SessionManager.open(params.sessionFile),
                    sessionFile: params.sessionFile,
                })
                : null;
            const hookRunner = engineOwnsCompaction
                ? (0, compaction_hooks_js_1.asCompactionHookRunner)((0, hook_runner_global_js_1.getGlobalHookRunner)())
                : null;
            const hookSessionKey = params.sessionKey?.trim() || params.sessionId;
            const { sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
                sessionKey: params.sessionKey,
                config: params.config,
            });
            const resolvedMessageProvider = params.messageChannel ?? params.messageProvider;
            const hookCtx = {
                sessionId: params.sessionId,
                agentId: sessionAgentId,
                sessionKey: hookSessionKey,
                workspaceDir: (0, utils_js_1.resolveUserPath)(params.workspaceDir),
                messageProvider: resolvedMessageProvider,
            };
            const runtimeContext = {
                ...params,
                ...(0, compaction_runtime_context_js_1.buildEmbeddedCompactionRuntimeContext)({
                    sessionKey: params.sessionKey,
                    messageChannel: params.messageChannel,
                    messageProvider: params.messageProvider,
                    agentAccountId: params.agentAccountId,
                    currentChannelId: params.currentChannelId,
                    currentThreadTs: params.currentThreadTs,
                    currentMessageId: params.currentMessageId,
                    authProfileId: params.authProfileId,
                    workspaceDir: params.workspaceDir,
                    agentDir,
                    config: params.config,
                    skillsSnapshot: params.skillsSnapshot,
                    senderIsOwner: params.senderIsOwner,
                    senderId: params.senderId,
                    provider: params.provider,
                    modelId: params.model,
                    thinkLevel: params.thinkLevel,
                    reasoningLevel: params.reasoningLevel,
                    bashElevated: params.bashElevated,
                    extraSystemPrompt: params.extraSystemPrompt,
                    ownerNumbers: params.ownerNumbers,
                }),
            };
            // Engine-owned compaction doesn't load the transcript at this level, so
            // message counts are unavailable. We pass sessionFile so hook subscribers
            // can read the transcript themselves if they need exact counts.
            if (hookRunner?.hasHooks?.("before_compaction") && hookRunner.runBeforeCompaction) {
                try {
                    await hookRunner.runBeforeCompaction({
                        messageCount: -1,
                        sessionFile: params.sessionFile,
                    }, hookCtx);
                }
                catch (err) {
                    logger_js_1.log.warn("before_compaction hook failed", {
                        errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                    });
                }
            }
            const result = await contextEngine.compact({
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                sessionFile: params.sessionFile,
                tokenBudget: ceCtxInfo.tokens,
                currentTokenCount: params.currentTokenCount,
                compactionTarget: params.trigger === "manual" ? "threshold" : "budget",
                customInstructions: params.customInstructions,
                force: params.trigger === "manual",
                runtimeContext,
            });
            if (result.ok && result.compacted) {
                if (params.config && params.sessionKey && checkpointSnapshot) {
                    try {
                        const postCompactionSession = pi_coding_agent_1.SessionManager.open(params.sessionFile);
                        const postLeafId = postCompactionSession.getLeafId() ?? undefined;
                        const storedCheckpoint = await (0, session_compaction_checkpoints_js_1.persistSessionCompactionCheckpoint)({
                            cfg: params.config,
                            sessionKey: params.sessionKey,
                            sessionId: params.sessionId,
                            reason: (0, session_compaction_checkpoints_js_1.resolveSessionCompactionCheckpointReason)({
                                trigger: params.trigger,
                            }),
                            snapshot: checkpointSnapshot,
                            summary: result.result?.summary,
                            firstKeptEntryId: result.result?.firstKeptEntryId,
                            tokensBefore: result.result?.tokensBefore,
                            tokensAfter: result.result?.tokensAfter,
                            postSessionFile: params.sessionFile,
                            postLeafId,
                            postEntryId: postLeafId,
                        });
                        checkpointSnapshotRetained = storedCheckpoint !== null;
                    }
                    catch (err) {
                        logger_js_1.log.warn("failed to persist compaction checkpoint", {
                            errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                        });
                    }
                }
                await (0, context_engine_maintenance_js_1.runContextEngineMaintenance)({
                    contextEngine,
                    sessionId: params.sessionId,
                    sessionKey: params.sessionKey,
                    sessionFile: params.sessionFile,
                    reason: "compaction",
                    runtimeContext,
                });
            }
            if (engineOwnsCompaction && result.ok && result.compacted) {
                await (0, compaction_hooks_js_1.runPostCompactionSideEffects)({
                    config: params.config,
                    sessionKey: params.sessionKey,
                    sessionFile: params.sessionFile,
                });
            }
            if (result.ok &&
                result.compacted &&
                hookRunner?.hasHooks?.("after_compaction") &&
                hookRunner.runAfterCompaction) {
                try {
                    await hookRunner.runAfterCompaction({
                        messageCount: -1,
                        compactedCount: -1,
                        tokenCount: result.result?.tokensAfter,
                        sessionFile: params.sessionFile,
                    }, hookCtx);
                }
                catch (err) {
                    logger_js_1.log.warn("after_compaction hook failed", {
                        errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                    });
                }
            }
            return {
                ok: result.ok,
                compacted: result.compacted,
                reason: result.reason,
                result: result.result
                    ? {
                        summary: result.result.summary ?? "",
                        firstKeptEntryId: result.result.firstKeptEntryId ?? "",
                        tokensBefore: result.result.tokensBefore,
                        tokensAfter: result.result.tokensAfter,
                        details: result.result.details,
                    }
                    : undefined,
            };
        }
        finally {
            if (!checkpointSnapshotRetained) {
                await (0, session_compaction_checkpoints_js_1.cleanupCompactionCheckpointSnapshot)(checkpointSnapshot);
            }
            await contextEngine.dispose?.();
        }
    }));
}
