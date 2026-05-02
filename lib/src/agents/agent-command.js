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
exports.__testing = void 0;
exports.agentCommand = agentCommand;
exports.agentCommandFromIngress = agentCommandFromIngress;
const thinking_js_1 = require("../auto-reply/thinking.js");
const command_format_js_1 = require("../cli/command-format.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const errors_js_1 = require("../infra/errors.js");
const session_context_js_1 = require("../infra/outbound/session-context.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_key_js_2 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const level_overrides_js_1 = require("../sessions/level-overrides.js");
const model_overrides_js_1 = require("../sessions/model-overrides.js");
const send_policy_js_1 = require("../sessions/send-policy.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const agent_runtime_config_js_1 = require("./agent-runtime-config.js");
const agent_scope_js_1 = require("./agent-scope.js");
const session_override_js_1 = require("./auth-profiles/session-override.js");
const store_js_1 = require("./auth-profiles/store.js");
const attempt_execution_shared_js_1 = require("./command/attempt-execution.shared.js");
const run_context_js_1 = require("./command/run-context.js");
const session_js_1 = require("./command/session.js");
const defaults_js_1 = require("./defaults.js");
const lanes_js_1 = require("./lanes.js");
const live_model_switch_js_1 = require("./live-model-switch.js");
const model_catalog_js_1 = require("./model-catalog.js");
const model_fallback_js_1 = require("./model-fallback.js");
const model_selection_js_1 = require("./model-selection.js");
const spawned_context_js_1 = require("./spawned-context.js");
const timeout_js_1 = require("./timeout.js");
const workspace_js_1 = require("./workspace.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/agent-command");
let attemptExecutionRuntimePromise;
let acpManagerRuntimePromise;
let acpPolicyRuntimePromise;
let acpRuntimeErrorsRuntimePromise;
let acpSessionIdentifiersRuntimePromise;
let deliveryRuntimePromise;
let sessionStoreRuntimePromise;
let transcriptResolveRuntimePromise;
let cliDepsRuntimePromise;
let execDefaultsRuntimePromise;
let skillsRuntimePromise;
let skillsFilterRuntimePromise;
let skillsRefreshStateRuntimePromise;
let skillsRemoteRuntimePromise;
function loadAttemptExecutionRuntime() {
    attemptExecutionRuntimePromise ?? (attemptExecutionRuntimePromise = Promise.resolve().then(() => __importStar(require("./command/attempt-execution.runtime.js"))));
    return attemptExecutionRuntimePromise;
}
function loadAcpManagerRuntime() {
    acpManagerRuntimePromise ?? (acpManagerRuntimePromise = Promise.resolve().then(() => __importStar(require("../acp/control-plane/manager.js"))));
    return acpManagerRuntimePromise;
}
function loadAcpPolicyRuntime() {
    acpPolicyRuntimePromise ?? (acpPolicyRuntimePromise = Promise.resolve().then(() => __importStar(require("../acp/policy.js"))));
    return acpPolicyRuntimePromise;
}
function loadAcpRuntimeErrorsRuntime() {
    acpRuntimeErrorsRuntimePromise ?? (acpRuntimeErrorsRuntimePromise = Promise.resolve().then(() => __importStar(require("../acp/runtime/errors.js"))));
    return acpRuntimeErrorsRuntimePromise;
}
function loadAcpSessionIdentifiersRuntime() {
    acpSessionIdentifiersRuntimePromise ?? (acpSessionIdentifiersRuntimePromise = Promise.resolve().then(() => __importStar(require("../acp/runtime/session-identifiers.js"))));
    return acpSessionIdentifiersRuntimePromise;
}
function loadDeliveryRuntime() {
    deliveryRuntimePromise ?? (deliveryRuntimePromise = Promise.resolve().then(() => __importStar(require("./command/delivery.runtime.js"))));
    return deliveryRuntimePromise;
}
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("./command/session-store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
function loadTranscriptResolveRuntime() {
    transcriptResolveRuntimePromise ?? (transcriptResolveRuntimePromise = Promise.resolve().then(() => __importStar(require("../config/sessions/transcript-resolve.runtime.js"))));
    return transcriptResolveRuntimePromise;
}
function loadCliDepsRuntime() {
    cliDepsRuntimePromise ?? (cliDepsRuntimePromise = Promise.resolve().then(() => __importStar(require("../cli/deps.js"))));
    return cliDepsRuntimePromise;
}
function loadExecDefaultsRuntime() {
    execDefaultsRuntimePromise ?? (execDefaultsRuntimePromise = Promise.resolve().then(() => __importStar(require("./exec-defaults.js"))));
    return execDefaultsRuntimePromise;
}
function loadSkillsRuntime() {
    skillsRuntimePromise ?? (skillsRuntimePromise = Promise.resolve().then(() => __importStar(require("./skills.js"))));
    return skillsRuntimePromise;
}
function loadSkillsFilterRuntime() {
    skillsFilterRuntimePromise ?? (skillsFilterRuntimePromise = Promise.resolve().then(() => __importStar(require("./skills/filter.js"))));
    return skillsFilterRuntimePromise;
}
function loadSkillsRefreshStateRuntime() {
    skillsRefreshStateRuntimePromise ?? (skillsRefreshStateRuntimePromise = Promise.resolve().then(() => __importStar(require("./skills/refresh-state.js"))));
    return skillsRefreshStateRuntimePromise;
}
function loadSkillsRemoteRuntime() {
    skillsRemoteRuntimePromise ?? (skillsRemoteRuntimePromise = Promise.resolve().then(() => __importStar(require("../infra/skills-remote.js"))));
    return skillsRemoteRuntimePromise;
}
async function resolveAgentCommandDeps(deps) {
    if (deps) {
        return deps;
    }
    const { createDefaultDeps } = await loadCliDepsRuntime();
    return createDefaultDeps();
}
const OVERRIDE_FIELDS_CLEARED_BY_DELETE = [
    "providerOverride",
    "modelOverride",
    "authProfileOverride",
    "authProfileOverrideSource",
    "authProfileOverrideCompactionCount",
    "fallbackNoticeSelectedModel",
    "fallbackNoticeActiveModel",
    "fallbackNoticeReason",
    "claudeCliSessionId",
];
const OVERRIDE_VALUE_MAX_LENGTH = 256;
async function persistSessionEntry(params) {
    await (0, attempt_execution_shared_js_1.persistSessionEntry)({
        ...params,
        clearedFields: OVERRIDE_FIELDS_CLEARED_BY_DELETE,
    });
}
function containsControlCharacters(value) {
    for (const char of value) {
        const code = char.codePointAt(0);
        if (code === undefined) {
            continue;
        }
        if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
            return true;
        }
    }
    return false;
}
function normalizeExplicitOverrideInput(raw, kind) {
    const trimmed = raw.trim();
    const label = kind === "provider" ? "Provider" : "Model";
    if (!trimmed) {
        throw new Error(`${label} override must be non-empty.`);
    }
    if (trimmed.length > OVERRIDE_VALUE_MAX_LENGTH) {
        throw new Error(`${label} override exceeds ${String(OVERRIDE_VALUE_MAX_LENGTH)} characters.`);
    }
    if (containsControlCharacters(trimmed)) {
        throw new Error(`${label} override contains invalid control characters.`);
    }
    return trimmed;
}
async function prepareAgentCommandExecution(opts, runtime) {
    const message = opts.message ?? "";
    if (!message.trim()) {
        throw new Error("Message (--message) is required");
    }
    const body = (0, attempt_execution_shared_js_1.prependInternalEventContext)(message, opts.internalEvents);
    if (!opts.to && !opts.sessionId && !opts.sessionKey && !opts.agentId) {
        throw new Error("Pass --to <E.164>, --session-id, or --agent to choose a session");
    }
    const { cfg } = await (0, agent_runtime_config_js_1.resolveAgentRuntimeConfig)(runtime, {
        runtimeTargetsChannelSecrets: opts.deliver === true,
    });
    const normalizedSpawned = (0, spawned_context_js_1.normalizeSpawnedRunMetadata)({
        spawnedBy: opts.spawnedBy,
        groupId: opts.groupId,
        groupChannel: opts.groupChannel,
        groupSpace: opts.groupSpace,
        workspaceDir: opts.workspaceDir,
    });
    const agentIdOverrideRaw = opts.agentId?.trim();
    const agentIdOverride = agentIdOverrideRaw ? (0, session_key_js_1.normalizeAgentId)(agentIdOverrideRaw) : undefined;
    if (agentIdOverride) {
        const knownAgents = (0, agent_scope_js_1.listAgentIds)(cfg);
        if (!knownAgents.includes(agentIdOverride)) {
            throw new Error(`Unknown agent id "${agentIdOverrideRaw}". Use "${(0, command_format_js_1.formatCliCommand)("openclaw agents list")}" to see configured agents.`);
        }
    }
    if (agentIdOverride && opts.sessionKey) {
        const sessionAgentId = (0, session_key_js_2.resolveAgentIdFromSessionKey)(opts.sessionKey);
        if (sessionAgentId !== agentIdOverride) {
            throw new Error(`Agent id "${agentIdOverrideRaw}" does not match session key agent "${sessionAgentId}".`);
        }
    }
    const agentCfg = cfg.agents?.defaults;
    const configuredModel = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const thinkingLevelsHint = (0, thinking_js_1.formatThinkingLevels)(configuredModel.provider, configuredModel.model);
    const thinkOverride = (0, thinking_js_1.normalizeThinkLevel)(opts.thinking);
    const thinkOnce = (0, thinking_js_1.normalizeThinkLevel)(opts.thinkingOnce);
    if (opts.thinking && !thinkOverride) {
        throw new Error(`Invalid thinking level. Use one of: ${thinkingLevelsHint}.`);
    }
    if (opts.thinkingOnce && !thinkOnce) {
        throw new Error(`Invalid one-shot thinking level. Use one of: ${thinkingLevelsHint}.`);
    }
    const verboseOverride = (0, thinking_js_1.normalizeVerboseLevel)(opts.verbose);
    if (opts.verbose && !verboseOverride) {
        throw new Error('Invalid verbose level. Use "on", "full", or "off".');
    }
    const laneRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.lane) ?? "";
    const subagentLane = lanes_js_1.AGENT_LANE_SUBAGENT;
    const isSubagentLane = laneRaw === subagentLane;
    const timeoutSecondsRaw = opts.timeout !== undefined ? Number.parseInt(opts.timeout, 10) : isSubagentLane ? 0 : undefined;
    if (timeoutSecondsRaw !== undefined &&
        (Number.isNaN(timeoutSecondsRaw) || timeoutSecondsRaw < 0)) {
        throw new Error("--timeout must be a non-negative integer (seconds; 0 means no timeout)");
    }
    const timeoutMs = (0, timeout_js_1.resolveAgentTimeoutMs)({
        cfg,
        overrideSeconds: timeoutSecondsRaw,
    });
    const sessionResolution = (0, session_js_1.resolveSession)({
        cfg,
        to: opts.to,
        sessionId: opts.sessionId,
        sessionKey: opts.sessionKey,
        agentId: agentIdOverride,
    });
    const { sessionId, sessionKey, sessionEntry: sessionEntryRaw, sessionStore, storePath, isNewSession, persistedThinking, persistedVerbose, } = sessionResolution;
    const sessionAgentId = agentIdOverride ??
        (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: sessionKey ?? opts.sessionKey?.trim(),
            config: cfg,
        });
    const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
        cfg,
        agentId: sessionAgentId,
        sessionKey,
    });
    // Internal callers (for example subagent spawns) may pin workspace inheritance.
    const workspaceDirRaw = normalizedSpawned.workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, sessionAgentId);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, sessionAgentId);
    const workspace = await (0, workspace_js_1.ensureAgentWorkspace)({
        dir: workspaceDirRaw,
        ensureBootstrapFiles: !agentCfg?.skipBootstrap,
    });
    const workspaceDir = workspace.dir;
    const runId = opts.runId?.trim() || sessionId;
    const { getAcpSessionManager } = await loadAcpManagerRuntime();
    const acpManager = getAcpSessionManager();
    const acpResolution = sessionKey
        ? acpManager.resolveSession({
            cfg,
            sessionKey,
        })
        : null;
    return {
        body,
        cfg,
        normalizedSpawned,
        agentCfg,
        thinkOverride,
        thinkOnce,
        verboseOverride,
        timeoutMs,
        sessionId,
        sessionKey,
        sessionEntry: sessionEntryRaw,
        sessionStore,
        storePath,
        isNewSession,
        persistedThinking,
        persistedVerbose,
        sessionAgentId,
        outboundSession,
        workspaceDir,
        agentDir,
        runId,
        acpManager,
        acpResolution,
    };
}
async function agentCommandInternal(opts, runtime = runtime_js_1.defaultRuntime, deps) {
    const resolvedDeps = await resolveAgentCommandDeps(deps);
    const prepared = await prepareAgentCommandExecution(opts, runtime);
    const { body, cfg, normalizedSpawned, agentCfg, thinkOverride, thinkOnce, verboseOverride, timeoutMs, sessionId, sessionKey, sessionStore, storePath, isNewSession, persistedThinking, persistedVerbose, sessionAgentId, outboundSession, workspaceDir, agentDir, runId, acpManager, acpResolution, } = prepared;
    let sessionEntry = prepared.sessionEntry;
    try {
        if (opts.deliver === true) {
            const sendPolicy = (0, send_policy_js_1.resolveSendPolicy)({
                cfg,
                entry: sessionEntry,
                sessionKey,
                channel: sessionEntry?.channel,
                chatType: sessionEntry?.chatType,
            });
            if (sendPolicy === "deny") {
                throw new Error("send blocked by session policy");
            }
        }
        if (acpResolution?.kind === "stale") {
            throw acpResolution.error;
        }
        if (acpResolution?.kind === "ready" && sessionKey) {
            const attemptExecutionRuntime = await loadAttemptExecutionRuntime();
            const startedAt = Date.now();
            (0, agent_events_js_1.registerAgentRunContext)(runId, {
                sessionKey,
            });
            attemptExecutionRuntime.emitAcpLifecycleStart({ runId, startedAt });
            const visibleTextAccumulator = attemptExecutionRuntime.createAcpVisibleTextAccumulator();
            let stopReason;
            try {
                const { resolveAcpAgentPolicyError, resolveAcpDispatchPolicyError } = await loadAcpPolicyRuntime();
                const dispatchPolicyError = resolveAcpDispatchPolicyError(cfg);
                if (dispatchPolicyError) {
                    throw dispatchPolicyError;
                }
                const acpAgent = (0, session_key_js_1.normalizeAgentId)(acpResolution.meta.agent || (0, session_key_js_2.resolveAgentIdFromSessionKey)(sessionKey));
                const agentPolicyError = resolveAcpAgentPolicyError(cfg, acpAgent);
                if (agentPolicyError) {
                    throw agentPolicyError;
                }
                await acpManager.runTurn({
                    cfg,
                    sessionKey,
                    text: body,
                    mode: "prompt",
                    requestId: runId,
                    signal: opts.abortSignal,
                    onEvent: (event) => {
                        if (event.type === "done") {
                            stopReason = event.stopReason;
                            return;
                        }
                        if (event.type !== "text_delta") {
                            return;
                        }
                        if (event.stream && event.stream !== "output") {
                            return;
                        }
                        if (!event.text) {
                            return;
                        }
                        const visibleUpdate = visibleTextAccumulator.consume(event.text);
                        if (!visibleUpdate) {
                            return;
                        }
                        attemptExecutionRuntime.emitAcpAssistantDelta({
                            runId,
                            text: visibleUpdate.text,
                            delta: visibleUpdate.delta,
                        });
                    },
                });
            }
            catch (error) {
                const { toAcpRuntimeError } = await loadAcpRuntimeErrorsRuntime();
                const acpError = toAcpRuntimeError({
                    error,
                    fallbackCode: "ACP_TURN_FAILED",
                    fallbackMessage: "ACP turn failed before completion.",
                });
                attemptExecutionRuntime.emitAcpLifecycleError({
                    runId,
                    message: acpError.message,
                });
                throw acpError;
            }
            attemptExecutionRuntime.emitAcpLifecycleEnd({ runId });
            const finalTextRaw = visibleTextAccumulator.finalizeRaw();
            const finalText = visibleTextAccumulator.finalize();
            try {
                const { resolveAcpSessionCwd } = await loadAcpSessionIdentifiersRuntime();
                sessionEntry = await attemptExecutionRuntime.persistAcpTurnTranscript({
                    body,
                    finalText: finalTextRaw,
                    sessionId,
                    sessionKey,
                    sessionEntry,
                    sessionStore,
                    storePath,
                    sessionAgentId,
                    threadId: opts.threadId,
                    sessionCwd: resolveAcpSessionCwd(acpResolution.meta) ?? workspaceDir,
                });
            }
            catch (error) {
                log.warn(`ACP transcript persistence failed for ${sessionKey}: ${(0, errors_js_1.formatErrorMessage)(error)}`);
            }
            const result = attemptExecutionRuntime.buildAcpResult({
                payloadText: finalText,
                startedAt,
                stopReason,
                abortSignal: opts.abortSignal,
            });
            const payloads = result.payloads;
            const { deliverAgentCommandResult } = await loadDeliveryRuntime();
            return await deliverAgentCommandResult({
                cfg,
                deps: resolvedDeps,
                runtime,
                opts,
                outboundSession,
                sessionEntry,
                result,
                payloads,
            });
        }
        let resolvedThinkLevel = thinkOnce ?? thinkOverride ?? persistedThinking;
        const resolvedVerboseLevel = verboseOverride ?? persistedVerbose ?? agentCfg?.verboseDefault;
        if (sessionKey) {
            (0, agent_events_js_1.registerAgentRunContext)(runId, {
                sessionKey,
                verboseLevel: resolvedVerboseLevel,
            });
        }
        const [{ getSkillsSnapshotVersion, shouldRefreshSnapshotForVersion }, { matchesSkillFilter }] = await Promise.all([loadSkillsRefreshStateRuntime(), loadSkillsFilterRuntime()]);
        const skillsSnapshotVersion = getSkillsSnapshotVersion(workspaceDir);
        const skillFilter = (0, agent_scope_js_1.resolveAgentSkillsFilter)(cfg, sessionAgentId);
        const currentSkillsSnapshot = sessionEntry?.skillsSnapshot;
        const shouldRefreshSkillsSnapshot = !currentSkillsSnapshot ||
            shouldRefreshSnapshotForVersion(currentSkillsSnapshot.version, skillsSnapshotVersion) ||
            !matchesSkillFilter(currentSkillsSnapshot.skillFilter, skillFilter);
        const needsSkillsSnapshot = isNewSession || shouldRefreshSkillsSnapshot;
        const skillsSnapshot = needsSkillsSnapshot
            ? await (async () => {
                const [{ buildWorkspaceSkillSnapshot }, { getRemoteSkillEligibility }, { canExecRequestNode },] = await Promise.all([
                    loadSkillsRuntime(),
                    loadSkillsRemoteRuntime(),
                    loadExecDefaultsRuntime(),
                ]);
                return buildWorkspaceSkillSnapshot(workspaceDir, {
                    config: cfg,
                    eligibility: {
                        remote: getRemoteSkillEligibility({
                            advertiseExecNode: canExecRequestNode({
                                cfg,
                                sessionEntry,
                                sessionKey,
                                agentId: sessionAgentId,
                            }),
                        }),
                    },
                    snapshotVersion: skillsSnapshotVersion,
                    skillFilter,
                    agentId: sessionAgentId,
                });
            })()
            : currentSkillsSnapshot;
        if (skillsSnapshot && sessionStore && sessionKey && needsSkillsSnapshot) {
            const current = sessionEntry ?? {
                sessionId,
                updatedAt: Date.now(),
            };
            const next = {
                ...current,
                sessionId,
                updatedAt: Date.now(),
                skillsSnapshot,
            };
            await persistSessionEntry({
                sessionStore,
                sessionKey,
                storePath,
                entry: next,
            });
            sessionEntry = next;
        }
        // Persist explicit /command overrides to the session store when we have a key.
        if (sessionStore && sessionKey) {
            const entry = sessionStore[sessionKey] ??
                sessionEntry ?? { sessionId, updatedAt: Date.now() };
            const next = { ...entry, sessionId, updatedAt: Date.now() };
            if (thinkOverride) {
                next.thinkingLevel = thinkOverride;
            }
            (0, level_overrides_js_1.applyVerboseOverride)(next, verboseOverride);
            await persistSessionEntry({
                sessionStore,
                sessionKey,
                storePath,
                entry: next,
            });
            sessionEntry = next;
        }
        const configuredDefaultRef = (0, model_selection_js_1.resolveDefaultModelForAgent)({
            cfg,
            agentId: sessionAgentId,
        });
        const { provider: defaultProvider, model: defaultModel } = (0, model_selection_js_1.normalizeModelRef)(configuredDefaultRef.provider, configuredDefaultRef.model);
        let provider = defaultProvider;
        let model = defaultModel;
        const hasAllowlist = agentCfg?.models && Object.keys(agentCfg.models).length > 0;
        const hasStoredOverride = Boolean(sessionEntry?.modelOverride || sessionEntry?.providerOverride);
        const explicitProviderOverride = typeof opts.provider === "string"
            ? normalizeExplicitOverrideInput(opts.provider, "provider")
            : undefined;
        const explicitModelOverride = typeof opts.model === "string"
            ? normalizeExplicitOverrideInput(opts.model, "model")
            : undefined;
        const hasExplicitRunOverride = Boolean(explicitProviderOverride || explicitModelOverride);
        if (hasExplicitRunOverride && opts.allowModelOverride !== true) {
            throw new Error("Model override is not authorized for this caller.");
        }
        const needsModelCatalog = hasAllowlist || hasStoredOverride || hasExplicitRunOverride;
        let allowedModelKeys = new Set();
        let allowedModelCatalog = [];
        let modelCatalog = null;
        let allowAnyModel = false;
        if (needsModelCatalog) {
            modelCatalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
            const allowed = (0, model_selection_js_1.buildAllowedModelSet)({
                cfg,
                catalog: modelCatalog,
                defaultProvider,
                defaultModel,
                agentId: sessionAgentId,
            });
            allowedModelKeys = allowed.allowedKeys;
            allowedModelCatalog = allowed.allowedCatalog;
            allowAnyModel = allowed.allowAny ?? false;
        }
        if (sessionEntry && sessionStore && sessionKey && hasStoredOverride) {
            const entry = sessionEntry;
            const overrideProvider = sessionEntry.providerOverride?.trim() || defaultProvider;
            const overrideModel = sessionEntry.modelOverride?.trim();
            if (overrideModel) {
                const normalizedOverride = (0, model_selection_js_1.normalizeModelRef)(overrideProvider, overrideModel);
                const key = (0, model_selection_js_1.modelKey)(normalizedOverride.provider, normalizedOverride.model);
                if (!allowAnyModel && !allowedModelKeys.has(key)) {
                    const { updated } = (0, model_overrides_js_1.applyModelOverrideToSessionEntry)({
                        entry,
                        selection: { provider: defaultProvider, model: defaultModel, isDefault: true },
                    });
                    if (updated) {
                        await persistSessionEntry({
                            sessionStore,
                            sessionKey,
                            storePath,
                            entry,
                        });
                    }
                }
            }
        }
        const storedProviderOverride = sessionEntry?.providerOverride?.trim();
        let storedModelOverride = sessionEntry?.modelOverride?.trim();
        if (storedModelOverride) {
            const candidateProvider = storedProviderOverride || defaultProvider;
            const normalizedStored = (0, model_selection_js_1.normalizeModelRef)(candidateProvider, storedModelOverride);
            const key = (0, model_selection_js_1.modelKey)(normalizedStored.provider, normalizedStored.model);
            if (allowAnyModel || allowedModelKeys.has(key)) {
                provider = normalizedStored.provider;
                model = normalizedStored.model;
            }
        }
        let providerForAuthProfileValidation = provider;
        if (hasExplicitRunOverride) {
            const explicitRef = explicitModelOverride
                ? explicitProviderOverride
                    ? (0, model_selection_js_1.normalizeModelRef)(explicitProviderOverride, explicitModelOverride)
                    : (0, model_selection_js_1.parseModelRef)(explicitModelOverride, provider)
                : explicitProviderOverride
                    ? (0, model_selection_js_1.normalizeModelRef)(explicitProviderOverride, model)
                    : null;
            if (!explicitRef) {
                throw new Error("Invalid model override.");
            }
            const explicitKey = (0, model_selection_js_1.modelKey)(explicitRef.provider, explicitRef.model);
            if (!allowAnyModel && !allowedModelKeys.has(explicitKey)) {
                throw new Error(`Model override "${(0, ansi_js_1.sanitizeForLog)(explicitRef.provider)}/${(0, ansi_js_1.sanitizeForLog)(explicitRef.model)}" is not allowed for agent "${sessionAgentId}".`);
            }
            provider = explicitRef.provider;
            model = explicitRef.model;
        }
        if (sessionEntry) {
            const authProfileId = sessionEntry.authProfileOverride;
            if (authProfileId) {
                const entry = sessionEntry;
                const store = (0, store_js_1.ensureAuthProfileStore)();
                const profile = store.profiles[authProfileId];
                if (!profile || profile.provider !== providerForAuthProfileValidation) {
                    if (sessionStore && sessionKey) {
                        await (0, session_override_js_1.clearSessionAuthProfileOverride)({
                            sessionEntry: entry,
                            sessionStore,
                            sessionKey,
                            storePath,
                        });
                    }
                }
            }
        }
        if (!resolvedThinkLevel) {
            let catalogForThinking = modelCatalog ?? allowedModelCatalog;
            if (!catalogForThinking || catalogForThinking.length === 0) {
                modelCatalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg });
                catalogForThinking = modelCatalog;
            }
            resolvedThinkLevel = (0, model_selection_js_1.resolveThinkingDefault)({
                cfg,
                provider,
                model,
                catalog: catalogForThinking,
            });
        }
        if (resolvedThinkLevel === "xhigh" && !(0, thinking_js_1.supportsXHighThinking)(provider, model)) {
            const explicitThink = Boolean(thinkOnce || thinkOverride);
            if (explicitThink) {
                throw new Error(`Thinking level "xhigh" is only supported for ${(0, thinking_js_1.formatXHighModelHint)()}.`);
            }
            resolvedThinkLevel = "high";
            if (sessionEntry && sessionStore && sessionKey && sessionEntry.thinkingLevel === "xhigh") {
                const entry = sessionEntry;
                entry.thinkingLevel = "high";
                entry.updatedAt = Date.now();
                await persistSessionEntry({
                    sessionStore,
                    sessionKey,
                    storePath,
                    entry,
                });
            }
        }
        const { resolveSessionTranscriptFile } = await loadTranscriptResolveRuntime();
        let sessionFile;
        if (sessionStore && sessionKey) {
            const resolvedSessionFile = await resolveSessionTranscriptFile({
                sessionId,
                sessionKey,
                sessionStore,
                storePath,
                sessionEntry,
                agentId: sessionAgentId,
                threadId: opts.threadId,
            });
            sessionFile = resolvedSessionFile.sessionFile;
            sessionEntry = resolvedSessionFile.sessionEntry;
        }
        if (!sessionFile) {
            const resolvedSessionFile = await resolveSessionTranscriptFile({
                sessionId,
                sessionKey: sessionKey ?? sessionId,
                storePath,
                sessionEntry,
                agentId: sessionAgentId,
                threadId: opts.threadId,
            });
            sessionFile = resolvedSessionFile.sessionFile;
            sessionEntry = resolvedSessionFile.sessionEntry;
        }
        const startedAt = Date.now();
        let lifecycleEnded = false;
        const attemptExecutionRuntime = await loadAttemptExecutionRuntime();
        let result;
        let fallbackProvider = provider;
        let fallbackModel = model;
        const MAX_LIVE_SWITCH_RETRIES = 5;
        let liveSwitchRetries = 0;
        for (;;) {
            try {
                const runContext = (0, run_context_js_1.resolveAgentRunContext)(opts);
                const messageChannel = (0, message_channel_js_1.resolveMessageChannel)(runContext.messageChannel, opts.replyChannel ?? opts.channel);
                const spawnedBy = normalizedSpawned.spawnedBy ?? sessionEntry?.spawnedBy;
                const effectiveFallbacksOverride = (0, agent_scope_js_1.resolveEffectiveModelFallbacks)({
                    cfg,
                    agentId: sessionAgentId,
                    hasSessionModelOverride: Boolean(storedModelOverride),
                });
                let fallbackAttemptIndex = 0;
                const fallbackResult = await (0, model_fallback_js_1.runWithModelFallback)({
                    cfg,
                    provider,
                    model,
                    runId,
                    agentDir,
                    fallbacksOverride: effectiveFallbacksOverride,
                    run: async (providerOverride, modelOverride, runOptions) => {
                        const isFallbackRetry = fallbackAttemptIndex > 0;
                        fallbackAttemptIndex += 1;
                        return attemptExecutionRuntime.runAgentAttempt({
                            providerOverride,
                            modelOverride,
                            cfg,
                            sessionEntry,
                            sessionId,
                            sessionKey,
                            sessionAgentId,
                            sessionFile,
                            workspaceDir,
                            body,
                            isFallbackRetry,
                            resolvedThinkLevel,
                            timeoutMs,
                            runId,
                            opts,
                            runContext,
                            spawnedBy,
                            messageChannel,
                            skillsSnapshot,
                            resolvedVerboseLevel,
                            agentDir,
                            authProfileProvider: providerForAuthProfileValidation,
                            sessionStore,
                            storePath,
                            allowTransientCooldownProbe: runOptions?.allowTransientCooldownProbe,
                            sessionHasHistory: !isNewSession || (await attemptExecutionRuntime.sessionFileHasContent(sessionFile)),
                            onAgentEvent: (evt) => {
                                if (evt.stream === "lifecycle" &&
                                    typeof evt.data?.phase === "string" &&
                                    (evt.data.phase === "end" || evt.data.phase === "error")) {
                                    lifecycleEnded = true;
                                }
                            },
                        });
                    },
                });
                result = fallbackResult.result;
                fallbackProvider = fallbackResult.provider;
                fallbackModel = fallbackResult.model;
                if (!lifecycleEnded) {
                    const stopReason = result.meta.stopReason;
                    if (stopReason && stopReason !== "end_turn") {
                        console.error(`[agent] run ${runId} ended with stopReason=${stopReason}`);
                    }
                    (0, agent_events_js_1.emitAgentEvent)({
                        runId,
                        stream: "lifecycle",
                        data: {
                            phase: "end",
                            startedAt,
                            endedAt: Date.now(),
                            aborted: result.meta.aborted ?? false,
                            stopReason,
                        },
                    });
                }
                break;
            }
            catch (err) {
                if (err instanceof live_model_switch_js_1.LiveSessionModelSwitchError) {
                    liveSwitchRetries++;
                    if (liveSwitchRetries > MAX_LIVE_SWITCH_RETRIES) {
                        log.error(`Live session model switch in subagent run ${runId}: exceeded maximum retries (${MAX_LIVE_SWITCH_RETRIES})`);
                        if (!lifecycleEnded) {
                            (0, agent_events_js_1.emitAgentEvent)({
                                runId,
                                stream: "lifecycle",
                                data: {
                                    phase: "error",
                                    startedAt,
                                    endedAt: Date.now(),
                                    error: "Agent run failed",
                                },
                            });
                        }
                        throw new Error(`Exceeded maximum live model switch retries (${MAX_LIVE_SWITCH_RETRIES})`, { cause: err });
                    }
                    const switchRef = (0, model_selection_js_1.normalizeModelRef)(err.provider, err.model);
                    const switchKey = (0, model_selection_js_1.modelKey)(switchRef.provider, switchRef.model);
                    if (!allowAnyModel && !allowedModelKeys.has(switchKey)) {
                        log.info(`Live session model switch in subagent run ${runId}: ` +
                            `rejected ${(0, ansi_js_1.sanitizeForLog)(err.provider)}/${(0, ansi_js_1.sanitizeForLog)(err.model)} (not in allowlist)`);
                        if (!lifecycleEnded) {
                            (0, agent_events_js_1.emitAgentEvent)({
                                runId,
                                stream: "lifecycle",
                                data: {
                                    phase: "error",
                                    startedAt,
                                    endedAt: Date.now(),
                                    error: "Agent run failed",
                                },
                            });
                        }
                        throw new Error(`Live model switch rejected: ${(0, ansi_js_1.sanitizeForLog)(err.provider)}/${(0, ansi_js_1.sanitizeForLog)(err.model)} is not in the agent allowlist`, { cause: err });
                    }
                    const previousProvider = provider;
                    const previousModel = model;
                    provider = err.provider;
                    model = err.model;
                    fallbackProvider = err.provider;
                    fallbackModel = err.model;
                    providerForAuthProfileValidation = err.provider;
                    if (sessionEntry) {
                        sessionEntry = { ...sessionEntry };
                        sessionEntry.authProfileOverride = err.authProfileId;
                        sessionEntry.authProfileOverrideSource = err.authProfileId
                            ? err.authProfileIdSource
                            : undefined;
                        sessionEntry.authProfileOverrideCompactionCount = undefined;
                    }
                    if (storedModelOverride ||
                        err.model !== previousModel ||
                        err.provider !== previousProvider) {
                        storedModelOverride = err.model;
                    }
                    lifecycleEnded = false;
                    log.info(`Live session model switch in subagent run ${runId}: switching to ${(0, ansi_js_1.sanitizeForLog)(err.provider)}/${(0, ansi_js_1.sanitizeForLog)(err.model)}`);
                    continue;
                }
                if (!lifecycleEnded) {
                    (0, agent_events_js_1.emitAgentEvent)({
                        runId,
                        stream: "lifecycle",
                        data: {
                            phase: "error",
                            startedAt,
                            endedAt: Date.now(),
                            error: err instanceof Error ? err.message : "Agent run failed",
                        },
                    });
                }
                throw err;
            }
        }
        // Update token+model fields in the session store.
        if (sessionStore && sessionKey) {
            const { updateSessionStoreAfterAgentRun } = await loadSessionStoreRuntime();
            await updateSessionStoreAfterAgentRun({
                cfg,
                contextTokensOverride: agentCfg?.contextTokens,
                sessionId,
                sessionKey,
                storePath,
                sessionStore,
                defaultProvider: provider,
                defaultModel: model,
                fallbackProvider,
                fallbackModel,
                result,
            });
            sessionEntry = sessionStore[sessionKey] ?? sessionEntry;
        }
        if (result.meta.executionTrace?.runner === "cli") {
            try {
                sessionEntry = await attemptExecutionRuntime.persistCliTurnTranscript({
                    body,
                    result,
                    sessionId,
                    sessionKey: sessionKey ?? sessionId,
                    sessionEntry,
                    sessionStore,
                    storePath,
                    sessionAgentId,
                    threadId: opts.threadId,
                    sessionCwd: workspaceDir,
                });
            }
            catch (error) {
                log.warn(`CLI transcript persistence failed for ${sessionKey ?? sessionId}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        const payloads = result.payloads ?? [];
        const { deliverAgentCommandResult } = await loadDeliveryRuntime();
        return await deliverAgentCommandResult({
            cfg,
            deps: resolvedDeps,
            runtime,
            opts,
            outboundSession,
            sessionEntry,
            result,
            payloads,
        });
    }
    finally {
        (0, agent_events_js_1.clearAgentRunContext)(runId);
    }
}
async function agentCommand(opts, runtime = runtime_js_1.defaultRuntime, deps) {
    return await agentCommandInternal({
        ...opts,
        // agentCommand is the trusted-operator entrypoint used by CLI/local flows.
        // Ingress callers must opt into owner semantics explicitly via
        // agentCommandFromIngress so network-facing paths cannot inherit this default by accident.
        senderIsOwner: opts.senderIsOwner ?? true,
        // Local/CLI callers are trusted by default for per-run model overrides.
        allowModelOverride: opts.allowModelOverride ?? true,
    }, runtime, deps);
}
async function agentCommandFromIngress(opts, runtime = runtime_js_1.defaultRuntime, deps) {
    if (typeof opts.senderIsOwner !== "boolean") {
        // HTTP/WS ingress must declare the trust level explicitly at the boundary.
        // This keeps network-facing callers from silently picking up the local trusted default.
        throw new Error("senderIsOwner must be explicitly set for ingress agent runs.");
    }
    if (typeof opts.allowModelOverride !== "boolean") {
        throw new Error("allowModelOverride must be explicitly set for ingress agent runs.");
    }
    return await agentCommandInternal({
        ...opts,
        senderIsOwner: opts.senderIsOwner,
        allowModelOverride: opts.allowModelOverride,
    }, runtime, deps);
}
exports.__testing = {
    resolveAgentRuntimeConfig: agent_runtime_config_js_1.resolveAgentRuntimeConfig,
    prepareAgentCommandExecution,
};
