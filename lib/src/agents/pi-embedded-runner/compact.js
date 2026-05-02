"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPostCompactionSideEffects = exports.__testing = void 0;
exports.compactEmbeddedPiSessionDirect = compactEmbeddedPiSessionDirect;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const channel_capabilities_js_1 = require("../../config/channel-capabilities.js");
const session_compaction_checkpoints_js_1 = require("../../gateway/session-compaction-checkpoints.js");
const errors_js_1 = require("../../infra/errors.js");
const heartbeat_summary_js_1 = require("../../infra/heartbeat-summary.js");
const machine_name_js_1 = require("../../infra/machine-name.js");
const secure_random_js_1 = require("../../infra/secure-random.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const tts_js_1 = require("../../tts/tts.js");
const utils_js_1 = require("../../utils.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const provider_utils_js_1 = require("../../utils/provider-utils.js");
const agent_paths_js_1 = require("../agent-paths.js");
const agent_scope_js_1 = require("../agent-scope.js");
const bootstrap_files_js_1 = require("../bootstrap-files.js");
const channel_tools_js_1 = require("../channel-tools.js");
const compaction_real_conversation_js_1 = require("../compaction-real-conversation.js");
const context_window_guard_js_1 = require("../context-window-guard.js");
const date_time_js_1 = require("../date-time.js");
const defaults_js_1 = require("../defaults.js");
const docs_path_js_1 = require("../docs-path.js");
const heartbeat_system_prompt_js_1 = require("../heartbeat-system-prompt.js");
const model_auth_js_1 = require("../model-auth.js");
const model_tool_support_js_1 = require("../model-tool-support.js");
const models_config_js_1 = require("../models-config.js");
const owner_display_js_1 = require("../owner-display.js");
const pi_bundle_lsp_runtime_js_1 = require("../pi-bundle-lsp-runtime.js");
const pi_bundle_mcp_tools_js_1 = require("../pi-bundle-mcp-tools.js");
const pi_embedded_helpers_js_1 = require("../pi-embedded-helpers.js");
const pi_embedded_helpers_js_2 = require("../pi-embedded-helpers.js");
const compaction_safeguard_runtime_js_1 = require("../pi-hooks/compaction-safeguard-runtime.js");
const pi_project_settings_js_1 = require("../pi-project-settings.js");
const pi_tools_js_1 = require("../pi-tools.js");
const plugin_text_transforms_js_1 = require("../plugin-text-transforms.js");
const provider_stream_js_1 = require("../provider-stream.js");
const runtime_plugins_js_1 = require("../runtime-plugins.js");
const sandbox_js_1 = require("../sandbox.js");
const session_file_repair_js_1 = require("../session-file-repair.js");
const session_tool_result_guard_wrapper_js_1 = require("../session-tool-result-guard-wrapper.js");
const session_transcript_repair_js_1 = require("../session-transcript-repair.js");
const session_write_lock_js_1 = require("../session-write-lock.js");
const shell_utils_js_1 = require("../shell-utils.js");
const skills_js_1 = require("../skills.js");
const system_prompt_override_js_1 = require("../system-prompt-override.js");
const transcript_policy_js_1 = require("../transcript-policy.js");
const compact_reasons_js_1 = require("./compact-reasons.js");
const compaction_hooks_js_1 = require("./compaction-hooks.js");
const compaction_runtime_context_js_1 = require("./compaction-runtime-context.js");
const compaction_safety_timeout_js_1 = require("./compaction-safety-timeout.js");
const effective_tool_policy_js_1 = require("./effective-tool-policy.js");
const extensions_js_1 = require("./extensions.js");
const extra_params_js_1 = require("./extra-params.js");
const history_js_1 = require("./history.js");
const logger_js_1 = require("./logger.js");
const manual_compaction_boundary_js_1 = require("./manual-compaction-boundary.js");
const message_action_discovery_input_js_1 = require("./message-action-discovery-input.js");
const model_context_tokens_js_1 = require("./model-context-tokens.js");
const model_js_1 = require("./model.js");
const replay_history_js_1 = require("./replay-history.js");
const attempt_thread_helpers_js_1 = require("./run/attempt.thread-helpers.js");
const sandbox_info_js_1 = require("./sandbox-info.js");
const session_manager_cache_js_1 = require("./session-manager-cache.js");
const session_truncation_js_1 = require("./session-truncation.js");
const skills_runtime_js_1 = require("./skills-runtime.js");
const stream_resolution_js_1 = require("./stream-resolution.js");
const system_prompt_js_1 = require("./system-prompt.js");
const tool_name_allowlist_js_1 = require("./tool-name-allowlist.js");
const tool_schema_runtime_js_1 = require("./tool-schema-runtime.js");
const tool_split_js_1 = require("./tool-split.js");
const utils_js_2 = require("./utils.js");
const wait_for_idle_before_flush_js_1 = require("./wait-for-idle-before-flush.js");
function hasRealConversationContent(msg, messages, index) {
    return (0, compaction_real_conversation_js_1.isRealConversationMessage)(msg, messages, index);
}
function createCompactionDiagId() {
    return `cmp-${Date.now().toString(36)}-${(0, secure_random_js_1.generateSecureToken)(4)}`;
}
function prepareCompactionSessionAgent(params) {
    params.session.agent.streamFn = (0, stream_resolution_js_1.resolveEmbeddedAgentStreamFn)({
        currentStreamFn: (0, stream_resolution_js_1.resolveEmbeddedAgentBaseStreamFn)({ session: params.session }),
        providerStreamFn: params.providerStreamFn,
        shouldUseWebSocketTransport: params.shouldUseWebSocketTransport,
        wsApiKey: params.wsApiKey,
        sessionId: params.sessionId,
        signal: params.signal,
        model: params.effectiveModel,
        resolvedApiKey: params.resolvedApiKey,
        authStorage: params.authStorage,
    });
    const providerTextTransforms = (0, provider_runtime_js_1.resolveProviderTextTransforms)({
        provider: params.provider,
        config: params.config,
        workspaceDir: params.effectiveWorkspace,
    });
    if (providerTextTransforms) {
        params.session.agent.streamFn = (0, plugin_text_transforms_js_1.wrapStreamFnTextTransforms)({
            streamFn: params.session.agent.streamFn,
            input: providerTextTransforms.input,
            output: providerTextTransforms.output,
            transformSystemPrompt: false,
        });
    }
    return (0, extra_params_js_1.applyExtraParamsToAgent)(params.session.agent, params.config, params.provider, params.modelId, undefined, params.thinkLevel, params.sessionAgentId, params.effectiveWorkspace, params.effectiveModel, params.agentDir);
}
function resolveCompactionProviderStream(params) {
    return (0, provider_stream_js_1.registerProviderStreamForModel)({
        model: params.effectiveModel,
        cfg: params.config,
        agentDir: params.agentDir,
        workspaceDir: params.effectiveWorkspace,
    });
}
function normalizeObservedTokenCount(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? Math.floor(value)
        : undefined;
}
function getMessageTextChars(msg) {
    const content = msg.content;
    if (typeof content === "string") {
        return content.length;
    }
    if (!Array.isArray(content)) {
        return 0;
    }
    let total = 0;
    for (const block of content) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const text = block.text;
        if (typeof text === "string") {
            total += text.length;
        }
    }
    return total;
}
function resolveMessageToolLabel(msg) {
    const candidate = msg.toolName ??
        msg.name ??
        msg.tool;
    return typeof candidate === "string" && candidate.trim().length > 0 ? candidate : undefined;
}
function summarizeCompactionMessages(messages) {
    let historyTextChars = 0;
    let toolResultChars = 0;
    const contributors = [];
    let estTokens = 0;
    let tokenEstimationFailed = false;
    for (const msg of messages) {
        const role = typeof msg.role === "string" ? msg.role : "unknown";
        const chars = getMessageTextChars(msg);
        historyTextChars += chars;
        if (role === "toolResult") {
            toolResultChars += chars;
        }
        contributors.push({ role, chars, tool: resolveMessageToolLabel(msg) });
        if (!tokenEstimationFailed) {
            try {
                estTokens += (0, pi_coding_agent_1.estimateTokens)(msg);
            }
            catch {
                tokenEstimationFailed = true;
            }
        }
    }
    return {
        messages: messages.length,
        historyTextChars,
        toolResultChars,
        estTokens: tokenEstimationFailed ? undefined : estTokens,
        contributors: contributors.toSorted((a, b) => b.chars - a.chars).slice(0, 3),
    };
}
function containsRealConversationMessages(messages) {
    return messages.some((message, index, allMessages) => hasRealConversationContent(message, allMessages, index));
}
/**
 * Core compaction logic without lane queueing.
 * Use this when already inside a session/global lane to avoid deadlocks.
 */
async function compactEmbeddedPiSessionDirect(params) {
    const startedAt = Date.now();
    const diagId = params.diagId?.trim() || createCompactionDiagId();
    const trigger = params.trigger ?? "manual";
    const attempt = params.attempt ?? 1;
    const maxAttempts = params.maxAttempts ?? 1;
    const runId = params.runId ?? params.sessionId;
    const resolvedWorkspace = (0, utils_js_1.resolveUserPath)(params.workspaceDir);
    (0, runtime_plugins_js_1.ensureRuntimePluginsLoaded)({
        config: params.config,
        workspaceDir: resolvedWorkspace,
        allowGatewaySubagentBinding: params.allowGatewaySubagentBinding,
    });
    const resolvedCompactionTarget = (0, compaction_runtime_context_js_1.resolveEmbeddedCompactionTarget)({
        config: params.config,
        provider: params.provider,
        modelId: params.model,
        authProfileId: params.authProfileId,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const provider = resolvedCompactionTarget.provider ?? defaults_js_1.DEFAULT_PROVIDER;
    const modelId = resolvedCompactionTarget.model ?? defaults_js_1.DEFAULT_MODEL;
    const authProfileId = resolvedCompactionTarget.authProfileId;
    let thinkLevel = params.thinkLevel ?? "off";
    const attemptedThinking = new Set();
    const fail = (reason) => {
        logger_js_1.log.warn(`[compaction-diag] end runId=${runId} sessionKey=${params.sessionKey ?? params.sessionId} ` +
            `diagId=${diagId} trigger=${trigger} provider=${provider}/${modelId} ` +
            `attempt=${attempt} maxAttempts=${maxAttempts} outcome=failed reason=${(0, compact_reasons_js_1.classifyCompactionReason)(reason)} ` +
            `durationMs=${Date.now() - startedAt}`);
        return {
            ok: false,
            compacted: false,
            reason,
        };
    };
    const agentDir = params.agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)();
    await (0, models_config_js_1.ensureOpenClawModelsJson)(params.config, agentDir);
    const { model, error, authStorage, modelRegistry } = await (0, model_js_1.resolveModelAsync)(provider, modelId, agentDir, params.config);
    if (!model) {
        const reason = error ?? `Unknown model: ${provider}/${modelId}`;
        return fail(reason);
    }
    let runtimeModel = model;
    let apiKeyInfo = null;
    let hasRuntimeAuthExchange = false;
    try {
        apiKeyInfo = await (0, model_auth_js_1.getApiKeyForModel)({
            model: runtimeModel,
            cfg: params.config,
            profileId: authProfileId,
            agentDir,
        });
        if (!apiKeyInfo.apiKey) {
            if (apiKeyInfo.mode !== "aws-sdk") {
                throw new Error(`No API key resolved for provider "${runtimeModel.provider}" (auth mode: ${apiKeyInfo.mode}).`);
            }
        }
        else {
            const preparedAuth = await (0, provider_runtime_js_1.prepareProviderRuntimeAuth)({
                provider: runtimeModel.provider,
                config: params.config,
                workspaceDir: resolvedWorkspace,
                env: process.env,
                context: {
                    config: params.config,
                    agentDir,
                    workspaceDir: resolvedWorkspace,
                    env: process.env,
                    provider: runtimeModel.provider,
                    modelId,
                    model: runtimeModel,
                    apiKey: apiKeyInfo.apiKey,
                    authMode: apiKeyInfo.mode,
                    profileId: apiKeyInfo.profileId,
                },
            });
            if (preparedAuth?.baseUrl) {
                runtimeModel = { ...runtimeModel, baseUrl: preparedAuth.baseUrl };
            }
            const runtimeApiKey = preparedAuth?.apiKey ?? apiKeyInfo.apiKey;
            hasRuntimeAuthExchange = Boolean(preparedAuth?.apiKey);
            if (!runtimeApiKey) {
                throw new Error(`Provider "${runtimeModel.provider}" runtime auth returned no apiKey.`);
            }
            authStorage.setRuntimeApiKey(runtimeModel.provider, runtimeApiKey);
        }
    }
    catch (err) {
        const reason = (0, errors_js_1.formatErrorMessage)(err);
        return fail(reason);
    }
    await promises_1.default.mkdir(resolvedWorkspace, { recursive: true });
    const sandboxSessionKey = params.sessionKey?.trim() || params.sessionId;
    const sandbox = await (0, sandbox_js_1.resolveSandboxContext)({
        config: params.config,
        sessionKey: sandboxSessionKey,
        workspaceDir: resolvedWorkspace,
    });
    const effectiveWorkspace = sandbox?.enabled
        ? sandbox.workspaceAccess === "rw"
            ? resolvedWorkspace
            : sandbox.workspaceDir
        : resolvedWorkspace;
    await promises_1.default.mkdir(effectiveWorkspace, { recursive: true });
    await (0, pi_embedded_helpers_js_1.ensureSessionHeader)({
        sessionFile: params.sessionFile,
        sessionId: params.sessionId,
        cwd: effectiveWorkspace,
    });
    const { sessionAgentId: effectiveSkillAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: params.sessionKey,
        config: params.config,
    });
    let restoreSkillEnv;
    let compactionSessionManager = null;
    let checkpointSnapshot = null;
    let checkpointSnapshotRetained = false;
    try {
        const { shouldLoadSkillEntries, skillEntries } = (0, skills_runtime_js_1.resolveEmbeddedRunSkillEntries)({
            workspaceDir: effectiveWorkspace,
            config: params.config,
            agentId: effectiveSkillAgentId,
            skillsSnapshot: params.skillsSnapshot,
        });
        restoreSkillEnv = params.skillsSnapshot
            ? (0, skills_js_1.applySkillEnvOverridesFromSnapshot)({
                snapshot: params.skillsSnapshot,
                config: params.config,
            })
            : (0, skills_js_1.applySkillEnvOverrides)({
                skills: skillEntries ?? [],
                config: params.config,
            });
        const skillsPrompt = (0, skills_js_1.resolveSkillsPromptForRun)({
            skillsSnapshot: params.skillsSnapshot,
            entries: shouldLoadSkillEntries ? skillEntries : undefined,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            agentId: effectiveSkillAgentId,
        });
        const sessionLabel = params.sessionKey ?? params.sessionId;
        const resolvedMessageProvider = params.messageChannel ?? params.messageProvider;
        const { contextFiles } = await (0, bootstrap_files_js_1.resolveBootstrapContextForRun)({
            workspaceDir: effectiveWorkspace,
            config: params.config,
            sessionKey: params.sessionKey,
            sessionId: params.sessionId,
            warn: (0, bootstrap_files_js_1.makeBootstrapWarn)({
                sessionLabel,
                workspaceDir: effectiveWorkspace,
                warn: (message) => logger_js_1.log.warn(message),
            }),
        });
        // Apply contextTokens cap to model so pi-coding-agent's auto-compaction
        // threshold uses the effective limit, not the native context window.
        const runtimeModelWithContext = runtimeModel;
        const ctxInfo = (0, context_window_guard_js_1.resolveContextWindowInfo)({
            cfg: params.config,
            provider,
            modelId,
            modelContextTokens: (0, model_context_tokens_js_1.readPiModelContextTokens)(runtimeModel),
            modelContextWindow: runtimeModelWithContext.contextWindow,
            defaultTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
        });
        const effectiveModel = (0, model_auth_js_1.applyAuthHeaderOverride)((0, model_auth_js_1.applyLocalNoAuthHeaderOverride)(ctxInfo.tokens < (runtimeModelWithContext.contextWindow ?? Infinity)
            ? { ...runtimeModelWithContext, contextWindow: ctxInfo.tokens }
            : runtimeModelWithContext, apiKeyInfo), 
        // Skip header injection when runtime auth exchange produced a
        // different credential — the SDK reads the exchanged token from
        // authStorage automatically.
        hasRuntimeAuthExchange ? null : apiKeyInfo, params.config);
        const runAbortController = new AbortController();
        const toolsRaw = (0, pi_tools_js_1.createOpenClawCodingTools)({
            exec: {
                elevated: params.bashElevated,
            },
            sandbox,
            messageProvider: resolvedMessageProvider,
            agentAccountId: params.agentAccountId,
            sessionKey: sandboxSessionKey,
            sessionId: params.sessionId,
            runId: params.runId,
            groupId: params.groupId,
            groupChannel: params.groupChannel,
            groupSpace: params.groupSpace,
            spawnedBy: params.spawnedBy,
            senderId: params.senderId,
            senderName: params.senderName,
            senderUsername: params.senderUsername,
            senderE164: params.senderE164,
            senderIsOwner: params.senderIsOwner,
            allowGatewaySubagentBinding: params.allowGatewaySubagentBinding,
            agentDir,
            workspaceDir: effectiveWorkspace,
            config: params.config,
            abortSignal: runAbortController.signal,
            modelProvider: model.provider,
            modelId,
            modelCompat: effectiveModel.compat,
            modelApi: model.api,
            modelContextWindowTokens: ctxInfo.tokens,
            modelAuthMode: (0, model_auth_js_1.resolveModelAuthMode)(model.provider, params.config),
        });
        const toolsEnabled = (0, model_tool_support_js_1.supportsModelTools)(runtimeModel);
        const tools = (0, tool_schema_runtime_js_1.normalizeProviderToolSchemas)({
            tools: toolsEnabled ? toolsRaw : [],
            provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId,
            modelApi: model.api,
            model,
        });
        const bundleMcpRuntime = toolsEnabled
            ? await (0, pi_bundle_mcp_tools_js_1.createBundleMcpToolRuntime)({
                workspaceDir: effectiveWorkspace,
                cfg: params.config,
                reservedToolNames: tools.map((tool) => tool.name),
            })
            : undefined;
        const bundleLspRuntime = toolsEnabled
            ? await (0, pi_bundle_lsp_runtime_js_1.createBundleLspToolRuntime)({
                workspaceDir: effectiveWorkspace,
                cfg: params.config,
                reservedToolNames: [
                    ...tools.map((tool) => tool.name),
                    ...(bundleMcpRuntime?.tools.map((tool) => tool.name) ?? []),
                ],
            })
            : undefined;
        const filteredBundledTools = (0, effective_tool_policy_js_1.applyFinalEffectiveToolPolicy)({
            bundledTools: [...(bundleMcpRuntime?.tools ?? []), ...(bundleLspRuntime?.tools ?? [])],
            config: params.config,
            sandboxToolPolicy: sandbox?.tools,
            sessionKey: sandboxSessionKey,
            // Intentionally omit explicit agentId: the core tools just built with
            // createOpenClawCodingTools(...) also omit it, so both paths resolve
            // agentId the same way via resolveAgentIdFromSessionKey(sessionKey).
            // Passing effectiveSkillAgentId here would diverge from the core-tool
            // policy for legacy/non-agent session keys where the two sources fall
            // back to different ids.
            modelProvider: model.provider,
            modelId,
            messageProvider: resolvedMessageProvider,
            agentAccountId: params.agentAccountId,
            groupId: params.groupId,
            groupChannel: params.groupChannel,
            groupSpace: params.groupSpace,
            spawnedBy: params.spawnedBy,
            senderId: params.senderId,
            senderName: params.senderName,
            senderUsername: params.senderUsername,
            senderE164: params.senderE164,
            senderIsOwner: params.senderIsOwner,
            warn: (message) => logger_js_1.log.warn(message),
        });
        const effectiveTools = [...tools, ...filteredBundledTools];
        const allowedToolNames = (0, tool_name_allowlist_js_1.collectAllowedToolNames)({ tools: effectiveTools });
        (0, tool_schema_runtime_js_1.logProviderToolSchemaDiagnostics)({
            tools: effectiveTools,
            provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId,
            modelApi: model.api,
            model,
        });
        const machineName = await (0, machine_name_js_1.getMachineDisplayName)();
        const runtimeChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.messageChannel ?? params.messageProvider);
        let runtimeCapabilities = runtimeChannel
            ? ((0, channel_capabilities_js_1.resolveChannelCapabilities)({
                cfg: params.config,
                channel: runtimeChannel,
                accountId: params.agentAccountId,
            }) ?? [])
            : undefined;
        const promptCapabilities = runtimeChannel && params.config
            ? (0, channel_tools_js_1.resolveChannelMessageToolCapabilities)({
                cfg: params.config,
                channel: runtimeChannel,
                accountId: params.agentAccountId,
            })
            : [];
        if (promptCapabilities.length > 0) {
            runtimeCapabilities ?? (runtimeCapabilities = []);
            const seenCapabilities = new Set(runtimeCapabilities.map((cap) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(cap)).filter(Boolean));
            for (const capability of promptCapabilities) {
                const normalizedCapability = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(capability);
                if (!normalizedCapability || seenCapabilities.has(normalizedCapability)) {
                    continue;
                }
                seenCapabilities.add(normalizedCapability);
                runtimeCapabilities.push(capability);
            }
        }
        const reactionGuidance = runtimeChannel && params.config
            ? (0, channel_tools_js_1.resolveChannelReactionGuidance)({
                cfg: params.config,
                channel: runtimeChannel,
                accountId: params.agentAccountId,
            })
            : undefined;
        const { defaultAgentId, sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
            sessionKey: params.sessionKey,
            config: params.config,
        });
        // Resolve channel-specific message actions for system prompt
        const channelActions = runtimeChannel
            ? (0, channel_tools_js_1.listChannelSupportedActions)((0, message_action_discovery_input_js_1.buildEmbeddedMessageActionDiscoveryInput)({
                cfg: params.config,
                channel: runtimeChannel,
                currentChannelId: params.currentChannelId,
                currentThreadTs: params.currentThreadTs,
                currentMessageId: params.currentMessageId,
                accountId: params.agentAccountId,
                sessionKey: params.sessionKey,
                sessionId: params.sessionId,
                agentId: sessionAgentId,
                senderId: params.senderId,
                senderIsOwner: params.senderIsOwner,
            }))
            : undefined;
        const messageToolHints = runtimeChannel
            ? (0, channel_tools_js_1.resolveChannelMessageToolHints)({
                cfg: params.config,
                channel: runtimeChannel,
                accountId: params.agentAccountId,
            })
            : undefined;
        const runtimeInfo = {
            host: machineName,
            os: `${node_os_1.default.type()} ${node_os_1.default.release()}`,
            arch: node_os_1.default.arch(),
            node: process.version,
            model: `${provider}/${modelId}`,
            shell: (0, shell_utils_js_1.detectRuntimeShell)(),
            channel: runtimeChannel,
            capabilities: runtimeCapabilities,
            channelActions,
        };
        const sandboxInfo = (0, sandbox_info_js_1.buildEmbeddedSandboxInfo)(sandbox, params.bashElevated);
        const reasoningTagHint = (0, provider_utils_js_1.isReasoningTagProvider)(provider, {
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId,
            modelApi: model.api,
            model,
        });
        const userTimezone = (0, date_time_js_1.resolveUserTimezone)(params.config?.agents?.defaults?.userTimezone);
        const userTimeFormat = (0, date_time_js_1.resolveUserTimeFormat)(params.config?.agents?.defaults?.timeFormat);
        const userTime = (0, date_time_js_1.formatUserTime)(new Date(), userTimezone, userTimeFormat);
        const promptMode = (0, session_key_js_1.isSubagentSessionKey)(params.sessionKey) || (0, session_key_js_1.isCronSessionKey)(params.sessionKey)
            ? "minimal"
            : "full";
        const docsPath = await (0, docs_path_js_1.resolveOpenClawDocsPath)({
            workspaceDir: effectiveWorkspace,
            argv1: process.argv[1],
            cwd: effectiveWorkspace,
            moduleUrl: import.meta.url,
        });
        const ttsHint = params.config ? (0, tts_js_1.buildTtsSystemPromptHint)(params.config) : undefined;
        const ownerDisplay = (0, owner_display_js_1.resolveOwnerDisplaySetting)(params.config);
        const promptContribution = (0, provider_runtime_js_1.resolveProviderSystemPromptContribution)({
            provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            context: {
                config: params.config,
                agentDir,
                workspaceDir: effectiveWorkspace,
                provider,
                modelId,
                promptMode,
                runtimeChannel,
                runtimeCapabilities,
                agentId: sessionAgentId,
            },
        });
        const buildSystemPromptOverride = (defaultThinkLevel) => {
            const builtSystemPrompt = (0, system_prompt_override_js_1.resolveSystemPromptOverride)({
                config: params.config,
                agentId: sessionAgentId,
            }) ??
                (0, system_prompt_js_1.buildEmbeddedSystemPrompt)({
                    workspaceDir: effectiveWorkspace,
                    defaultThinkLevel,
                    reasoningLevel: params.reasoningLevel ?? "off",
                    extraSystemPrompt: params.extraSystemPrompt,
                    ownerNumbers: params.ownerNumbers,
                    ownerDisplay: ownerDisplay.ownerDisplay,
                    ownerDisplaySecret: ownerDisplay.ownerDisplaySecret,
                    reasoningTagHint,
                    heartbeatPrompt: (0, heartbeat_system_prompt_js_1.resolveHeartbeatPromptForSystemPrompt)({
                        config: params.config,
                        agentId: sessionAgentId,
                        defaultAgentId,
                    }),
                    skillsPrompt,
                    docsPath: docsPath ?? undefined,
                    ttsHint,
                    promptMode,
                    acpEnabled: params.config?.acp?.enabled !== false,
                    runtimeInfo,
                    reactionGuidance,
                    messageToolHints,
                    sandboxInfo,
                    tools: effectiveTools,
                    modelAliasLines: (0, model_js_1.buildModelAliasLines)(params.config),
                    userTimezone,
                    userTime,
                    userTimeFormat,
                    contextFiles,
                    memoryCitationsMode: params.config?.memory?.citations,
                    promptContribution,
                });
            return (0, system_prompt_js_1.createSystemPromptOverride)((0, provider_runtime_js_1.transformProviderSystemPrompt)({
                provider,
                config: params.config,
                workspaceDir: effectiveWorkspace,
                context: {
                    config: params.config,
                    agentDir,
                    workspaceDir: effectiveWorkspace,
                    provider,
                    modelId,
                    promptMode,
                    runtimeChannel,
                    runtimeCapabilities,
                    agentId: sessionAgentId,
                    systemPrompt: builtSystemPrompt,
                },
            }));
        };
        const compactionTimeoutMs = (0, compaction_safety_timeout_js_1.resolveCompactionTimeoutMs)(params.config);
        const sessionLock = await (0, session_write_lock_js_1.acquireSessionWriteLock)({
            sessionFile: params.sessionFile,
            maxHoldMs: (0, session_write_lock_js_1.resolveSessionLockMaxHoldFromTimeout)({
                timeoutMs: compactionTimeoutMs,
            }),
        });
        try {
            await (0, session_file_repair_js_1.repairSessionFileIfNeeded)({
                sessionFile: params.sessionFile,
                warn: (message) => logger_js_1.log.warn(message),
            });
            await (0, session_manager_cache_js_1.prewarmSessionFile)(params.sessionFile);
            const transcriptPolicy = (0, transcript_policy_js_1.resolveTranscriptPolicy)({
                modelApi: model.api,
                provider,
                modelId,
                config: params.config,
                workspaceDir: effectiveWorkspace,
                env: process.env,
                model,
            });
            const sessionManager = (0, session_tool_result_guard_wrapper_js_1.guardSessionManager)(pi_coding_agent_1.SessionManager.open(params.sessionFile), {
                agentId: sessionAgentId,
                sessionKey: params.sessionKey,
                config: params.config,
                contextWindowTokens: ctxInfo.tokens,
                allowSyntheticToolResults: transcriptPolicy.allowSyntheticToolResults,
                allowedToolNames,
            });
            checkpointSnapshot = (0, session_compaction_checkpoints_js_1.captureCompactionCheckpointSnapshot)({
                sessionManager,
                sessionFile: params.sessionFile,
            });
            compactionSessionManager = sessionManager;
            (0, session_manager_cache_js_1.trackSessionManagerAccess)(params.sessionFile);
            const settingsManager = (0, pi_project_settings_js_1.createPreparedEmbeddedPiSettingsManager)({
                cwd: effectiveWorkspace,
                agentDir,
                cfg: params.config,
                contextTokenBudget: ctxInfo.tokens,
            });
            // Sets compaction/pruning runtime state and returns extension factories
            // that must be passed to the resource loader for the safeguard to be active.
            const extensionFactories = (0, extensions_js_1.buildEmbeddedExtensionFactories)({
                cfg: params.config,
                sessionManager,
                provider,
                modelId,
                model,
            });
            // Only create an explicit resource loader when there are extension factories
            // to register; otherwise let createAgentSession use its built-in default.
            let resourceLoader;
            if (extensionFactories.length > 0) {
                resourceLoader = new pi_coding_agent_1.DefaultResourceLoader({
                    cwd: resolvedWorkspace,
                    agentDir,
                    settingsManager,
                    extensionFactories,
                });
                await resourceLoader.reload();
            }
            const { builtInTools, customTools } = (0, tool_split_js_1.splitSdkTools)({
                tools: effectiveTools,
                sandboxEnabled: !!sandbox?.enabled,
            });
            const providerStreamFn = resolveCompactionProviderStream({
                effectiveModel,
                config: params.config,
                agentDir,
                effectiveWorkspace,
            });
            const shouldUseWebSocketTransport = (0, attempt_thread_helpers_js_1.shouldUseOpenAIWebSocketTransport)({
                provider,
                modelApi: effectiveModel.api,
            });
            const wsApiKey = shouldUseWebSocketTransport
                ? await (0, stream_resolution_js_1.resolveEmbeddedAgentApiKey)({
                    provider,
                    resolvedApiKey: hasRuntimeAuthExchange ? undefined : apiKeyInfo?.apiKey,
                    authStorage,
                })
                : undefined;
            if (shouldUseWebSocketTransport && !wsApiKey) {
                logger_js_1.log.warn(`[ws-stream] no API key for provider=${provider}; keeping compaction HTTP transport`);
            }
            while (true) {
                // Rebuild the compaction session on retry so provider wrappers, payload
                // shaping, and the embedded system prompt all reflect the fallback level.
                attemptedThinking.add(thinkLevel);
                let session;
                try {
                    const createdSession = await (0, pi_coding_agent_1.createAgentSession)({
                        cwd: effectiveWorkspace,
                        agentDir,
                        authStorage,
                        modelRegistry,
                        model: effectiveModel,
                        thinkingLevel: (0, utils_js_2.mapThinkingLevel)(thinkLevel),
                        tools: builtInTools,
                        customTools,
                        sessionManager,
                        settingsManager,
                        resourceLoader,
                    });
                    session = createdSession.session;
                    (0, system_prompt_js_1.applySystemPromptOverrideToSession)(session, buildSystemPromptOverride(thinkLevel)());
                    // Compaction builds the same embedded system prompt, so it must flow
                    // through the same transport/payload shaping stack as normal turns.
                    prepareCompactionSessionAgent({
                        session,
                        providerStreamFn,
                        shouldUseWebSocketTransport,
                        wsApiKey,
                        sessionId: params.sessionId,
                        signal: runAbortController.signal,
                        effectiveModel,
                        resolvedApiKey: hasRuntimeAuthExchange ? undefined : apiKeyInfo?.apiKey,
                        authStorage,
                        config: params.config,
                        provider,
                        modelId,
                        thinkLevel,
                        sessionAgentId,
                        effectiveWorkspace,
                        agentDir,
                    });
                    const prior = await (0, replay_history_js_1.sanitizeSessionHistory)({
                        messages: session.messages,
                        modelApi: model.api,
                        modelId,
                        provider,
                        allowedToolNames,
                        config: params.config,
                        workspaceDir: effectiveWorkspace,
                        env: process.env,
                        model,
                        sessionManager,
                        sessionId: params.sessionId,
                        policy: transcriptPolicy,
                    });
                    const validated = await (0, replay_history_js_1.validateReplayTurns)({
                        messages: prior,
                        modelApi: model.api,
                        modelId,
                        provider,
                        config: params.config,
                        workspaceDir: effectiveWorkspace,
                        env: process.env,
                        model,
                        sessionId: params.sessionId,
                        policy: transcriptPolicy,
                    });
                    // Apply validated transcript to the live session even when no history limit is configured,
                    // so compaction and hook metrics are based on the same message set.
                    session.agent.state.messages = validated;
                    // "Original" compaction metrics should describe the validated transcript that enters
                    // limiting/compaction, not the raw on-disk session snapshot.
                    const originalMessages = session.messages.slice();
                    const truncated = (0, history_js_1.limitHistoryTurns)(session.messages, (0, history_js_1.getDmHistoryLimitFromSessionKey)(params.sessionKey, params.config));
                    // Re-run tool_use/tool_result pairing repair after truncation, since
                    // limitHistoryTurns can orphan tool_result blocks by removing the
                    // assistant message that contained the matching tool_use.
                    const limited = transcriptPolicy.repairToolUseResultPairing
                        ? (0, session_transcript_repair_js_1.sanitizeToolUseResultPairing)(truncated, {
                            erroredAssistantResultPolicy: "drop",
                        })
                        : truncated;
                    if (limited.length > 0) {
                        session.agent.state.messages = limited;
                    }
                    const hookRunner = (0, compaction_hooks_js_1.asCompactionHookRunner)((0, hook_runner_global_js_1.getGlobalHookRunner)());
                    const observedTokenCount = normalizeObservedTokenCount(params.currentTokenCount);
                    const beforeHookMetrics = (0, compaction_hooks_js_1.buildBeforeCompactionHookMetrics)({
                        originalMessages,
                        currentMessages: session.messages,
                        observedTokenCount,
                        estimateTokensFn: pi_coding_agent_1.estimateTokens,
                    });
                    const { hookSessionKey, missingSessionKey } = await (0, compaction_hooks_js_1.runBeforeCompactionHooks)({
                        hookRunner,
                        sessionId: params.sessionId,
                        sessionKey: params.sessionKey,
                        sessionAgentId,
                        workspaceDir: effectiveWorkspace,
                        messageProvider: resolvedMessageProvider,
                        metrics: beforeHookMetrics,
                    });
                    const { messageCountOriginal } = beforeHookMetrics;
                    const diagEnabled = logger_js_1.log.isEnabled("debug");
                    const preMetrics = diagEnabled
                        ? summarizeCompactionMessages(session.messages)
                        : undefined;
                    if (diagEnabled && preMetrics) {
                        logger_js_1.log.debug(`[compaction-diag] start runId=${runId} sessionKey=${params.sessionKey ?? params.sessionId} ` +
                            `diagId=${diagId} trigger=${trigger} provider=${provider}/${modelId} ` +
                            `attempt=${attempt} maxAttempts=${maxAttempts} ` +
                            `pre.messages=${preMetrics.messages} pre.historyTextChars=${preMetrics.historyTextChars} ` +
                            `pre.toolResultChars=${preMetrics.toolResultChars} pre.estTokens=${preMetrics.estTokens ?? "unknown"}`);
                        logger_js_1.log.debug(`[compaction-diag] contributors diagId=${diagId} top=${JSON.stringify(preMetrics.contributors)}`);
                    }
                    if (!containsRealConversationMessages(session.messages)) {
                        logger_js_1.log.info(`[compaction] skipping — no real conversation messages (sessionKey=${params.sessionKey ?? params.sessionId})`);
                        return {
                            ok: true,
                            compacted: false,
                            reason: "no real conversation messages",
                        };
                    }
                    const compactStartedAt = Date.now();
                    // Measure compactedCount from the original pre-limiting transcript so compaction
                    // lifecycle metrics represent total reduction through the compaction pipeline.
                    const messageCountCompactionInput = messageCountOriginal;
                    // Estimate full session tokens BEFORE compaction (including system prompt,
                    // bootstrap context, workspace files, and all history). This is needed for
                    // a correct sanity check — result.tokensBefore only covers the summarizable
                    // history subset, not the full session.
                    let fullSessionTokensBefore = 0;
                    try {
                        fullSessionTokensBefore = limited.reduce((sum, msg) => sum + (0, pi_coding_agent_1.estimateTokens)(msg), 0);
                    }
                    catch {
                        // If token estimation throws on a malformed message, fall back to 0 so
                        // the sanity check below becomes a no-op instead of crashing compaction.
                    }
                    const activeSession = session;
                    const result = await (0, compaction_safety_timeout_js_1.compactWithSafetyTimeout)(() => {
                        (0, compaction_safeguard_runtime_js_1.setCompactionSafeguardCancelReason)(compactionSessionManager, undefined);
                        return activeSession.compact(params.customInstructions);
                    }, compactionTimeoutMs, {
                        abortSignal: params.abortSignal,
                        onCancel: () => {
                            activeSession.abortCompaction();
                        },
                    });
                    await (0, compaction_hooks_js_1.runPostCompactionSideEffects)({
                        config: params.config,
                        sessionKey: params.sessionKey,
                        sessionFile: params.sessionFile,
                    });
                    let effectiveFirstKeptEntryId = result.firstKeptEntryId;
                    let postCompactionLeafId = typeof sessionManager.getLeafId === "function"
                        ? (sessionManager.getLeafId() ?? undefined)
                        : undefined;
                    if (params.trigger === "manual") {
                        try {
                            const hardenedBoundary = await (0, manual_compaction_boundary_js_1.hardenManualCompactionBoundary)({
                                sessionFile: params.sessionFile,
                            });
                            if (hardenedBoundary.applied) {
                                effectiveFirstKeptEntryId =
                                    hardenedBoundary.firstKeptEntryId ?? effectiveFirstKeptEntryId;
                                postCompactionLeafId = hardenedBoundary.leafId ?? postCompactionLeafId;
                                session.agent.state.messages = hardenedBoundary.messages;
                            }
                        }
                        catch (err) {
                            logger_js_1.log.warn("[compaction] failed to harden manual compaction boundary", {
                                errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                            });
                        }
                    }
                    // Estimate tokens after compaction by summing token estimates for remaining messages
                    const tokensAfter = (0, compaction_hooks_js_1.estimateTokensAfterCompaction)({
                        messagesAfter: session.messages,
                        observedTokenCount,
                        fullSessionTokensBefore,
                        estimateTokensFn: pi_coding_agent_1.estimateTokens,
                    });
                    const messageCountAfter = session.messages.length;
                    const compactedCount = Math.max(0, messageCountCompactionInput - messageCountAfter);
                    if (params.config && params.sessionKey && checkpointSnapshot) {
                        try {
                            const storedCheckpoint = await (0, session_compaction_checkpoints_js_1.persistSessionCompactionCheckpoint)({
                                cfg: params.config,
                                sessionKey: params.sessionKey,
                                sessionId: params.sessionId,
                                reason: (0, session_compaction_checkpoints_js_1.resolveSessionCompactionCheckpointReason)({
                                    trigger: params.trigger,
                                }),
                                snapshot: checkpointSnapshot,
                                summary: result.summary,
                                firstKeptEntryId: effectiveFirstKeptEntryId,
                                tokensBefore: observedTokenCount ?? result.tokensBefore,
                                tokensAfter,
                                postSessionFile: params.sessionFile,
                                postLeafId: postCompactionLeafId,
                                postEntryId: postCompactionLeafId,
                                createdAt: compactStartedAt,
                            });
                            checkpointSnapshotRetained = storedCheckpoint !== null;
                        }
                        catch (err) {
                            logger_js_1.log.warn("failed to persist compaction checkpoint", {
                                errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                            });
                        }
                    }
                    const postMetrics = diagEnabled
                        ? summarizeCompactionMessages(session.messages)
                        : undefined;
                    if (diagEnabled && preMetrics && postMetrics) {
                        logger_js_1.log.debug(`[compaction-diag] end runId=${runId} sessionKey=${params.sessionKey ?? params.sessionId} ` +
                            `diagId=${diagId} trigger=${trigger} provider=${provider}/${modelId} ` +
                            `attempt=${attempt} maxAttempts=${maxAttempts} outcome=compacted reason=none ` +
                            `durationMs=${Date.now() - compactStartedAt} retrying=false ` +
                            `post.messages=${postMetrics.messages} post.historyTextChars=${postMetrics.historyTextChars} ` +
                            `post.toolResultChars=${postMetrics.toolResultChars} post.estTokens=${postMetrics.estTokens ?? "unknown"} ` +
                            `delta.messages=${postMetrics.messages - preMetrics.messages} ` +
                            `delta.historyTextChars=${postMetrics.historyTextChars - preMetrics.historyTextChars} ` +
                            `delta.toolResultChars=${postMetrics.toolResultChars - preMetrics.toolResultChars} ` +
                            `delta.estTokens=${typeof preMetrics.estTokens === "number" && typeof postMetrics.estTokens === "number" ? postMetrics.estTokens - preMetrics.estTokens : "unknown"}`);
                    }
                    await (0, compaction_hooks_js_1.runAfterCompactionHooks)({
                        hookRunner,
                        sessionId: params.sessionId,
                        sessionAgentId,
                        hookSessionKey,
                        missingSessionKey,
                        workspaceDir: effectiveWorkspace,
                        messageProvider: resolvedMessageProvider,
                        messageCountAfter,
                        tokensAfter,
                        compactedCount,
                        sessionFile: params.sessionFile,
                        summaryLength: typeof result.summary === "string" ? result.summary.length : undefined,
                        tokensBefore: result.tokensBefore,
                        firstKeptEntryId: effectiveFirstKeptEntryId,
                    });
                    // Truncate session file to remove compacted entries (#39953)
                    if (params.config?.agents?.defaults?.compaction?.truncateAfterCompaction) {
                        try {
                            const heartbeatSummary = (0, heartbeat_summary_js_1.resolveHeartbeatSummaryForAgent)(params.config, sessionAgentId);
                            const truncResult = await (0, session_truncation_js_1.truncateSessionAfterCompaction)({
                                sessionFile: params.sessionFile,
                                ackMaxChars: heartbeatSummary.ackMaxChars,
                                heartbeatPrompt: heartbeatSummary.prompt,
                            });
                            if (truncResult.truncated) {
                                logger_js_1.log.info(`[compaction] post-compaction truncation removed ${truncResult.entriesRemoved} entries ` +
                                    `(sessionKey=${params.sessionKey ?? params.sessionId})`);
                            }
                        }
                        catch (err) {
                            logger_js_1.log.warn("[compaction] post-compaction truncation failed", {
                                errorMessage: (0, errors_js_1.formatErrorMessage)(err),
                                errorStack: err instanceof Error ? err.stack : undefined,
                            });
                        }
                    }
                    return {
                        ok: true,
                        compacted: true,
                        result: {
                            summary: result.summary,
                            firstKeptEntryId: effectiveFirstKeptEntryId,
                            tokensBefore: observedTokenCount ?? result.tokensBefore,
                            tokensAfter,
                            details: result.details,
                        },
                    };
                }
                catch (err) {
                    const fallbackThinking = (0, pi_embedded_helpers_js_2.pickFallbackThinkingLevel)({
                        message: (0, errors_js_1.formatErrorMessage)(err),
                        attempted: attemptedThinking,
                    });
                    if (fallbackThinking) {
                        // Near-term provider fix: when compaction hits a reasoning-mandatory
                        // endpoint with `off`, retry once with `minimal` instead of surfacing
                        // a user-visible failure.
                        logger_js_1.log.warn(`[compaction] request rejected for ${provider}/${modelId}; retrying with ${fallbackThinking}`);
                        thinkLevel = fallbackThinking;
                        continue;
                    }
                    throw err;
                }
                finally {
                    try {
                        await (0, wait_for_idle_before_flush_js_1.flushPendingToolResultsAfterIdle)({
                            agent: session?.agent,
                            sessionManager,
                            clearPendingOnTimeout: true,
                        });
                    }
                    catch {
                        /* best-effort */
                    }
                    try {
                        session?.dispose();
                    }
                    catch {
                        /* best-effort */
                    }
                }
            }
        }
        finally {
            try {
                await bundleMcpRuntime?.dispose();
            }
            catch {
                /* best-effort */
            }
            try {
                await bundleLspRuntime?.dispose();
            }
            catch {
                /* best-effort */
            }
            await sessionLock.release();
        }
    }
    catch (err) {
        const reason = (0, compact_reasons_js_1.resolveCompactionFailureReason)({
            reason: (0, errors_js_1.formatErrorMessage)(err),
            safeguardCancelReason: (0, compaction_safeguard_runtime_js_1.consumeCompactionSafeguardCancelReason)(compactionSessionManager),
        });
        return fail(reason);
    }
    finally {
        if (!checkpointSnapshotRetained) {
            await (0, session_compaction_checkpoints_js_1.cleanupCompactionCheckpointSnapshot)(checkpointSnapshot);
        }
        restoreSkillEnv?.();
    }
}
exports.__testing = {
    hasRealConversationContent,
    hasMeaningfulConversationContent: compaction_real_conversation_js_1.hasMeaningfulConversationContent,
    containsRealConversationMessages,
    estimateTokensAfterCompaction: compaction_hooks_js_1.estimateTokensAfterCompaction,
    buildBeforeCompactionHookMetrics: compaction_hooks_js_1.buildBeforeCompactionHookMetrics,
    hardenManualCompactionBoundary: manual_compaction_boundary_js_1.hardenManualCompactionBoundary,
    resolveCompactionProviderStream,
    prepareCompactionSessionAgent,
    runBeforeCompactionHooks: compaction_hooks_js_1.runBeforeCompactionHooks,
    runAfterCompactionHooks: compaction_hooks_js_1.runAfterCompactionHooks,
    runPostCompactionSideEffects: compaction_hooks_js_1.runPostCompactionSideEffects,
};
var compaction_hooks_js_2 = require("./compaction-hooks.js");
Object.defineProperty(exports, "runPostCompactionSideEffects", { enumerable: true, get: function () { return compaction_hooks_js_2.runPostCompactionSideEffects; } });
