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
exports.runCronIsolatedAgentTurn = runCronIsolatedAgentTurn;
const source_check_js_1 = require("../../agents/auth-profiles/source-check.js");
const delivery_plan_js_1 = require("../delivery-plan.js");
const helpers_js_1 = require("./helpers.js");
const model_selection_js_1 = require("./model-selection.js");
const run_config_js_1 = require("./run-config.js");
const run_session_state_js_1 = require("./run-session-state.js");
const run_runtime_js_1 = require("./run.runtime.js");
const session_key_js_1 = require("./session-key.js");
const session_js_1 = require("./session.js");
const skills_snapshot_js_1 = require("./skills-snapshot.js");
let sessionStoreRuntimePromise;
let cronExecutorRuntimePromise;
let cronExternalContentRuntimePromise;
let cronAuthProfileRuntimePromise;
let cronContextRuntimePromise;
let cronModelCatalogRuntimePromise;
let cronDeliveryRuntimePromise;
async function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return await sessionStoreRuntimePromise;
}
async function loadCronExecutorRuntime() {
    cronExecutorRuntimePromise ?? (cronExecutorRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-executor.runtime.js"))));
    return await cronExecutorRuntimePromise;
}
async function loadCronExternalContentRuntime() {
    cronExternalContentRuntimePromise ?? (cronExternalContentRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-external-content.runtime.js"))));
    return await cronExternalContentRuntimePromise;
}
async function loadCronAuthProfileRuntime() {
    cronAuthProfileRuntimePromise ?? (cronAuthProfileRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-auth-profile.runtime.js"))));
    return await cronAuthProfileRuntimePromise;
}
async function loadCronContextRuntime() {
    cronContextRuntimePromise ?? (cronContextRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-context.runtime.js"))));
    return await cronContextRuntimePromise;
}
async function loadCronModelCatalogRuntime() {
    cronModelCatalogRuntimePromise ?? (cronModelCatalogRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-model-catalog.runtime.js"))));
    return await cronModelCatalogRuntimePromise;
}
async function loadCronDeliveryRuntime() {
    cronDeliveryRuntimePromise ?? (cronDeliveryRuntimePromise = Promise.resolve().then(() => __importStar(require("./run-delivery.runtime.js"))));
    return await cronDeliveryRuntimePromise;
}
function hasConfiguredAuthProfiles(cfg) {
    return (Boolean(cfg.auth?.profiles && Object.keys(cfg.auth.profiles).length > 0) ||
        Boolean(cfg.auth?.order && Object.keys(cfg.auth.order).length > 0));
}
function resolveNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}
function resolveCronToolPolicy(params) {
    return {
        // Only enforce an explicit message target when the cron delivery target
        // was successfully resolved. When resolution fails the agent should not
        // be blocked by a target it cannot satisfy (#27898).
        requireExplicitMessageTarget: params.deliveryRequested && params.resolvedDelivery.ok,
        // Cron-owned runs always route user-facing delivery through the runner
        // itself. Shared callers keep the previous behavior so non-cron paths do
        // not silently lose the message tool when no explicit delivery is active.
        disableMessageTool: params.deliveryContract === "cron-owned" ? true : params.deliveryRequested,
    };
}
async function resolveCronDeliveryContext(params) {
    const deliveryPlan = (0, delivery_plan_js_1.resolveCronDeliveryPlan)(params.job);
    if (!deliveryPlan.requested) {
        const resolvedDelivery = {
            ok: false,
            channel: undefined,
            to: undefined,
            accountId: undefined,
            threadId: undefined,
            mode: "implicit",
            error: new Error("cron delivery not requested"),
        };
        return {
            deliveryPlan,
            deliveryRequested: false,
            resolvedDelivery,
            toolPolicy: resolveCronToolPolicy({
                deliveryRequested: false,
                resolvedDelivery,
                deliveryContract: params.deliveryContract,
            }),
        };
    }
    const { resolveDeliveryTarget } = await loadCronDeliveryRuntime();
    const resolvedDelivery = await resolveDeliveryTarget(params.cfg, params.agentId, {
        channel: deliveryPlan.channel ?? "last",
        to: deliveryPlan.to,
        threadId: deliveryPlan.threadId,
        accountId: deliveryPlan.accountId,
        sessionKey: params.job.sessionKey,
    });
    return {
        deliveryPlan,
        deliveryRequested: deliveryPlan.requested,
        resolvedDelivery,
        toolPolicy: resolveCronToolPolicy({
            deliveryRequested: deliveryPlan.requested,
            resolvedDelivery,
            deliveryContract: params.deliveryContract,
        }),
    };
}
function appendCronDeliveryInstruction(params) {
    if (!params.deliveryRequested) {
        return params.commandBody;
    }
    return `${params.commandBody}\n\nReturn your response as plain text; it will be delivered automatically. If the task explicitly calls for messaging a specific external recipient, note who/where it should go instead of sending it yourself.`.trim();
}
function resolvePositiveContextTokens(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
async function loadCliRunnerRuntime() {
    return await Promise.resolve().then(() => __importStar(require("../../agents/cli-runner.runtime.js")));
}
async function loadUsageFormatRuntime() {
    return await Promise.resolve().then(() => __importStar(require("../../utils/usage-format.js")));
}
async function prepareCronRunContext(params) {
    const { input } = params;
    const defaultAgentId = (0, run_runtime_js_1.resolveDefaultAgentId)(input.cfg);
    const requestedAgentId = typeof input.agentId === "string" && input.agentId.trim()
        ? input.agentId
        : typeof input.job.agentId === "string" && input.job.agentId.trim()
            ? input.job.agentId
            : undefined;
    const normalizedRequested = requestedAgentId ? (0, run_runtime_js_1.normalizeAgentId)(requestedAgentId) : undefined;
    const agentConfigOverride = normalizedRequested
        ? (0, run_runtime_js_1.resolveAgentConfig)(input.cfg, normalizedRequested)
        : undefined;
    const agentId = normalizedRequested ?? defaultAgentId;
    const agentCfg = (0, run_config_js_1.buildCronAgentDefaultsConfig)({
        defaults: input.cfg.agents?.defaults,
        agentConfigOverride,
    });
    const cfgWithAgentDefaults = {
        ...input.cfg,
        agents: Object.assign({}, input.cfg.agents, { defaults: agentCfg }),
    };
    let catalog;
    const loadCatalog = async () => {
        if (!catalog) {
            catalog = await (await loadCronModelCatalogRuntime()).loadModelCatalog({
                config: cfgWithAgentDefaults,
            });
        }
        return catalog;
    };
    const baseSessionKey = (input.sessionKey?.trim() || `cron:${input.job.id}`).trim();
    const agentSessionKey = (0, session_key_js_1.resolveCronAgentSessionKey)({
        sessionKey: baseSessionKey,
        agentId,
        mainKey: input.cfg.session?.mainKey,
        cfg: input.cfg,
    });
    const payloadHookExternalContentSource = input.job.payload.kind === "agentTurn" ? input.job.payload.externalContentSource : undefined;
    const hookExternalContentSource = payloadHookExternalContentSource ?? (0, run_runtime_js_1.resolveHookExternalContentSource)(baseSessionKey);
    const workspaceDirRaw = (0, run_runtime_js_1.resolveAgentWorkspaceDir)(input.cfg, agentId);
    const agentDir = (0, run_runtime_js_1.resolveAgentDir)(input.cfg, agentId);
    const workspace = await (0, run_runtime_js_1.ensureAgentWorkspace)({
        dir: workspaceDirRaw,
        ensureBootstrapFiles: !agentCfg?.skipBootstrap && !params.isFastTestEnv,
    });
    const workspaceDir = workspace.dir;
    const isGmailHook = hookExternalContentSource === "gmail";
    const now = Date.now();
    const cronSession = (0, session_js_1.resolveCronSession)({
        cfg: input.cfg,
        sessionKey: agentSessionKey,
        agentId,
        nowMs: now,
        forceNew: input.job.sessionTarget === "isolated",
    });
    const runSessionId = cronSession.sessionEntry.sessionId;
    if (!cronSession.sessionEntry.sessionFile?.trim()) {
        cronSession.sessionEntry.sessionFile = (0, run_runtime_js_1.resolveSessionTranscriptPath)(runSessionId, agentId);
    }
    const runSessionKey = baseSessionKey.startsWith("cron:")
        ? `${agentSessionKey}:run:${runSessionId}`
        : agentSessionKey;
    const persistSessionEntry = (0, run_session_state_js_1.createPersistCronSessionEntry)({
        isFastTestEnv: params.isFastTestEnv,
        cronSession,
        agentSessionKey,
        runSessionKey,
        updateSessionStore: async (storePath, update) => {
            const { updateSessionStore } = await loadSessionStoreRuntime();
            await updateSessionStore(storePath, update);
        },
    });
    const withRunSession = (result) => ({
        ...result,
        sessionId: runSessionId,
        sessionKey: runSessionKey,
    });
    if (!cronSession.sessionEntry.label?.trim() && baseSessionKey.startsWith("cron:")) {
        const labelSuffix = typeof input.job.name === "string" && input.job.name.trim()
            ? input.job.name.trim()
            : input.job.id;
        cronSession.sessionEntry.label = `Cron: ${labelSuffix}`;
    }
    const resolvedModelSelection = await (0, model_selection_js_1.resolveCronModelSelection)({
        cfg: input.cfg,
        cfgWithAgentDefaults,
        agentConfigOverride,
        sessionEntry: cronSession.sessionEntry,
        payload: input.job.payload,
        isGmailHook,
    });
    if (!resolvedModelSelection.ok) {
        return {
            ok: false,
            result: withRunSession({ status: "error", error: resolvedModelSelection.error }),
        };
    }
    let provider = resolvedModelSelection.provider;
    let model = resolvedModelSelection.model;
    if (resolvedModelSelection.warning) {
        (0, run_runtime_js_1.logWarn)(resolvedModelSelection.warning);
    }
    const hooksGmailThinking = isGmailHook
        ? (0, run_runtime_js_1.normalizeThinkLevel)(input.cfg.hooks?.gmail?.thinking)
        : undefined;
    const jobThink = (0, run_runtime_js_1.normalizeThinkLevel)((input.job.payload.kind === "agentTurn" ? input.job.payload.thinking : undefined) ?? undefined);
    let thinkLevel = jobThink ?? hooksGmailThinking;
    if (!thinkLevel) {
        thinkLevel = (0, run_runtime_js_1.resolveThinkingDefault)({
            cfg: cfgWithAgentDefaults,
            provider,
            model,
            catalog: await loadCatalog(),
        });
    }
    if (thinkLevel === "xhigh" && !(0, run_runtime_js_1.supportsXHighThinking)(provider, model)) {
        (0, run_runtime_js_1.logWarn)(`[cron:${input.job.id}] Thinking level "xhigh" is not supported for ${provider}/${model}; downgrading to "high".`);
        thinkLevel = "high";
    }
    const timeoutMs = (0, run_runtime_js_1.resolveAgentTimeoutMs)({
        cfg: cfgWithAgentDefaults,
        overrideSeconds: input.job.payload.kind === "agentTurn" ? input.job.payload.timeoutSeconds : undefined,
    });
    const agentPayload = input.job.payload.kind === "agentTurn" ? input.job.payload : null;
    const { deliveryRequested, resolvedDelivery, toolPolicy } = await resolveCronDeliveryContext({
        cfg: cfgWithAgentDefaults,
        job: input.job,
        agentId,
        deliveryContract: input.deliveryContract ?? "cron-owned",
    });
    const { formattedTime, timeLine } = (0, run_runtime_js_1.resolveCronStyleNow)(input.cfg, now);
    const base = `[cron:${input.job.id} ${input.job.name}] ${input.message}`.trim();
    const isExternalHook = hookExternalContentSource !== undefined || (0, run_runtime_js_1.isExternalHookSession)(baseSessionKey);
    const allowUnsafeExternalContent = agentPayload?.allowUnsafeExternalContent === true ||
        (isGmailHook && input.cfg.hooks?.gmail?.allowUnsafeExternalContent === true);
    const shouldWrapExternal = isExternalHook && !allowUnsafeExternalContent;
    let commandBody;
    if (isExternalHook) {
        const { detectSuspiciousPatterns } = await loadCronExternalContentRuntime();
        const suspiciousPatterns = detectSuspiciousPatterns(input.message);
        if (suspiciousPatterns.length > 0) {
            (0, run_runtime_js_1.logWarn)(`[security] Suspicious patterns detected in external hook content ` +
                `(session=${baseSessionKey}, patterns=${suspiciousPatterns.length}): ${suspiciousPatterns.slice(0, 3).join(", ")}`);
        }
    }
    if (shouldWrapExternal) {
        const { buildSafeExternalPrompt } = await loadCronExternalContentRuntime();
        const hookType = (0, run_runtime_js_1.mapHookExternalContentSource)(hookExternalContentSource ?? "webhook");
        const safeContent = buildSafeExternalPrompt({
            content: input.message,
            source: hookType,
            jobName: input.job.name,
            jobId: input.job.id,
            timestamp: formattedTime,
        });
        commandBody = `${safeContent}\n\n${timeLine}`.trim();
    }
    else {
        commandBody = `${base}\n${timeLine}`.trim();
    }
    commandBody = appendCronDeliveryInstruction({ commandBody, deliveryRequested });
    const skillsSnapshot = await (0, skills_snapshot_js_1.resolveCronSkillsSnapshot)({
        workspaceDir,
        config: cfgWithAgentDefaults,
        agentId,
        existingSnapshot: cronSession.sessionEntry.skillsSnapshot,
        isFastTestEnv: params.isFastTestEnv,
    });
    await (0, run_session_state_js_1.persistCronSkillsSnapshotIfChanged)({
        isFastTestEnv: params.isFastTestEnv,
        cronSession,
        skillsSnapshot,
        nowMs: Date.now(),
        persistSessionEntry,
    });
    (0, run_session_state_js_1.markCronSessionPreRun)({ entry: cronSession.sessionEntry, provider, model });
    try {
        await persistSessionEntry();
    }
    catch (err) {
        (0, run_runtime_js_1.logWarn)(`[cron:${input.job.id}] Failed to persist pre-run session entry: ${String(err)}`);
    }
    const hasSessionAuthProfileOverride = Boolean(cronSession.sessionEntry.authProfileOverride?.trim());
    const authProfileId = !hasSessionAuthProfileOverride &&
        !hasConfiguredAuthProfiles(cfgWithAgentDefaults) &&
        !(0, source_check_js_1.hasAnyAuthProfileStoreSource)(agentDir)
        ? undefined
        : await (await loadCronAuthProfileRuntime()).resolveSessionAuthProfileOverride({
            cfg: cfgWithAgentDefaults,
            provider,
            agentDir,
            sessionEntry: cronSession.sessionEntry,
            sessionStore: cronSession.store,
            sessionKey: agentSessionKey,
            storePath: cronSession.storePath,
            isNewSession: cronSession.isNewSession && input.job.sessionTarget !== "isolated",
        });
    const liveSelection = {
        provider,
        model,
        authProfileId,
        authProfileIdSource: authProfileId
            ? cronSession.sessionEntry.authProfileOverrideSource
            : undefined,
    };
    return {
        ok: true,
        context: {
            input,
            cfgWithAgentDefaults,
            agentId,
            agentCfg,
            agentDir,
            agentSessionKey,
            runSessionId,
            runSessionKey,
            workspaceDir,
            commandBody,
            cronSession,
            persistSessionEntry,
            withRunSession,
            agentPayload,
            resolvedDelivery,
            deliveryRequested,
            toolPolicy,
            skillsSnapshot,
            liveSelection,
            thinkLevel,
            timeoutMs,
        },
    };
}
async function finalizeCronRun(params) {
    const { prepared, execution } = params;
    const finalRunResult = execution.runResult;
    const payloads = finalRunResult.payloads ?? [];
    let telemetry;
    if (finalRunResult.meta?.systemPromptReport) {
        prepared.cronSession.sessionEntry.systemPromptReport = finalRunResult.meta.systemPromptReport;
    }
    const usage = finalRunResult.meta?.agentMeta?.usage;
    const promptTokens = finalRunResult.meta?.agentMeta?.promptTokens;
    const modelUsed = finalRunResult.meta?.agentMeta?.model ??
        execution.fallbackModel ??
        execution.liveSelection.model;
    const providerUsed = finalRunResult.meta?.agentMeta?.provider ??
        execution.fallbackProvider ??
        execution.liveSelection.provider;
    const contextTokens = resolvePositiveContextTokens(prepared.agentCfg?.contextTokens) ??
        (await loadCronContextRuntime()).lookupContextTokens(modelUsed, {
            allowAsyncLoad: false,
        }) ??
        resolvePositiveContextTokens(prepared.cronSession.sessionEntry.contextTokens) ??
        run_runtime_js_1.DEFAULT_CONTEXT_TOKENS;
    (0, run_runtime_js_1.setSessionRuntimeModel)(prepared.cronSession.sessionEntry, {
        provider: providerUsed,
        model: modelUsed,
    });
    prepared.cronSession.sessionEntry.contextTokens = contextTokens;
    if ((0, run_runtime_js_1.isCliProvider)(providerUsed, prepared.cfgWithAgentDefaults)) {
        const cliSessionId = finalRunResult.meta?.agentMeta?.sessionId?.trim();
        if (cliSessionId) {
            const { setCliSessionId } = await loadCliRunnerRuntime();
            setCliSessionId(prepared.cronSession.sessionEntry, providerUsed, cliSessionId);
        }
    }
    if ((0, run_runtime_js_1.hasNonzeroUsage)(usage)) {
        const { estimateUsageCost, resolveModelCostConfig } = await loadUsageFormatRuntime();
        const input = usage.input ?? 0;
        const output = usage.output ?? 0;
        const totalTokens = (0, run_runtime_js_1.deriveSessionTotalTokens)({
            usage,
            contextTokens,
            promptTokens,
        });
        const runEstimatedCostUsd = resolveNonNegativeNumber(estimateUsageCost({
            usage,
            cost: resolveModelCostConfig({
                provider: providerUsed,
                model: modelUsed,
                config: prepared.cfgWithAgentDefaults,
            }),
        }));
        prepared.cronSession.sessionEntry.inputTokens = input;
        prepared.cronSession.sessionEntry.outputTokens = output;
        const telemetryUsage = {
            input_tokens: input,
            output_tokens: output,
        };
        if (typeof totalTokens === "number" && Number.isFinite(totalTokens) && totalTokens > 0) {
            prepared.cronSession.sessionEntry.totalTokens = totalTokens;
            prepared.cronSession.sessionEntry.totalTokensFresh = true;
            telemetryUsage.total_tokens = totalTokens;
        }
        else {
            prepared.cronSession.sessionEntry.totalTokens = undefined;
            prepared.cronSession.sessionEntry.totalTokensFresh = false;
        }
        prepared.cronSession.sessionEntry.cacheRead = usage.cacheRead ?? 0;
        prepared.cronSession.sessionEntry.cacheWrite = usage.cacheWrite ?? 0;
        if (runEstimatedCostUsd !== undefined) {
            prepared.cronSession.sessionEntry.estimatedCostUsd =
                (resolveNonNegativeNumber(prepared.cronSession.sessionEntry.estimatedCostUsd) ?? 0) +
                    runEstimatedCostUsd;
        }
        telemetry = {
            model: modelUsed,
            provider: providerUsed,
            usage: telemetryUsage,
        };
    }
    else {
        telemetry = { model: modelUsed, provider: providerUsed };
    }
    await prepared.persistSessionEntry();
    if (params.isAborted()) {
        return prepared.withRunSession({ status: "error", error: params.abortReason(), ...telemetry });
    }
    let { summary, outputText, synthesizedText, deliveryPayloads, deliveryPayloadHasStructuredContent, hasFatalErrorPayload, embeddedRunError, } = (0, helpers_js_1.resolveCronPayloadOutcome)({
        payloads,
        runLevelError: finalRunResult.meta?.error,
        finalAssistantVisibleText: finalRunResult.meta?.finalAssistantVisibleText,
        preferFinalAssistantVisibleText: prepared.resolvedDelivery.channel === "telegram",
    });
    const resolveRunOutcome = (result) => prepared.withRunSession({
        status: hasFatalErrorPayload ? "error" : "ok",
        ...(hasFatalErrorPayload
            ? { error: embeddedRunError ?? "cron isolated run returned an error payload" }
            : {}),
        summary,
        outputText,
        delivered: result?.delivered,
        deliveryAttempted: result?.deliveryAttempted,
        ...telemetry,
    });
    const skipHeartbeatDelivery = prepared.deliveryRequested &&
        (0, helpers_js_1.isHeartbeatOnlyResponse)(payloads, (0, helpers_js_1.resolveHeartbeatAckMaxChars)(prepared.agentCfg));
    const { dispatchCronDelivery, matchesMessagingToolDeliveryTarget, resolveCronDeliveryBestEffort, } = await loadCronDeliveryRuntime();
    const skipMessagingToolDelivery = (prepared.input.deliveryContract ?? "cron-owned") === "shared" &&
        prepared.deliveryRequested &&
        finalRunResult.didSendViaMessagingTool === true &&
        (finalRunResult.messagingToolSentTargets ?? []).some((target) => matchesMessagingToolDeliveryTarget(target, {
            channel: prepared.resolvedDelivery.channel,
            to: prepared.resolvedDelivery.to,
            accountId: prepared.resolvedDelivery.accountId,
        }));
    const deliveryResult = await dispatchCronDelivery({
        cfg: prepared.input.cfg,
        cfgWithAgentDefaults: prepared.cfgWithAgentDefaults,
        deps: prepared.input.deps,
        job: prepared.input.job,
        agentId: prepared.agentId,
        agentSessionKey: prepared.agentSessionKey,
        runSessionId: prepared.runSessionId,
        runStartedAt: execution.runStartedAt,
        runEndedAt: execution.runEndedAt,
        timeoutMs: prepared.timeoutMs,
        resolvedDelivery: prepared.resolvedDelivery,
        deliveryRequested: prepared.deliveryRequested,
        skipHeartbeatDelivery,
        skipMessagingToolDelivery,
        deliveryBestEffort: resolveCronDeliveryBestEffort(prepared.input.job),
        deliveryPayloadHasStructuredContent,
        deliveryPayloads,
        synthesizedText,
        summary,
        outputText,
        telemetry,
        abortSignal: prepared.input.abortSignal ?? prepared.input.signal,
        isAborted: params.isAborted,
        abortReason: params.abortReason,
        withRunSession: prepared.withRunSession,
    });
    if (deliveryResult.result) {
        const resultWithDeliveryMeta = {
            ...deliveryResult.result,
            deliveryAttempted: deliveryResult.result.deliveryAttempted ?? deliveryResult.deliveryAttempted,
        };
        if (!hasFatalErrorPayload || deliveryResult.result.status !== "ok") {
            return resultWithDeliveryMeta;
        }
        return resolveRunOutcome({
            delivered: deliveryResult.result.delivered,
            deliveryAttempted: resultWithDeliveryMeta.deliveryAttempted,
        });
    }
    summary = deliveryResult.summary;
    outputText = deliveryResult.outputText;
    return resolveRunOutcome({
        delivered: deliveryResult.delivered,
        deliveryAttempted: deliveryResult.deliveryAttempted,
    });
}
async function runCronIsolatedAgentTurn(params) {
    const abortSignal = params.abortSignal ?? params.signal;
    const isAborted = () => abortSignal?.aborted === true;
    const abortReason = () => {
        const reason = abortSignal?.reason;
        return typeof reason === "string" && reason.trim()
            ? reason.trim()
            : "cron: job execution timed out";
    };
    const isFastTestEnv = process.env.OPENCLAW_TEST_FAST === "1";
    const prepared = await prepareCronRunContext({ input: params, isFastTestEnv });
    if (!prepared.ok) {
        return prepared.result;
    }
    try {
        const { executeCronRun } = await loadCronExecutorRuntime();
        const execution = await executeCronRun({
            cfg: params.cfg,
            cfgWithAgentDefaults: prepared.context.cfgWithAgentDefaults,
            job: params.job,
            agentId: prepared.context.agentId,
            agentDir: prepared.context.agentDir,
            agentSessionKey: prepared.context.agentSessionKey,
            workspaceDir: prepared.context.workspaceDir,
            lane: params.lane,
            resolvedDelivery: {
                channel: prepared.context.resolvedDelivery.channel,
                accountId: prepared.context.resolvedDelivery.accountId,
            },
            toolPolicy: prepared.context.toolPolicy,
            skillsSnapshot: prepared.context.skillsSnapshot,
            agentPayload: prepared.context.agentPayload,
            agentVerboseDefault: prepared.context.agentCfg?.verboseDefault,
            liveSelection: prepared.context.liveSelection,
            cronSession: prepared.context.cronSession,
            commandBody: prepared.context.commandBody,
            persistSessionEntry: prepared.context.persistSessionEntry,
            abortSignal,
            abortReason,
            isAborted,
            thinkLevel: prepared.context.thinkLevel,
            timeoutMs: prepared.context.timeoutMs,
        });
        if (isAborted()) {
            return prepared.context.withRunSession({ status: "error", error: abortReason() });
        }
        return await finalizeCronRun({
            prepared: prepared.context,
            execution,
            abortReason,
            isAborted,
        });
    }
    catch (err) {
        return prepared.context.withRunSession({ status: "error", error: String(err) });
    }
}
