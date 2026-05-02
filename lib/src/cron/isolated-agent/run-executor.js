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
exports.createCronPromptExecutor = createCronPromptExecutor;
exports.executeCronRun = executeCronRun;
const helpers_js_1 = require("./helpers.js");
const run_execution_runtime_js_1 = require("./run-execution.runtime.js");
const run_fallback_policy_js_1 = require("./run-fallback-policy.js");
const run_session_state_js_1 = require("./run-session-state.js");
const subagent_followup_hints_js_1 = require("./subagent-followup-hints.js");
let cronEmbeddedRuntimePromise;
let cronSubagentRegistryRuntimePromise;
async function loadCronEmbeddedRuntime() {
    cronEmbeddedRuntimePromise ?? (cronEmbeddedRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-embedded.runtime.js"))));
    return await cronEmbeddedRuntimePromise;
}
async function loadCronSubagentRegistryRuntime() {
    cronSubagentRegistryRuntimePromise ?? (cronSubagentRegistryRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-subagent-registry.runtime.js"))));
    return await cronSubagentRegistryRuntimePromise;
}
function createCronPromptExecutor(params) {
    const sessionFile = params.cronSession.sessionEntry.sessionFile?.trim() ||
        (0, run_execution_runtime_js_1.resolveSessionTranscriptPath)(params.cronSession.sessionEntry.sessionId, params.agentId);
    // Fallback for callers that bypass prepareCronRunContext before persisting retries.
    if (!params.cronSession.sessionEntry.sessionFile?.trim()) {
        params.cronSession.sessionEntry.sessionFile = sessionFile;
    }
    const cronFallbacksOverride = (0, run_fallback_policy_js_1.resolveCronFallbacksOverride)({
        cfg: params.cfg,
        job: params.job,
        agentId: params.agentId,
    });
    let runResult;
    let fallbackProvider = params.liveSelection.provider;
    let fallbackModel = params.liveSelection.model;
    let runEndedAt = Date.now();
    let bootstrapPromptWarningSignaturesSeen = (0, run_execution_runtime_js_1.resolveBootstrapWarningSignaturesSeen)(params.cronSession.sessionEntry.systemPromptReport);
    const runPrompt = async (promptText) => {
        const fallbackResult = await (0, run_execution_runtime_js_1.runWithModelFallback)({
            cfg: params.cfgWithAgentDefaults,
            provider: params.liveSelection.provider,
            model: params.liveSelection.model,
            runId: params.cronSession.sessionEntry.sessionId,
            agentDir: params.agentDir,
            fallbacksOverride: cronFallbacksOverride,
            run: async (providerOverride, modelOverride, runOptions) => {
                if (params.abortSignal?.aborted) {
                    throw new Error(params.abortReason());
                }
                const bootstrapPromptWarningSignature = bootstrapPromptWarningSignaturesSeen[bootstrapPromptWarningSignaturesSeen.length - 1];
                if ((0, run_execution_runtime_js_1.isCliProvider)(providerOverride, params.cfgWithAgentDefaults)) {
                    const cliSessionId = params.cronSession.isNewSession
                        ? undefined
                        : await (0, run_execution_runtime_js_1.getCliSessionId)(params.cronSession.sessionEntry, providerOverride);
                    const result = await (0, run_execution_runtime_js_1.runCliAgent)({
                        sessionId: params.cronSession.sessionEntry.sessionId,
                        sessionKey: params.agentSessionKey,
                        agentId: params.agentId,
                        sessionFile,
                        workspaceDir: params.workspaceDir,
                        config: params.cfgWithAgentDefaults,
                        prompt: promptText,
                        provider: providerOverride,
                        model: modelOverride,
                        thinkLevel: params.thinkLevel,
                        timeoutMs: params.timeoutMs,
                        runId: params.cronSession.sessionEntry.sessionId,
                        cliSessionId,
                        skillsSnapshot: params.skillsSnapshot,
                        bootstrapPromptWarningSignaturesSeen,
                        bootstrapPromptWarningSignature,
                        senderIsOwner: true,
                    });
                    bootstrapPromptWarningSignaturesSeen = (0, run_execution_runtime_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                    return result;
                }
                const { resolveFastModeState, resolveNestedAgentLane, runEmbeddedPiAgent } = await loadCronEmbeddedRuntime();
                const result = await runEmbeddedPiAgent({
                    sessionId: params.cronSession.sessionEntry.sessionId,
                    sessionKey: params.agentSessionKey,
                    agentId: params.agentId,
                    trigger: "cron",
                    allowGatewaySubagentBinding: true,
                    senderIsOwner: false,
                    messageChannel: params.messageChannel,
                    agentAccountId: params.resolvedDelivery.accountId,
                    sessionFile,
                    agentDir: params.agentDir,
                    workspaceDir: params.workspaceDir,
                    config: params.cfgWithAgentDefaults,
                    skillsSnapshot: params.skillsSnapshot,
                    prompt: promptText,
                    lane: resolveNestedAgentLane(params.lane),
                    provider: providerOverride,
                    model: modelOverride,
                    authProfileId: params.liveSelection.authProfileId,
                    authProfileIdSource: params.liveSelection.authProfileId
                        ? params.liveSelection.authProfileIdSource
                        : undefined,
                    thinkLevel: params.thinkLevel,
                    fastMode: resolveFastModeState({
                        cfg: params.cfgWithAgentDefaults,
                        provider: providerOverride,
                        model: modelOverride,
                        agentId: params.agentId,
                        sessionEntry: params.cronSession.sessionEntry,
                    }).enabled,
                    verboseLevel: params.resolvedVerboseLevel,
                    timeoutMs: params.timeoutMs,
                    bootstrapContextMode: params.agentPayload?.lightContext ? "lightweight" : undefined,
                    bootstrapContextRunKind: "cron",
                    toolsAllow: params.agentPayload?.toolsAllow,
                    runId: params.cronSession.sessionEntry.sessionId,
                    requireExplicitMessageTarget: params.toolPolicy.requireExplicitMessageTarget,
                    disableMessageTool: params.toolPolicy.disableMessageTool,
                    allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                    abortSignal: params.abortSignal,
                    bootstrapPromptWarningSignaturesSeen,
                    bootstrapPromptWarningSignature,
                });
                bootstrapPromptWarningSignaturesSeen = (0, run_execution_runtime_js_1.resolveBootstrapWarningSignaturesSeen)(result.meta?.systemPromptReport);
                return result;
            },
        });
        runResult = fallbackResult.result;
        fallbackProvider = fallbackResult.provider;
        fallbackModel = fallbackResult.model;
        params.liveSelection.provider = fallbackResult.provider;
        params.liveSelection.model = fallbackResult.model;
        runEndedAt = Date.now();
    };
    return {
        runPrompt,
        getState: () => ({
            runResult,
            fallbackProvider,
            fallbackModel,
            runEndedAt,
            liveSelection: params.liveSelection,
        }),
    };
}
async function executeCronRun(params) {
    const resolvedVerboseLevel = (0, run_execution_runtime_js_1.normalizeVerboseLevel)(params.cronSession.sessionEntry.verboseLevel) ??
        (0, run_execution_runtime_js_1.normalizeVerboseLevel)(params.agentVerboseDefault) ??
        "off";
    (0, run_execution_runtime_js_1.registerAgentRunContext)(params.cronSession.sessionEntry.sessionId, {
        sessionKey: params.agentSessionKey,
        verboseLevel: resolvedVerboseLevel,
    });
    const executor = createCronPromptExecutor({
        cfg: params.cfg,
        cfgWithAgentDefaults: params.cfgWithAgentDefaults,
        job: params.job,
        agentId: params.agentId,
        agentDir: params.agentDir,
        agentSessionKey: params.agentSessionKey,
        workspaceDir: params.workspaceDir,
        lane: params.lane,
        resolvedVerboseLevel,
        thinkLevel: params.thinkLevel,
        timeoutMs: params.timeoutMs,
        messageChannel: params.resolvedDelivery.channel,
        resolvedDelivery: params.resolvedDelivery,
        toolPolicy: params.toolPolicy,
        skillsSnapshot: params.skillsSnapshot,
        agentPayload: params.agentPayload,
        liveSelection: params.liveSelection,
        cronSession: params.cronSession,
        abortSignal: params.abortSignal,
        abortReason: params.abortReason,
    });
    const runStartedAt = params.runStartedAt ?? Date.now();
    const MAX_MODEL_SWITCH_RETRIES = 2;
    let modelSwitchRetries = 0;
    while (true) {
        try {
            await executor.runPrompt(params.commandBody);
            break;
        }
        catch (err) {
            if (!(err instanceof run_execution_runtime_js_1.LiveSessionModelSwitchError)) {
                throw err;
            }
            modelSwitchRetries += 1;
            if (modelSwitchRetries > MAX_MODEL_SWITCH_RETRIES) {
                (0, run_execution_runtime_js_1.logWarn)(`[cron:${params.job.id}] LiveSessionModelSwitchError retry limit reached (${MAX_MODEL_SWITCH_RETRIES}); aborting`);
                throw err;
            }
            params.liveSelection.provider = err.provider;
            params.liveSelection.model = err.model;
            params.liveSelection.authProfileId = err.authProfileId;
            params.liveSelection.authProfileIdSource = err.authProfileId
                ? err.authProfileIdSource
                : undefined;
            (0, run_session_state_js_1.syncCronSessionLiveSelection)({
                entry: params.cronSession.sessionEntry,
                liveSelection: params.liveSelection,
            });
            try {
                await params.persistSessionEntry();
            }
            catch (persistErr) {
                (0, run_execution_runtime_js_1.logWarn)(`[cron:${params.job.id}] Failed to persist model switch session entry: ${String(persistErr)}`);
            }
            continue;
        }
    }
    let { runResult, fallbackProvider, fallbackModel, runEndedAt } = executor.getState();
    if (!runResult) {
        throw new Error("cron isolated run returned no result");
    }
    if (!params.isAborted()) {
        const interimPayloads = runResult.payloads ?? [];
        const { deliveryPayloadHasStructuredContent: interimPayloadHasStructuredContent, outputText: interimOutputText, } = (0, helpers_js_1.resolveCronPayloadOutcome)({
            payloads: interimPayloads,
            runLevelError: runResult.meta?.error,
            finalAssistantVisibleText: runResult.meta?.finalAssistantVisibleText,
            preferFinalAssistantVisibleText: params.resolvedDelivery.channel === "telegram",
        });
        const interimText = interimOutputText?.trim() ?? "";
        const shouldRetryInterimAck = !runResult.meta?.error &&
            !runResult.didSendViaMessagingTool &&
            !interimPayloadHasStructuredContent &&
            !interimPayloads.some((payload) => payload?.isError === true) &&
            (0, subagent_followup_hints_js_1.isLikelyInterimCronMessage)(interimText);
        let hasFreshDescendants = false;
        let hasActiveDescendants = false;
        if (shouldRetryInterimAck) {
            const { countActiveDescendantRuns, listDescendantRunsForRequester } = await loadCronSubagentRegistryRuntime();
            hasFreshDescendants = listDescendantRunsForRequester(params.agentSessionKey).some((entry) => {
                const descendantStartedAt = typeof entry.startedAt === "number" ? entry.startedAt : entry.createdAt;
                return typeof descendantStartedAt === "number" && descendantStartedAt >= runStartedAt;
            });
            hasActiveDescendants = countActiveDescendantRuns(params.agentSessionKey) > 0;
        }
        if (shouldRetryInterimAck && !hasFreshDescendants && !hasActiveDescendants) {
            const continuationPrompt = [
                "Your previous response was only an acknowledgement and did not complete this cron task.",
                "Complete the original task now.",
                "Do not send a status update like 'on it'.",
                "Use tools when needed, including sessions_spawn for parallel subtasks, wait for spawned subagents to finish, then return only the final summary.",
            ].join(" ");
            await executor.runPrompt(continuationPrompt);
            ({ runResult, fallbackProvider, fallbackModel, runEndedAt } = executor.getState());
        }
    }
    if (!runResult) {
        throw new Error("cron isolated run returned no result");
    }
    return {
        runResult,
        fallbackProvider,
        fallbackModel,
        runStartedAt,
        runEndedAt,
        liveSelection: params.liveSelection,
    };
}
