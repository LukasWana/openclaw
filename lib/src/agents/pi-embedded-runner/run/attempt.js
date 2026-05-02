"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEmbeddedAgentStreamFn = exports.resolveEmbeddedAgentBaseStreamFn = exports.resetEmbeddedAgentBaseStreamFnCacheForTest = exports.wrapStreamFnTrimToolCallNames = exports.wrapStreamFnSanitizeMalformedToolCalls = exports.wrapStreamFnRepairMalformedToolCallArguments = exports.decodeHtmlEntitiesInObject = exports.wrapOllamaCompatNumCtx = exports.shouldInjectOllamaCompatNumCtx = exports.resolveOllamaCompatNumCtxEnabled = exports.isOllamaCompatProvider = exports.stripSessionsYieldArtifacts = exports.queueSessionsYieldInterruptMessage = exports.persistSessionsYieldContextMessage = exports.buildSessionsYieldContextMessage = exports.shouldInjectHeartbeatPrompt = exports.shouldWarnOnOrphanedUserRepair = exports.resolvePromptModeForSession = exports.resolvePromptBuildHookResult = exports.resolveAttemptPrependSystemContext = exports.resolveAttemptFsWorkspaceOnly = exports.prependSystemPromptAddition = exports.mergeOrphanedTrailingUserPrompt = exports.buildAfterTurnRuntimeContextFromUsage = exports.buildAfterTurnRuntimeContext = exports.resolveAttemptSpawnWorkspaceDir = exports.composeSystemPromptWithHookContext = exports.appendAttemptCacheTtlIfNeeded = exports.shouldStripBootstrapFromEmbeddedContext = exports.buildContextEnginePromptCacheInfo = void 0;
exports.resolveUnknownToolGuardThreshold = resolveUnknownToolGuardThreshold;
exports.isPrimaryBootstrapRun = isPrimaryBootstrapRun;
exports.remapInjectedContextFilesToWorkspace = remapInjectedContextFilesToWorkspace;
exports.runEmbeddedAttempt = runEmbeddedAttempt;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const heartbeat_filter_js_1 = require("../../../auto-reply/heartbeat-filter.js");
const channel_capabilities_js_1 = require("../../../config/channel-capabilities.js");
const errors_js_1 = require("../../../infra/errors.js");
const heartbeat_summary_js_1 = require("../../../infra/heartbeat-summary.js");
const machine_name_js_1 = require("../../../infra/machine-name.js");
const constants_js_1 = require("../../../media/constants.js");
const hook_runner_global_js_1 = require("../../../plugins/hook-runner-global.js");
const provider_model_compat_js_1 = require("../../../plugins/provider-model-compat.js");
const provider_runtime_js_1 = require("../../../plugins/provider-runtime.js");
const tools_js_1 = require("../../../plugins/tools.js");
const session_key_js_1 = require("../../../routing/session-key.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const string_coerce_js_2 = require("../../../shared/string-coerce.js");
const tts_js_1 = require("../../../tts/tts.js");
const utils_js_1 = require("../../../utils.js");
const message_channel_js_1 = require("../../../utils/message-channel.js");
const provider_utils_js_1 = require("../../../utils/provider-utils.js");
const agent_paths_js_1 = require("../../agent-paths.js");
const agent_scope_js_1 = require("../../agent-scope.js");
const anthropic_payload_log_js_1 = require("../../anthropic-payload-log.js");
const bootstrap_budget_js_1 = require("../../bootstrap-budget.js");
const bootstrap_files_js_1 = require("../../bootstrap-files.js");
const cache_trace_js_1 = require("../../cache-trace.js");
const channel_tools_js_1 = require("../../channel-tools.js");
const defaults_js_1 = require("../../defaults.js");
const docs_path_js_1 = require("../../docs-path.js");
const failover_error_js_1 = require("../../failover-error.js");
const heartbeat_system_prompt_js_1 = require("../../heartbeat-system-prompt.js");
const image_sanitization_js_1 = require("../../image-sanitization.js");
const model_alias_lines_js_1 = require("../../model-alias-lines.js");
const model_auth_js_1 = require("../../model-auth.js");
const model_selection_js_1 = require("../../model-selection.js");
const model_tool_support_js_1 = require("../../model-tool-support.js");
const openai_ws_stream_js_1 = require("../../openai-ws-stream.js");
const owner_display_js_1 = require("../../owner-display.js");
const pi_bundle_lsp_runtime_js_1 = require("../../pi-bundle-lsp-runtime.js");
const pi_bundle_mcp_tools_js_1 = require("../../pi-bundle-mcp-tools.js");
const pi_embedded_helpers_js_1 = require("../../pi-embedded-helpers.js");
const pi_embedded_subscribe_js_1 = require("../../pi-embedded-subscribe.js");
const pi_project_settings_js_1 = require("../../pi-project-settings.js");
const pi_settings_js_1 = require("../../pi-settings.js");
const pi_tool_definition_adapter_js_1 = require("../../pi-tool-definition-adapter.js");
const pi_tools_js_1 = require("../../pi-tools.js");
const plugin_text_transforms_js_1 = require("../../plugin-text-transforms.js");
const provider_attribution_js_1 = require("../../provider-attribution.js");
const provider_stream_js_1 = require("../../provider-stream.js");
const sandbox_js_1 = require("../../sandbox.js");
const runtime_status_js_1 = require("../../sandbox/runtime-status.js");
const session_file_repair_js_1 = require("../../session-file-repair.js");
const session_tool_result_guard_wrapper_js_1 = require("../../session-tool-result-guard-wrapper.js");
const session_transcript_repair_js_1 = require("../../session-transcript-repair.js");
const session_write_lock_js_1 = require("../../session-write-lock.js");
const shell_utils_js_1 = require("../../shell-utils.js");
const skills_js_1 = require("../../skills.js");
const system_prompt_override_js_1 = require("../../system-prompt-override.js");
const system_prompt_params_js_1 = require("../../system-prompt-params.js");
const system_prompt_report_js_1 = require("../../system-prompt-report.js");
const timeout_js_1 = require("../../timeout.js");
const tool_loop_detection_js_1 = require("../../tool-loop-detection.js");
const transcript_policy_js_1 = require("../../transcript-policy.js");
const usage_js_1 = require("../../usage.js");
const workspace_js_1 = require("../../workspace.js");
const abort_js_1 = require("../abort.js");
const cache_ttl_js_1 = require("../cache-ttl.js");
const compaction_safety_timeout_js_1 = require("../compaction-safety-timeout.js");
const context_engine_maintenance_js_1 = require("../context-engine-maintenance.js");
const effective_tool_policy_js_1 = require("../effective-tool-policy.js");
const extensions_js_1 = require("../extensions.js");
const extra_params_js_1 = require("../extra-params.js");
const google_prompt_cache_js_1 = require("../google-prompt-cache.js");
const history_js_1 = require("../history.js");
const logger_js_1 = require("../logger.js");
const message_action_discovery_input_js_1 = require("../message-action-discovery-input.js");
const prompt_cache_observability_js_1 = require("../prompt-cache-observability.js");
const prompt_cache_retention_js_1 = require("../prompt-cache-retention.js");
const replay_history_js_1 = require("../replay-history.js");
const replay_state_js_1 = require("../replay-state.js");
const runs_js_1 = require("../runs.js");
const sandbox_info_js_1 = require("../sandbox-info.js");
const session_manager_cache_js_1 = require("../session-manager-cache.js");
const session_manager_init_js_1 = require("../session-manager-init.js");
const skills_runtime_js_1 = require("../skills-runtime.js");
const stream_resolution_js_1 = require("../stream-resolution.js");
Object.defineProperty(exports, "resetEmbeddedAgentBaseStreamFnCacheForTest", { enumerable: true, get: function () { return stream_resolution_js_1.resetEmbeddedAgentBaseStreamFnCacheForTest; } });
Object.defineProperty(exports, "resolveEmbeddedAgentBaseStreamFn", { enumerable: true, get: function () { return stream_resolution_js_1.resolveEmbeddedAgentBaseStreamFn; } });
Object.defineProperty(exports, "resolveEmbeddedAgentStreamFn", { enumerable: true, get: function () { return stream_resolution_js_1.resolveEmbeddedAgentStreamFn; } });
const system_prompt_js_1 = require("../system-prompt.js");
const thinking_js_1 = require("../thinking.js");
const tool_name_allowlist_js_1 = require("../tool-name-allowlist.js");
const tool_result_context_guard_js_1 = require("../tool-result-context-guard.js");
const tool_result_truncation_js_1 = require("../tool-result-truncation.js");
const tool_schema_runtime_js_1 = require("../tool-schema-runtime.js");
const tool_split_js_1 = require("../tool-split.js");
const utils_js_2 = require("../utils.js");
const wait_for_idle_before_flush_js_1 = require("../wait-for-idle-before-flush.js");
var attempt_context_engine_helpers_js_1 = require("./attempt.context-engine-helpers.js");
Object.defineProperty(exports, "buildContextEnginePromptCacheInfo", { enumerable: true, get: function () { return attempt_context_engine_helpers_js_1.buildContextEnginePromptCacheInfo; } });
const attempt_bootstrap_routing_js_1 = require("./attempt-bootstrap-routing.js");
var attempt_bootstrap_routing_js_2 = require("./attempt-bootstrap-routing.js");
Object.defineProperty(exports, "shouldStripBootstrapFromEmbeddedContext", { enumerable: true, get: function () { return attempt_bootstrap_routing_js_2.shouldStripBootstrapFromEmbeddedContext; } });
const attempt_http_runtime_js_1 = require("./attempt-http-runtime.js");
const attempt_context_engine_helpers_js_2 = require("./attempt.context-engine-helpers.js");
const attempt_prompt_helpers_js_1 = require("./attempt.prompt-helpers.js");
const attempt_sessions_yield_js_1 = require("./attempt.sessions-yield.js");
const attempt_stop_reason_recovery_js_1 = require("./attempt.stop-reason-recovery.js");
const attempt_subscription_cleanup_js_1 = require("./attempt.subscription-cleanup.js");
const attempt_thread_helpers_js_1 = require("./attempt.thread-helpers.js");
const attempt_tool_call_argument_repair_js_1 = require("./attempt.tool-call-argument-repair.js");
const attempt_tool_call_normalization_js_1 = require("./attempt.tool-call-normalization.js");
const attempt_tool_run_context_js_1 = require("./attempt.tool-run-context.js");
const compaction_retry_aggregate_timeout_js_1 = require("./compaction-retry-aggregate-timeout.js");
const compaction_timeout_js_1 = require("./compaction-timeout.js");
const history_image_prune_js_1 = require("./history-image-prune.js");
const images_js_1 = require("./images.js");
const incomplete_turn_js_1 = require("./incomplete-turn.js");
const llm_idle_timeout_js_1 = require("./llm-idle-timeout.js");
const preemptive_compaction_js_1 = require("./preemptive-compaction.js");
var attempt_thread_helpers_js_2 = require("./attempt.thread-helpers.js");
Object.defineProperty(exports, "appendAttemptCacheTtlIfNeeded", { enumerable: true, get: function () { return attempt_thread_helpers_js_2.appendAttemptCacheTtlIfNeeded; } });
Object.defineProperty(exports, "composeSystemPromptWithHookContext", { enumerable: true, get: function () { return attempt_thread_helpers_js_2.composeSystemPromptWithHookContext; } });
Object.defineProperty(exports, "resolveAttemptSpawnWorkspaceDir", { enumerable: true, get: function () { return attempt_thread_helpers_js_2.resolveAttemptSpawnWorkspaceDir; } });
var attempt_prompt_helpers_js_2 = require("./attempt.prompt-helpers.js");
Object.defineProperty(exports, "buildAfterTurnRuntimeContext", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.buildAfterTurnRuntimeContext; } });
Object.defineProperty(exports, "buildAfterTurnRuntimeContextFromUsage", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.buildAfterTurnRuntimeContextFromUsage; } });
Object.defineProperty(exports, "mergeOrphanedTrailingUserPrompt", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.mergeOrphanedTrailingUserPrompt; } });
Object.defineProperty(exports, "prependSystemPromptAddition", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.prependSystemPromptAddition; } });
Object.defineProperty(exports, "resolveAttemptFsWorkspaceOnly", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.resolveAttemptFsWorkspaceOnly; } });
Object.defineProperty(exports, "resolveAttemptPrependSystemContext", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.resolveAttemptPrependSystemContext; } });
Object.defineProperty(exports, "resolvePromptBuildHookResult", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.resolvePromptBuildHookResult; } });
Object.defineProperty(exports, "resolvePromptModeForSession", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.resolvePromptModeForSession; } });
Object.defineProperty(exports, "shouldWarnOnOrphanedUserRepair", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.shouldWarnOnOrphanedUserRepair; } });
Object.defineProperty(exports, "shouldInjectHeartbeatPrompt", { enumerable: true, get: function () { return attempt_prompt_helpers_js_2.shouldInjectHeartbeatPrompt; } });
var attempt_sessions_yield_js_2 = require("./attempt.sessions-yield.js");
Object.defineProperty(exports, "buildSessionsYieldContextMessage", { enumerable: true, get: function () { return attempt_sessions_yield_js_2.buildSessionsYieldContextMessage; } });
Object.defineProperty(exports, "persistSessionsYieldContextMessage", { enumerable: true, get: function () { return attempt_sessions_yield_js_2.persistSessionsYieldContextMessage; } });
Object.defineProperty(exports, "queueSessionsYieldInterruptMessage", { enumerable: true, get: function () { return attempt_sessions_yield_js_2.queueSessionsYieldInterruptMessage; } });
Object.defineProperty(exports, "stripSessionsYieldArtifacts", { enumerable: true, get: function () { return attempt_sessions_yield_js_2.stripSessionsYieldArtifacts; } });
var ollama_runtime_js_1 = require("../../../plugin-sdk/ollama-runtime.js");
Object.defineProperty(exports, "isOllamaCompatProvider", { enumerable: true, get: function () { return ollama_runtime_js_1.isOllamaCompatProvider; } });
Object.defineProperty(exports, "resolveOllamaCompatNumCtxEnabled", { enumerable: true, get: function () { return ollama_runtime_js_1.resolveOllamaCompatNumCtxEnabled; } });
Object.defineProperty(exports, "shouldInjectOllamaCompatNumCtx", { enumerable: true, get: function () { return ollama_runtime_js_1.shouldInjectOllamaCompatNumCtx; } });
Object.defineProperty(exports, "wrapOllamaCompatNumCtx", { enumerable: true, get: function () { return ollama_runtime_js_1.wrapOllamaCompatNumCtx; } });
var attempt_tool_call_argument_repair_js_2 = require("./attempt.tool-call-argument-repair.js");
Object.defineProperty(exports, "decodeHtmlEntitiesInObject", { enumerable: true, get: function () { return attempt_tool_call_argument_repair_js_2.decodeHtmlEntitiesInObject; } });
Object.defineProperty(exports, "wrapStreamFnRepairMalformedToolCallArguments", { enumerable: true, get: function () { return attempt_tool_call_argument_repair_js_2.wrapStreamFnRepairMalformedToolCallArguments; } });
var attempt_tool_call_normalization_js_2 = require("./attempt.tool-call-normalization.js");
Object.defineProperty(exports, "wrapStreamFnSanitizeMalformedToolCalls", { enumerable: true, get: function () { return attempt_tool_call_normalization_js_2.wrapStreamFnSanitizeMalformedToolCalls; } });
Object.defineProperty(exports, "wrapStreamFnTrimToolCallNames", { enumerable: true, get: function () { return attempt_tool_call_normalization_js_2.wrapStreamFnTrimToolCallNames; } });
const MAX_BTW_SNAPSHOT_MESSAGES = 100;
function resolveUnknownToolGuardThreshold(loopDetection) {
    // The unknown-tool guard is a safety net against the model hallucinating a
    // tool name or calling a tool that has since been removed from the allowlist
    // (for example after a `skills.allowBundled` config change). After `threshold`
    // consecutive unknown-tool attempts the stream wrapper rewrites the assistant
    // message content to tell the model to stop, which breaks otherwise-infinite
    // Tool-not-found loops against the provider. Unlike the genericRepeat /
    // pingPong / pollNoProgress detectors this guard has no false-positive
    // surface because the tool is objectively not registered in this run, so it
    // stays on regardless of `tools.loopDetection.enabled`.
    const raw = loopDetection?.unknownToolThreshold;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.floor(raw);
    }
    return tool_loop_detection_js_1.UNKNOWN_TOOL_THRESHOLD;
}
function isPrimaryBootstrapRun(sessionKey) {
    return !(0, session_key_js_1.isSubagentSessionKey)(sessionKey) && !(0, session_key_js_1.isAcpSessionKey)(sessionKey);
}
function remapInjectedContextFilesToWorkspace(params) {
    if (params.sourceWorkspaceDir === params.targetWorkspaceDir) {
        return params.files;
    }
    return params.files.map((file) => {
        const relative = node_path_1.default.relative(params.sourceWorkspaceDir, file.path);
        const canRemap = relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
        return canRemap
            ? {
                ...file,
                path: relative === ""
                    ? params.targetWorkspaceDir
                    : node_path_1.default.join(params.targetWorkspaceDir, relative),
            }
            : file;
    });
}
function summarizeMessagePayload(msg) {
    const content = msg.content;
    if (typeof content === "string") {
        return { textChars: content.length, imageBlocks: 0 };
    }
    if (!Array.isArray(content)) {
        return { textChars: 0, imageBlocks: 0 };
    }
    let textChars = 0;
    let imageBlocks = 0;
    for (const block of content) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const typedBlock = block;
        if (typedBlock.type === "image") {
            imageBlocks++;
            continue;
        }
        if (typeof typedBlock.text === "string") {
            textChars += typedBlock.text.length;
        }
    }
    return { textChars, imageBlocks };
}
function summarizeSessionContext(messages) {
    const roleCounts = new Map();
    let totalTextChars = 0;
    let totalImageBlocks = 0;
    let maxMessageTextChars = 0;
    for (const msg of messages) {
        const role = typeof msg.role === "string" ? msg.role : "unknown";
        roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
        const payload = summarizeMessagePayload(msg);
        totalTextChars += payload.textChars;
        totalImageBlocks += payload.imageBlocks;
        if (payload.textChars > maxMessageTextChars) {
            maxMessageTextChars = payload.textChars;
        }
    }
    return {
        roleCounts: [...roleCounts.entries()]
            .toSorted((a, b) => a[0].localeCompare(b[0]))
            .map(([role, count]) => `${role}:${count}`)
            .join(",") || "none",
        totalTextChars,
        totalImageBlocks,
        maxMessageTextChars,
    };
}
async function runEmbeddedAttempt(params) {
    const resolvedWorkspace = (0, utils_js_1.resolveUserPath)(params.workspaceDir);
    const runAbortController = new AbortController();
    (0, attempt_http_runtime_js_1.configureEmbeddedAttemptHttpRuntime)({ timeoutMs: params.timeoutMs });
    logger_js_1.log.debug(`embedded run start: runId=${params.runId} sessionId=${params.sessionId} provider=${params.provider} model=${params.modelId} thinking=${params.thinkLevel} messageChannel=${params.messageChannel ?? params.messageProvider ?? "unknown"}`);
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
    const { sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: params.sessionKey,
        config: params.config,
        agentId: params.agentId,
    });
    let restoreSkillEnv;
    try {
        const { shouldLoadSkillEntries, skillEntries } = (0, skills_runtime_js_1.resolveEmbeddedRunSkillEntries)({
            workspaceDir: effectiveWorkspace,
            config: params.config,
            agentId: sessionAgentId,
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
            agentId: sessionAgentId,
        });
        const sessionLock = await (0, session_write_lock_js_1.acquireSessionWriteLock)({
            sessionFile: params.sessionFile,
            maxHoldMs: (0, session_write_lock_js_1.resolveSessionLockMaxHoldFromTimeout)({
                timeoutMs: (0, compaction_timeout_js_1.resolveRunTimeoutWithCompactionGraceMs)({
                    runTimeoutMs: params.timeoutMs,
                    compactionTimeoutMs: (0, compaction_safety_timeout_js_1.resolveCompactionTimeoutMs)(params.config),
                }),
            }),
        });
        const sessionLabel = params.sessionKey ?? params.sessionId;
        const contextInjectionMode = (0, bootstrap_files_js_1.resolveContextInjectionMode)(params.config);
        const agentDir = params.agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)();
        const toolsRaw = params.disableTools
            ? []
            : (() => {
                const allTools = (0, pi_tools_js_1.createOpenClawCodingTools)({
                    agentId: sessionAgentId,
                    ...(0, attempt_tool_run_context_js_1.buildEmbeddedAttemptToolRunContext)(params),
                    exec: {
                        ...params.execOverrides,
                        elevated: params.bashElevated,
                    },
                    sandbox,
                    messageProvider: params.messageChannel ?? params.messageProvider,
                    agentAccountId: params.agentAccountId,
                    messageTo: params.messageTo,
                    messageThreadId: params.messageThreadId,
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
                    sessionKey: sandboxSessionKey,
                    sessionId: params.sessionId,
                    runId: params.runId,
                    agentDir,
                    workspaceDir: effectiveWorkspace,
                    // When sandboxing uses a copied workspace (`ro` or `none`), effectiveWorkspace points
                    // at the sandbox copy. Spawned subagents should inherit the real workspace instead.
                    spawnWorkspaceDir: (0, attempt_thread_helpers_js_1.resolveAttemptSpawnWorkspaceDir)({
                        sandbox,
                        resolvedWorkspace,
                    }),
                    config: params.config,
                    abortSignal: runAbortController.signal,
                    modelProvider: params.model.provider,
                    modelId: params.modelId,
                    modelCompat: params.model.compat,
                    modelApi: params.model.api,
                    modelContextWindowTokens: params.model.contextWindow,
                    modelAuthMode: (0, model_auth_js_1.resolveModelAuthMode)(params.model.provider, params.config),
                    currentChannelId: params.currentChannelId,
                    currentThreadTs: params.currentThreadTs,
                    currentMessageId: params.currentMessageId,
                    replyToMode: params.replyToMode,
                    hasRepliedRef: params.hasRepliedRef,
                    modelHasVision: params.model.input?.includes("image") ?? false,
                    requireExplicitMessageTarget: params.requireExplicitMessageTarget ?? (0, session_key_js_1.isSubagentSessionKey)(params.sessionKey),
                    disableMessageTool: params.disableMessageTool,
                    onYield: (message) => {
                        yieldDetected = true;
                        yieldMessage = message;
                        queueYieldInterruptForSession?.();
                        runAbortController.abort("sessions_yield");
                        abortSessionForYield?.();
                    },
                });
                if (params.toolsAllow && params.toolsAllow.length > 0) {
                    const allowSet = new Set(params.toolsAllow);
                    return allTools.filter((tool) => allowSet.has(tool.name));
                }
                return allTools;
            })();
        const toolsEnabled = (0, model_tool_support_js_1.supportsModelTools)(params.model);
        const bootstrapHasFileAccess = toolsEnabled && toolsRaw.some((tool) => tool.name === "read");
        const bootstrapRouting = await (0, attempt_bootstrap_routing_js_1.resolveAttemptWorkspaceBootstrapRouting)({
            isWorkspaceBootstrapPending: bootstrap_files_js_1.isWorkspaceBootstrapPending,
            bootstrapContextRunKind: params.bootstrapContextRunKind,
            trigger: params.trigger,
            sessionKey: params.sessionKey,
            isPrimaryRun: isPrimaryBootstrapRun(params.sessionKey),
            isCanonicalWorkspace: params.isCanonicalWorkspace,
            effectiveWorkspace,
            resolvedWorkspace,
            hasBootstrapFileAccess: bootstrapHasFileAccess,
        });
        const bootstrapMode = bootstrapRouting.bootstrapMode;
        const shouldStripBootstrapFromContext = bootstrapRouting.shouldStripBootstrapFromContext;
        const { bootstrapFiles: hookAdjustedBootstrapFiles, contextFiles: resolvedContextFiles, shouldRecordCompletedBootstrapTurn, } = await (0, attempt_context_engine_helpers_js_2.resolveAttemptBootstrapContext)({
            contextInjectionMode,
            bootstrapContextMode: params.bootstrapContextMode,
            bootstrapContextRunKind: params.bootstrapContextRunKind ?? "default",
            bootstrapMode,
            sessionFile: params.sessionFile,
            hasCompletedBootstrapTurn: bootstrap_files_js_1.hasCompletedBootstrapTurn,
            resolveBootstrapContextForRun: async () => await (0, bootstrap_files_js_1.resolveBootstrapContextForRun)({
                workspaceDir: resolvedWorkspace,
                config: params.config,
                sessionKey: params.sessionKey,
                sessionId: params.sessionId,
                warn: (0, bootstrap_files_js_1.makeBootstrapWarn)({
                    sessionLabel,
                    workspaceDir: resolvedWorkspace,
                    warn: (message) => logger_js_1.log.warn(message),
                }),
                contextMode: params.bootstrapContextMode,
                runKind: params.bootstrapContextRunKind,
            }),
        });
        const remappedContextFiles = remapInjectedContextFilesToWorkspace({
            files: resolvedContextFiles,
            sourceWorkspaceDir: resolvedWorkspace,
            targetWorkspaceDir: effectiveWorkspace,
        });
        const contextFiles = shouldStripBootstrapFromContext
            ? remappedContextFiles.filter((file) => !/(^|[\\/])BOOTSTRAP\.md$/iu.test(file.path.trim()))
            : remappedContextFiles;
        const bootstrapFilesForInjectionStats = shouldStripBootstrapFromContext
            ? hookAdjustedBootstrapFiles.filter((file) => file.name !== workspace_js_1.DEFAULT_BOOTSTRAP_FILENAME)
            : hookAdjustedBootstrapFiles;
        const bootstrapMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapMaxChars)(params.config);
        const bootstrapTotalMaxChars = (0, pi_embedded_helpers_js_1.resolveBootstrapTotalMaxChars)(params.config);
        const bootstrapAnalysis = (0, bootstrap_budget_js_1.analyzeBootstrapBudget)({
            files: (0, bootstrap_budget_js_1.buildBootstrapInjectionStats)({
                bootstrapFiles: bootstrapFilesForInjectionStats,
                injectedFiles: contextFiles,
            }),
            bootstrapMaxChars,
            bootstrapTotalMaxChars,
        });
        const bootstrapPromptWarningMode = (0, pi_embedded_helpers_js_1.resolveBootstrapPromptTruncationWarningMode)(params.config);
        const bootstrapPromptWarning = (0, bootstrap_budget_js_1.buildBootstrapPromptWarning)({
            analysis: bootstrapAnalysis,
            mode: bootstrapPromptWarningMode,
            seenSignatures: params.bootstrapPromptWarningSignaturesSeen,
            previousSignature: params.bootstrapPromptWarningSignature,
        });
        const workspaceNotes = hookAdjustedBootstrapFiles.some((file) => file.name === workspace_js_1.DEFAULT_BOOTSTRAP_FILENAME && !file.missing)
            ? ["Reminder: commit your changes in this workspace after edits."]
            : undefined;
        const { defaultAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
            sessionKey: params.sessionKey,
            config: params.config,
            agentId: params.agentId,
        });
        const effectiveFsWorkspaceOnly = (0, attempt_prompt_helpers_js_1.resolveAttemptFsWorkspaceOnly)({
            config: params.config,
            sessionAgentId,
        });
        // Track sessions_yield tool invocation (callback pattern, like clientToolCallDetected)
        let yieldDetected = false;
        let yieldMessage = null;
        // Late-binding reference so onYield can abort the session (declared after tool creation)
        let abortSessionForYield = null;
        let queueYieldInterruptForSession = null;
        let yieldAbortSettled = null;
        const tools = (0, tool_schema_runtime_js_1.normalizeProviderToolSchemas)({
            tools: toolsEnabled ? toolsRaw : [],
            provider: params.provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId: params.modelId,
            modelApi: params.model.api,
            model: params.model,
        });
        const clientTools = toolsEnabled ? params.clientTools : undefined;
        const bundleMcpSessionRuntime = toolsEnabled
            ? await (0, pi_bundle_mcp_tools_js_1.getOrCreateSessionMcpRuntime)({
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                workspaceDir: effectiveWorkspace,
                cfg: params.config,
            })
            : undefined;
        const bundleMcpRuntime = bundleMcpSessionRuntime
            ? await (0, pi_bundle_mcp_tools_js_1.materializeBundleMcpToolsForRun)({
                runtime: bundleMcpSessionRuntime,
                reservedToolNames: [
                    ...tools.map((tool) => tool.name),
                    ...(clientTools?.map((tool) => tool.function.name) ?? []),
                ],
            })
            : undefined;
        const bundleLspRuntime = toolsEnabled
            ? await (0, pi_bundle_lsp_runtime_js_1.createBundleLspToolRuntime)({
                workspaceDir: effectiveWorkspace,
                cfg: params.config,
                reservedToolNames: [
                    ...tools.map((tool) => tool.name),
                    ...(clientTools?.map((tool) => tool.function.name) ?? []),
                    ...(bundleMcpRuntime?.tools.map((tool) => tool.name) ?? []),
                ],
            })
            : undefined;
        const filteredBundledTools = (0, effective_tool_policy_js_1.applyFinalEffectiveToolPolicy)({
            bundledTools: [...(bundleMcpRuntime?.tools ?? []), ...(bundleLspRuntime?.tools ?? [])],
            config: params.config,
            sandboxToolPolicy: sandbox?.tools,
            sessionKey: sandboxSessionKey,
            agentId: sessionAgentId,
            modelProvider: params.provider,
            modelId: params.modelId,
            messageProvider: params.messageChannel ?? params.messageProvider,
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
        const allowedToolNames = (0, tool_name_allowlist_js_1.collectAllowedToolNames)({
            tools: effectiveTools,
            clientTools,
        });
        (0, tool_schema_runtime_js_1.logProviderToolSchemaDiagnostics)({
            tools: effectiveTools,
            provider: params.provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId: params.modelId,
            modelApi: params.model.api,
            model: params.model,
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
        const sandboxInfo = (0, sandbox_info_js_1.buildEmbeddedSandboxInfo)(sandbox, params.bashElevated);
        const reasoningTagHint = (0, provider_utils_js_1.isReasoningTagProvider)(params.provider, {
            config: params.config,
            workspaceDir: effectiveWorkspace,
            env: process.env,
            modelId: params.modelId,
            modelApi: params.model.api,
            model: params.model,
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
        const defaultModelRef = (0, model_selection_js_1.resolveDefaultModelForAgent)({
            cfg: params.config ?? {},
            agentId: sessionAgentId,
        });
        const defaultModelLabel = `${defaultModelRef.provider}/${defaultModelRef.model}`;
        const { runtimeInfo, userTimezone, userTime, userTimeFormat } = (0, system_prompt_params_js_1.buildSystemPromptParams)({
            config: params.config,
            agentId: sessionAgentId,
            workspaceDir: effectiveWorkspace,
            cwd: effectiveWorkspace,
            runtime: {
                host: machineName,
                os: `${node_os_1.default.type()} ${node_os_1.default.release()}`,
                arch: node_os_1.default.arch(),
                node: process.version,
                model: `${params.provider}/${params.modelId}`,
                defaultModel: defaultModelLabel,
                shell: (0, shell_utils_js_1.detectRuntimeShell)(),
                channel: runtimeChannel,
                capabilities: runtimeCapabilities,
                channelActions,
            },
        });
        const isDefaultAgent = sessionAgentId === defaultAgentId;
        const promptMode = (0, attempt_prompt_helpers_js_1.resolvePromptModeForSession)(params.sessionKey);
        // When toolsAllow is set, use minimal prompt and strip skills catalog
        const effectivePromptMode = params.toolsAllow?.length ? "minimal" : promptMode;
        const effectiveSkillsPrompt = params.toolsAllow?.length ? undefined : skillsPrompt;
        const docsPath = await (0, docs_path_js_1.resolveOpenClawDocsPath)({
            workspaceDir: effectiveWorkspace,
            argv1: process.argv[1],
            cwd: effectiveWorkspace,
            moduleUrl: import.meta.url,
        });
        const ttsHint = params.config ? (0, tts_js_1.buildTtsSystemPromptHint)(params.config) : undefined;
        const ownerDisplay = (0, owner_display_js_1.resolveOwnerDisplaySetting)(params.config);
        const heartbeatPrompt = (0, attempt_prompt_helpers_js_1.shouldInjectHeartbeatPrompt)({
            config: params.config,
            agentId: sessionAgentId,
            defaultAgentId,
            isDefaultAgent,
            trigger: params.trigger,
        })
            ? (0, heartbeat_system_prompt_js_1.resolveHeartbeatPromptForSystemPrompt)({
                config: params.config,
                agentId: sessionAgentId,
                defaultAgentId,
            })
            : undefined;
        const promptContribution = (0, provider_runtime_js_1.resolveProviderSystemPromptContribution)({
            provider: params.provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            context: {
                config: params.config,
                agentDir: params.agentDir,
                workspaceDir: effectiveWorkspace,
                provider: params.provider,
                modelId: params.modelId,
                promptMode: effectivePromptMode,
                runtimeChannel,
                runtimeCapabilities,
                agentId: sessionAgentId,
            },
        });
        const builtAppendPrompt = (0, system_prompt_override_js_1.resolveSystemPromptOverride)({
            config: params.config,
            agentId: sessionAgentId,
        }) ??
            (0, system_prompt_js_1.buildEmbeddedSystemPrompt)({
                workspaceDir: effectiveWorkspace,
                defaultThinkLevel: params.thinkLevel,
                reasoningLevel: params.reasoningLevel ?? "off",
                extraSystemPrompt: params.extraSystemPrompt,
                ownerNumbers: params.ownerNumbers,
                ownerDisplay: ownerDisplay.ownerDisplay,
                ownerDisplaySecret: ownerDisplay.ownerDisplaySecret,
                reasoningTagHint,
                heartbeatPrompt,
                skillsPrompt: effectiveSkillsPrompt,
                docsPath: docsPath ?? undefined,
                ttsHint,
                workspaceNotes,
                reactionGuidance,
                promptMode: effectivePromptMode,
                acpEnabled: params.config?.acp?.enabled !== false,
                runtimeInfo,
                messageToolHints,
                sandboxInfo,
                tools: effectiveTools,
                modelAliasLines: (0, model_alias_lines_js_1.buildModelAliasLines)(params.config),
                userTimezone,
                userTime,
                userTimeFormat,
                contextFiles,
                includeMemorySection: !params.contextEngine || params.contextEngine.info.id === "legacy",
                memoryCitationsMode: params.config?.memory?.citations,
                promptContribution,
            });
        const appendPrompt = (0, provider_runtime_js_1.transformProviderSystemPrompt)({
            provider: params.provider,
            config: params.config,
            workspaceDir: effectiveWorkspace,
            context: {
                config: params.config,
                agentDir: params.agentDir,
                workspaceDir: effectiveWorkspace,
                provider: params.provider,
                modelId: params.modelId,
                promptMode: effectivePromptMode,
                runtimeChannel,
                runtimeCapabilities,
                agentId: sessionAgentId,
                systemPrompt: builtAppendPrompt,
            },
        });
        const systemPromptReport = (0, system_prompt_report_js_1.buildSystemPromptReport)({
            source: "run",
            generatedAt: Date.now(),
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            provider: params.provider,
            model: params.modelId,
            workspaceDir: effectiveWorkspace,
            bootstrapMaxChars,
            bootstrapTotalMaxChars,
            bootstrapTruncation: (0, bootstrap_budget_js_1.buildBootstrapTruncationReportMeta)({
                analysis: bootstrapAnalysis,
                warningMode: bootstrapPromptWarningMode,
                warning: bootstrapPromptWarning,
            }),
            sandbox: (() => {
                const runtime = (0, runtime_status_js_1.resolveSandboxRuntimeStatus)({
                    cfg: params.config,
                    sessionKey: sandboxSessionKey,
                });
                return { mode: runtime.mode, sandboxed: runtime.sandboxed };
            })(),
            systemPrompt: appendPrompt,
            bootstrapFiles: hookAdjustedBootstrapFiles,
            injectedFiles: contextFiles,
            skillsPrompt,
            tools: effectiveTools,
        });
        const systemPromptOverride = (0, system_prompt_js_1.createSystemPromptOverride)(appendPrompt);
        let systemPromptText = systemPromptOverride();
        const userPromptPrefixText = bootstrapRouting.userPromptPrefixText;
        let sessionManager;
        let session;
        let removeToolResultContextGuard;
        try {
            await (0, session_file_repair_js_1.repairSessionFileIfNeeded)({
                sessionFile: params.sessionFile,
                warn: (message) => logger_js_1.log.warn(message),
            });
            const hadSessionFile = await promises_1.default
                .stat(params.sessionFile)
                .then(() => true)
                .catch(() => false);
            const transcriptPolicy = (0, transcript_policy_js_1.resolveTranscriptPolicy)({
                modelApi: params.model?.api,
                provider: params.provider,
                modelId: params.modelId,
                config: params.config,
                workspaceDir: effectiveWorkspace,
                env: process.env,
                model: params.model,
            });
            await (0, session_manager_cache_js_1.prewarmSessionFile)(params.sessionFile);
            sessionManager = (0, session_tool_result_guard_wrapper_js_1.guardSessionManager)(pi_coding_agent_1.SessionManager.open(params.sessionFile), {
                agentId: sessionAgentId,
                sessionKey: params.sessionKey,
                config: params.config,
                contextWindowTokens: params.contextTokenBudget,
                inputProvenance: params.inputProvenance,
                allowSyntheticToolResults: transcriptPolicy.allowSyntheticToolResults,
                allowedToolNames,
            });
            (0, session_manager_cache_js_1.trackSessionManagerAccess)(params.sessionFile);
            await (0, attempt_context_engine_helpers_js_2.runAttemptContextEngineBootstrap)({
                hadSessionFile,
                contextEngine: params.contextEngine,
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                sessionFile: params.sessionFile,
                sessionManager,
                runtimeContext: (0, attempt_prompt_helpers_js_1.buildAfterTurnRuntimeContext)({
                    attempt: params,
                    workspaceDir: effectiveWorkspace,
                    agentDir,
                    tokenBudget: params.contextTokenBudget,
                }),
                runMaintenance: async (contextParams) => await (0, context_engine_maintenance_js_1.runContextEngineMaintenance)({
                    contextEngine: contextParams.contextEngine,
                    sessionId: contextParams.sessionId,
                    sessionKey: contextParams.sessionKey,
                    sessionFile: contextParams.sessionFile,
                    reason: contextParams.reason,
                    sessionManager: contextParams.sessionManager,
                    runtimeContext: contextParams.runtimeContext,
                }),
                warn: (message) => logger_js_1.log.warn(message),
            });
            await (0, session_manager_init_js_1.prepareSessionManagerForRun)({
                sessionManager,
                sessionFile: params.sessionFile,
                hadSessionFile,
                sessionId: params.sessionId,
                cwd: effectiveWorkspace,
            });
            const settingsManager = (0, pi_project_settings_js_1.createPreparedEmbeddedPiSettingsManager)({
                cwd: effectiveWorkspace,
                agentDir,
                cfg: params.config,
                contextTokenBudget: params.contextTokenBudget,
            });
            (0, pi_settings_js_1.applyPiAutoCompactionGuard)({
                settingsManager,
                contextEngineInfo: params.contextEngine?.info,
            });
            // Sets compaction/pruning runtime state and returns extension factories
            // that must be passed to the resource loader for the safeguard to be active.
            const extensionFactories = (0, extensions_js_1.buildEmbeddedExtensionFactories)({
                cfg: params.config,
                sessionManager,
                provider: params.provider,
                modelId: params.modelId,
                model: params.model,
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
            // Get hook runner early so it's available when creating tools
            const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
            const { builtInTools, customTools } = (0, tool_split_js_1.splitSdkTools)({
                tools: effectiveTools,
                sandboxEnabled: !!sandbox?.enabled,
            });
            // Add client tools (OpenResponses hosted tools) to customTools
            let clientToolCallDetected = null;
            const clientToolLoopDetection = (0, pi_tools_js_1.resolveToolLoopDetectionConfig)({
                cfg: params.config,
                agentId: sessionAgentId,
            });
            // Exact raw names of every tool registered for this run, including
            // bundled/plugin tools. Used as the raw-name set for the trusted local
            // MEDIA: passthrough gate: a normalized alias is not sufficient — the
            // emitted tool name must match an exact registration of this run.
            const builtinToolNames = new Set(effectiveTools.flatMap((tool) => {
                const name = (tool.name ?? "").trim();
                return name ? [name] : [];
            }));
            // Admission-time conflict check only against non-plugin core tools, to
            // preserve prior behavior where client tools may coexist with unrelated
            // plugin tool names. MEDIA passthrough is still gated by the raw-name
            // set above, so a client tool that normalize-collides with a plugin
            // tool cannot inherit the plugin's local-media trust.
            const coreBuiltinToolNames = new Set(effectiveTools.flatMap((tool) => {
                const name = (tool.name ?? "").trim();
                if (!name || (0, tools_js_1.getPluginToolMeta)(tool)) {
                    return [];
                }
                return [name];
            }));
            const clientToolNameConflicts = (0, pi_tool_definition_adapter_js_1.findClientToolNameConflicts)({
                tools: clientTools ?? [],
                existingToolNames: coreBuiltinToolNames,
            });
            if (clientToolNameConflicts.length > 0) {
                throw (0, pi_tool_definition_adapter_js_1.createClientToolNameConflictError)(clientToolNameConflicts);
            }
            const clientToolDefs = clientTools
                ? (0, pi_tool_definition_adapter_js_1.toClientToolDefinitions)(clientTools, (toolName, toolParams) => {
                    clientToolCallDetected = { name: toolName, params: toolParams };
                }, {
                    agentId: sessionAgentId,
                    sessionKey: sandboxSessionKey,
                    sessionId: params.sessionId,
                    runId: params.runId,
                    loopDetection: clientToolLoopDetection,
                })
                : [];
            const allCustomTools = [...customTools, ...clientToolDefs];
            ({ session } = await (0, pi_coding_agent_1.createAgentSession)({
                cwd: resolvedWorkspace,
                agentDir,
                authStorage: params.authStorage,
                modelRegistry: params.modelRegistry,
                model: params.model,
                thinkingLevel: (0, utils_js_2.mapThinkingLevel)(params.thinkLevel),
                tools: builtInTools,
                customTools: allCustomTools,
                sessionManager,
                settingsManager,
                resourceLoader,
            }));
            (0, system_prompt_js_1.applySystemPromptOverrideToSession)(session, systemPromptText);
            if (!session) {
                throw new Error("Embedded agent session missing");
            }
            const activeSession = session;
            let prePromptMessageCount = activeSession.messages.length;
            abortSessionForYield = () => {
                yieldAbortSettled = Promise.resolve(activeSession.abort());
            };
            queueYieldInterruptForSession = () => {
                (0, attempt_sessions_yield_js_1.queueSessionsYieldInterruptMessage)(activeSession);
            };
            if (params.contextEngine?.info?.ownsCompaction !== true) {
                removeToolResultContextGuard = (0, tool_result_context_guard_js_1.installToolResultContextGuard)({
                    agent: activeSession.agent,
                    contextWindowTokens: Math.max(1, Math.floor(params.model.contextWindow ?? params.model.maxTokens ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS)),
                });
            }
            else {
                removeToolResultContextGuard = (0, tool_result_context_guard_js_1.installContextEngineLoopHook)({
                    agent: activeSession.agent,
                    contextEngine: params.contextEngine,
                    sessionId: params.sessionId,
                    sessionKey: params.sessionKey,
                    sessionFile: params.sessionFile,
                    tokenBudget: params.contextTokenBudget,
                    modelId: params.modelId,
                    getPrePromptMessageCount: () => prePromptMessageCount,
                    getRuntimeContext: ({ messages, prePromptMessageCount: loopPrePromptMessageCount }) => (0, attempt_prompt_helpers_js_1.buildAfterTurnRuntimeContext)({
                        attempt: params,
                        workspaceDir: effectiveWorkspace,
                        agentDir,
                        tokenBudget: params.contextTokenBudget,
                        promptCache: promptCache ??
                            (0, attempt_context_engine_helpers_js_2.buildLoopPromptCacheInfo)({
                                messagesSnapshot: messages,
                                prePromptMessageCount: loopPrePromptMessageCount,
                                retention: effectivePromptCacheRetention,
                                fallbackLastCacheTouchAt: (0, cache_ttl_js_1.readLastCacheTtlTimestamp)(sessionManager, {
                                    provider: params.provider,
                                    modelId: params.modelId,
                                }),
                            }),
                    }),
                });
            }
            const cacheTrace = (0, cache_trace_js_1.createCacheTrace)({
                cfg: params.config,
                env: process.env,
                runId: params.runId,
                sessionId: activeSession.sessionId,
                sessionKey: params.sessionKey,
                provider: params.provider,
                modelId: params.modelId,
                modelApi: params.model.api,
                workspaceDir: params.workspaceDir,
            });
            const anthropicPayloadLogger = (0, anthropic_payload_log_js_1.createAnthropicPayloadLogger)({
                env: process.env,
                runId: params.runId,
                sessionId: activeSession.sessionId,
                sessionKey: params.sessionKey,
                provider: params.provider,
                modelId: params.modelId,
                modelApi: params.model.api,
                workspaceDir: params.workspaceDir,
            });
            // Rebuild each turn from the session's original stream base so prior-turn
            // wrappers do not pin us to stale provider/API transport behavior.
            const defaultSessionStreamFn = (0, stream_resolution_js_1.resolveEmbeddedAgentBaseStreamFn)({
                session: activeSession,
            });
            const providerStreamFn = (0, provider_stream_js_1.registerProviderStreamForModel)({
                model: params.model,
                cfg: params.config,
                agentDir,
                workspaceDir: effectiveWorkspace,
            });
            const shouldUseWebSocketTransport = (0, attempt_thread_helpers_js_1.shouldUseOpenAIWebSocketTransport)({
                provider: params.provider,
                modelApi: params.model.api,
            });
            const wsApiKey = shouldUseWebSocketTransport
                ? await (0, stream_resolution_js_1.resolveEmbeddedAgentApiKey)({
                    provider: params.provider,
                    resolvedApiKey: params.resolvedApiKey,
                    authStorage: params.authStorage,
                })
                : undefined;
            if (shouldUseWebSocketTransport && !wsApiKey) {
                logger_js_1.log.warn(`[ws-stream] no API key for provider=${params.provider}; keeping session-managed HTTP transport`);
            }
            const streamStrategy = (0, stream_resolution_js_1.describeEmbeddedAgentStreamStrategy)({
                currentStreamFn: defaultSessionStreamFn,
                providerStreamFn,
                shouldUseWebSocketTransport,
                wsApiKey,
                model: params.model,
            });
            activeSession.agent.streamFn = (0, stream_resolution_js_1.resolveEmbeddedAgentStreamFn)({
                currentStreamFn: defaultSessionStreamFn,
                providerStreamFn,
                shouldUseWebSocketTransport,
                wsApiKey,
                sessionId: params.sessionId,
                signal: runAbortController.signal,
                model: params.model,
                resolvedApiKey: params.resolvedApiKey,
                authStorage: params.authStorage,
            });
            const providerTextTransforms = (0, provider_runtime_js_1.resolveProviderTextTransforms)({
                provider: params.provider,
                config: params.config,
                workspaceDir: effectiveWorkspace,
            });
            if (providerTextTransforms) {
                activeSession.agent.streamFn = (0, plugin_text_transforms_js_1.wrapStreamFnTextTransforms)({
                    streamFn: activeSession.agent.streamFn,
                    input: providerTextTransforms.input,
                    output: providerTextTransforms.output,
                    transformSystemPrompt: false,
                });
            }
            const { effectiveExtraParams } = (0, extra_params_js_1.applyExtraParamsToAgent)(activeSession.agent, params.config, params.provider, params.modelId, {
                ...params.streamParams,
                fastMode: params.fastMode,
            }, params.thinkLevel, sessionAgentId, effectiveWorkspace, params.model, agentDir);
            const effectivePromptCacheRetention = (0, prompt_cache_retention_js_1.resolveCacheRetention)(effectiveExtraParams, params.provider, params.model.api, params.modelId);
            const agentTransportOverride = (0, extra_params_js_1.resolveAgentTransportOverride)({
                settingsManager,
                effectiveExtraParams,
            });
            const effectiveAgentTransport = agentTransportOverride ?? activeSession.agent.transport;
            if (agentTransportOverride && activeSession.agent.transport !== agentTransportOverride) {
                const previousTransport = activeSession.agent.transport;
                logger_js_1.log.debug(`embedded agent transport override: ${previousTransport} -> ${agentTransportOverride} ` +
                    `(${params.provider}/${params.modelId})`);
            }
            const cacheObservabilityEnabled = Boolean(cacheTrace) || logger_js_1.log.isEnabled("debug");
            const promptCacheToolNames = (0, prompt_cache_observability_js_1.collectPromptCacheToolNames)([
                ...builtInTools,
                ...allCustomTools,
            ]);
            let promptCacheChangesForTurn = null;
            if (cacheTrace) {
                cacheTrace.recordStage("session:loaded", {
                    messages: activeSession.messages,
                    system: systemPromptText,
                    note: "after session create",
                });
                activeSession.agent.streamFn = cacheTrace.wrapStreamFn(activeSession.agent.streamFn);
            }
            // Anthropic Claude endpoints can reject replayed `thinking` blocks
            // (e.g. thinkingSignature:"reasoning_text") on any follow-up provider
            // call, including tool continuations. Wrap the stream function so every
            // outbound request sees sanitized messages.
            if (transcriptPolicy.dropThinkingBlocks) {
                const inner = activeSession.agent.streamFn;
                activeSession.agent.streamFn = (model, context, options) => {
                    const ctx = context;
                    const messages = ctx?.messages;
                    if (!Array.isArray(messages)) {
                        return inner(model, context, options);
                    }
                    const sanitized = (0, thinking_js_1.dropThinkingBlocks)(messages);
                    if (sanitized === messages) {
                        return inner(model, context, options);
                    }
                    const nextContext = {
                        ...context,
                        messages: sanitized,
                    };
                    return inner(model, nextContext, options);
                };
            }
            // Mistral (and other strict providers) reject tool call IDs that don't match their
            // format requirements (e.g. [a-zA-Z0-9]{9}). sanitizeSessionHistory only processes
            // historical messages at attempt start, but the agent loop's internal tool call →
            // tool result cycles bypass that path. Wrap streamFn so every outbound request
            // sees sanitized tool call IDs.
            const isOpenAIResponsesApi = params.model.api === "openai-responses" ||
                params.model.api === "azure-openai-responses" ||
                params.model.api === "openai-codex-responses";
            if (transcriptPolicy.sanitizeToolCallIds &&
                transcriptPolicy.toolCallIdMode &&
                !isOpenAIResponsesApi) {
                const inner = activeSession.agent.streamFn;
                const mode = transcriptPolicy.toolCallIdMode;
                activeSession.agent.streamFn = (model, context, options) => {
                    const ctx = context;
                    const messages = ctx?.messages;
                    if (!Array.isArray(messages)) {
                        return inner(model, context, options);
                    }
                    const nextMessages = (0, attempt_tool_call_normalization_js_1.sanitizeReplayToolCallIdsForStream)({
                        messages: messages,
                        mode,
                        allowedToolNames,
                        preserveNativeAnthropicToolUseIds: transcriptPolicy.preserveNativeAnthropicToolUseIds,
                        preserveReplaySafeThinkingToolCallIds: (0, transcript_policy_js_1.shouldAllowProviderOwnedThinkingReplay)({
                            modelApi: model?.api,
                            policy: transcriptPolicy,
                        }),
                        repairToolUseResultPairing: transcriptPolicy.repairToolUseResultPairing,
                    });
                    if (nextMessages === messages) {
                        return inner(model, context, options);
                    }
                    const nextContext = {
                        ...context,
                        messages: nextMessages,
                    };
                    return inner(model, nextContext, options);
                };
            }
            if (isOpenAIResponsesApi) {
                const inner = activeSession.agent.streamFn;
                activeSession.agent.streamFn = (model, context, options) => {
                    const ctx = context;
                    const messages = ctx?.messages;
                    if (!Array.isArray(messages)) {
                        return inner(model, context, options);
                    }
                    const sanitized = (0, pi_embedded_helpers_js_1.downgradeOpenAIFunctionCallReasoningPairs)(messages);
                    if (sanitized === messages) {
                        return inner(model, context, options);
                    }
                    const nextContext = {
                        ...context,
                        messages: sanitized,
                    };
                    return inner(model, nextContext, options);
                };
            }
            const innerStreamFn = activeSession.agent.streamFn;
            activeSession.agent.streamFn = (model, context, options) => {
                const signal = runAbortController.signal;
                if (yieldDetected && signal.aborted && signal.reason === "sessions_yield") {
                    return (0, attempt_sessions_yield_js_1.createYieldAbortedResponse)(model);
                }
                return innerStreamFn(model, context, options);
            };
            // Some models emit tool names with surrounding whitespace (e.g. " read ").
            // pi-agent-core dispatches tool calls with exact string matching, so normalize
            // names on the live response stream before tool execution.
            activeSession.agent.streamFn = (0, attempt_tool_call_normalization_js_1.wrapStreamFnSanitizeMalformedToolCalls)(activeSession.agent.streamFn, allowedToolNames, transcriptPolicy);
            activeSession.agent.streamFn = (0, attempt_tool_call_normalization_js_1.wrapStreamFnTrimToolCallNames)(activeSession.agent.streamFn, allowedToolNames, {
                unknownToolThreshold: resolveUnknownToolGuardThreshold(clientToolLoopDetection),
            });
            if (params.model.api === "anthropic-messages" &&
                (0, attempt_tool_call_argument_repair_js_1.shouldRepairMalformedAnthropicToolCallArguments)(params.provider)) {
                activeSession.agent.streamFn = (0, attempt_tool_call_argument_repair_js_1.wrapStreamFnRepairMalformedToolCallArguments)(activeSession.agent.streamFn);
            }
            if ((0, provider_model_compat_js_1.resolveToolCallArgumentsEncoding)(params.model) === "html-entities") {
                activeSession.agent.streamFn = (0, attempt_tool_call_argument_repair_js_1.wrapStreamFnDecodeXaiToolCallArguments)(activeSession.agent.streamFn);
            }
            if (anthropicPayloadLogger) {
                activeSession.agent.streamFn = anthropicPayloadLogger.wrapStreamFn(activeSession.agent.streamFn);
            }
            // Anthropic-compatible providers can add new stop reasons before pi-ai maps them.
            // Recover the known "sensitive" stop reason here so a model refusal does not
            // bubble out as an uncaught runner error and stall channel polling.
            activeSession.agent.streamFn = (0, attempt_stop_reason_recovery_js_1.wrapStreamFnHandleSensitiveStopReason)(activeSession.agent.streamFn);
            let idleTimeoutTrigger;
            // Wrap stream with idle timeout detection
            const configuredRunTimeoutMs = (0, timeout_js_1.resolveAgentTimeoutMs)({
                cfg: params.config,
            });
            const idleTimeoutMs = (0, llm_idle_timeout_js_1.resolveLlmIdleTimeoutMs)({
                cfg: params.config,
                trigger: params.trigger,
                runTimeoutMs: params.timeoutMs !== configuredRunTimeoutMs ? params.timeoutMs : undefined,
            });
            if (idleTimeoutMs > 0) {
                activeSession.agent.streamFn = (0, llm_idle_timeout_js_1.streamWithIdleTimeout)(activeSession.agent.streamFn, idleTimeoutMs, (error) => idleTimeoutTrigger?.(error));
            }
            try {
                const prior = await (0, replay_history_js_1.sanitizeSessionHistory)({
                    messages: activeSession.messages,
                    modelApi: params.model.api,
                    modelId: params.modelId,
                    provider: params.provider,
                    allowedToolNames,
                    config: params.config,
                    workspaceDir: effectiveWorkspace,
                    env: process.env,
                    model: params.model,
                    sessionManager,
                    sessionId: params.sessionId,
                    policy: transcriptPolicy,
                });
                cacheTrace?.recordStage("session:sanitized", { messages: prior });
                const validated = await (0, replay_history_js_1.validateReplayTurns)({
                    messages: prior,
                    modelApi: params.model.api,
                    modelId: params.modelId,
                    provider: params.provider,
                    config: params.config,
                    workspaceDir: effectiveWorkspace,
                    env: process.env,
                    model: params.model,
                    sessionId: params.sessionId,
                    policy: transcriptPolicy,
                });
                const heartbeatSummary = params.config && sessionAgentId
                    ? (0, heartbeat_summary_js_1.resolveHeartbeatSummaryForAgent)(params.config, sessionAgentId)
                    : undefined;
                const heartbeatFiltered = (0, heartbeat_filter_js_1.filterHeartbeatPairs)(validated, heartbeatSummary?.ackMaxChars, heartbeatSummary?.prompt);
                const truncated = (0, history_js_1.limitHistoryTurns)(heartbeatFiltered, (0, history_js_1.getDmHistoryLimitFromSessionKey)(params.sessionKey, params.config));
                // Re-run tool_use/tool_result pairing repair after truncation, since
                // limitHistoryTurns can orphan tool_result blocks by removing the
                // assistant message that contained the matching tool_use.
                const limited = transcriptPolicy.repairToolUseResultPairing
                    ? (0, session_transcript_repair_js_1.sanitizeToolUseResultPairing)(truncated, {
                        erroredAssistantResultPolicy: "drop",
                    })
                    : truncated;
                cacheTrace?.recordStage("session:limited", { messages: limited });
                if (limited.length > 0) {
                    activeSession.agent.state.messages = limited;
                }
                if (params.contextEngine) {
                    try {
                        const assembled = await (0, attempt_context_engine_helpers_js_2.assembleAttemptContextEngine)({
                            contextEngine: params.contextEngine,
                            sessionId: params.sessionId,
                            sessionKey: params.sessionKey,
                            messages: activeSession.messages,
                            tokenBudget: params.contextTokenBudget,
                            availableTools: new Set(effectiveTools.map((tool) => tool.name)),
                            citationsMode: params.config?.memory?.citations,
                            modelId: params.modelId,
                            ...(params.prompt !== undefined ? { prompt: params.prompt } : {}),
                        });
                        if (!assembled) {
                            throw new Error("context engine assemble returned no result");
                        }
                        if (assembled.messages !== activeSession.messages) {
                            activeSession.agent.state.messages = assembled.messages;
                        }
                        if (assembled.systemPromptAddition) {
                            systemPromptText = (0, attempt_prompt_helpers_js_1.prependSystemPromptAddition)({
                                systemPrompt: systemPromptText,
                                systemPromptAddition: assembled.systemPromptAddition,
                            });
                            (0, system_prompt_js_1.applySystemPromptOverrideToSession)(activeSession, systemPromptText);
                            logger_js_1.log.debug(`context engine: prepended system prompt addition (${assembled.systemPromptAddition.length} chars)`);
                        }
                    }
                    catch (assembleErr) {
                        logger_js_1.log.warn(`context engine assemble failed, using pipeline messages: ${String(assembleErr)}`);
                    }
                }
            }
            catch (err) {
                await (0, wait_for_idle_before_flush_js_1.flushPendingToolResultsAfterIdle)({
                    agent: activeSession?.agent,
                    sessionManager,
                    clearPendingOnTimeout: true,
                });
                activeSession.dispose();
                throw err;
            }
            let aborted = Boolean(params.abortSignal?.aborted);
            let externalAbort = false;
            let yieldAborted = false;
            let timedOut = false;
            let idleTimedOut = false;
            let timedOutDuringCompaction = false;
            const getAbortReason = (signal) => "reason" in signal ? signal.reason : undefined;
            const makeTimeoutAbortReason = () => {
                const err = new Error("request timed out");
                err.name = "TimeoutError";
                return err;
            };
            const makeAbortError = (signal) => {
                const reason = getAbortReason(signal);
                // If the reason is already an Error, preserve it to keep the original message
                // (e.g., "LLM idle timeout (<n>s): no response from model" instead of "aborted")
                if (reason instanceof Error) {
                    const err = new Error(reason.message, { cause: reason });
                    err.name = "AbortError";
                    return err;
                }
                const err = reason ? new Error("aborted", { cause: reason }) : new Error("aborted");
                err.name = "AbortError";
                return err;
            };
            const abortCompaction = () => {
                if (!activeSession.isCompacting) {
                    return;
                }
                try {
                    activeSession.abortCompaction();
                }
                catch (err) {
                    if (!isProbeSession) {
                        logger_js_1.log.warn(`embedded run abortCompaction failed: runId=${params.runId} sessionId=${params.sessionId} err=${String(err)}`);
                    }
                }
            };
            const abortRun = (isTimeout = false, reason) => {
                aborted = true;
                if (isTimeout) {
                    timedOut = true;
                }
                if (isTimeout) {
                    runAbortController.abort(reason ?? makeTimeoutAbortReason());
                }
                else {
                    runAbortController.abort(reason);
                }
                abortCompaction();
                void activeSession.abort();
            };
            idleTimeoutTrigger = (error) => {
                idleTimedOut = true;
                abortRun(true, error);
            };
            const abortable = (promise) => {
                const signal = runAbortController.signal;
                if (signal.aborted) {
                    return Promise.reject(makeAbortError(signal));
                }
                return new Promise((resolve, reject) => {
                    const onAbort = () => {
                        signal.removeEventListener("abort", onAbort);
                        reject(makeAbortError(signal));
                    };
                    signal.addEventListener("abort", onAbort, { once: true });
                    promise.then((value) => {
                        signal.removeEventListener("abort", onAbort);
                        resolve(value);
                    }, (err) => {
                        signal.removeEventListener("abort", onAbort);
                        reject(err);
                    });
                });
            };
            const subscription = (0, pi_embedded_subscribe_js_1.subscribeEmbeddedPiSession)((0, attempt_subscription_cleanup_js_1.buildEmbeddedSubscriptionParams)({
                session: activeSession,
                runId: params.runId,
                initialReplayState: params.initialReplayState,
                hookRunner: (0, hook_runner_global_js_1.getGlobalHookRunner)() ?? undefined,
                verboseLevel: params.verboseLevel,
                reasoningMode: params.reasoningLevel ?? "off",
                toolResultFormat: params.toolResultFormat,
                shouldEmitToolResult: params.shouldEmitToolResult,
                shouldEmitToolOutput: params.shouldEmitToolOutput,
                onToolResult: params.onToolResult,
                onReasoningStream: params.onReasoningStream,
                onReasoningEnd: params.onReasoningEnd,
                onBlockReply: params.onBlockReply,
                onBlockReplyFlush: params.onBlockReplyFlush,
                blockReplyBreak: params.blockReplyBreak,
                blockReplyChunking: params.blockReplyChunking,
                onPartialReply: params.onPartialReply,
                onAssistantMessageStart: params.onAssistantMessageStart,
                onAgentEvent: params.onAgentEvent,
                enforceFinalTag: params.enforceFinalTag,
                silentExpected: params.silentExpected,
                config: params.config,
                sessionKey: sandboxSessionKey,
                sessionId: params.sessionId,
                agentId: sessionAgentId,
                builtinToolNames,
                internalEvents: params.internalEvents,
            }));
            const { assistantTexts, toolMetas, unsubscribe, waitForCompactionRetry, isCompactionInFlight, getItemLifecycle, getMessagingToolSentTexts, getMessagingToolSentMediaUrls, getMessagingToolSentTargets, getSuccessfulCronAdds, getReplayState, didSendViaMessagingTool, getLastToolError, setTerminalLifecycleMeta, getUsageTotals, getCompactionCount, } = subscription;
            const queueHandle = {
                kind: "embedded",
                queueMessage: async (text) => {
                    await activeSession.steer(text);
                },
                isStreaming: () => activeSession.isStreaming,
                isCompacting: () => subscription.isCompacting(),
                cancel: () => {
                    abortRun();
                },
                abort: abortRun,
            };
            let lastAssistant;
            let currentAttemptAssistant;
            let attemptUsage;
            let cacheBreak = null;
            let promptCache;
            let finalPromptText;
            if (params.replyOperation) {
                params.replyOperation.attachBackend(queueHandle);
            }
            (0, runs_js_1.setActiveEmbeddedRun)(params.sessionId, queueHandle, params.sessionKey);
            let abortWarnTimer;
            const isProbeSession = params.sessionId?.startsWith("probe-") ?? false;
            const compactionTimeoutMs = (0, compaction_safety_timeout_js_1.resolveCompactionTimeoutMs)(params.config);
            let abortTimer;
            let compactionGraceUsed = false;
            const scheduleAbortTimer = (delayMs, reason) => {
                abortTimer = setTimeout(() => {
                    const timeoutAction = (0, compaction_timeout_js_1.resolveRunTimeoutDuringCompaction)({
                        isCompactionPendingOrRetrying: subscription.isCompacting(),
                        isCompactionInFlight: activeSession.isCompacting,
                        graceAlreadyUsed: compactionGraceUsed,
                    });
                    if (timeoutAction === "extend") {
                        compactionGraceUsed = true;
                        if (!isProbeSession) {
                            logger_js_1.log.warn(`embedded run timeout reached during compaction; extending deadline: ` +
                                `runId=${params.runId} sessionId=${params.sessionId} extraMs=${compactionTimeoutMs}`);
                        }
                        scheduleAbortTimer(compactionTimeoutMs, "compaction-grace");
                        return;
                    }
                    if (!isProbeSession) {
                        logger_js_1.log.warn(reason === "compaction-grace"
                            ? `embedded run timeout after compaction grace: runId=${params.runId} sessionId=${params.sessionId} timeoutMs=${params.timeoutMs} compactionGraceMs=${compactionTimeoutMs}`
                            : `embedded run timeout: runId=${params.runId} sessionId=${params.sessionId} timeoutMs=${params.timeoutMs}`);
                    }
                    if ((0, compaction_timeout_js_1.shouldFlagCompactionTimeout)({
                        isTimeout: true,
                        isCompactionPendingOrRetrying: subscription.isCompacting(),
                        isCompactionInFlight: activeSession.isCompacting,
                    })) {
                        timedOutDuringCompaction = true;
                    }
                    abortRun(true);
                    if (!abortWarnTimer) {
                        abortWarnTimer = setTimeout(() => {
                            if (!activeSession.isStreaming) {
                                return;
                            }
                            if (!isProbeSession) {
                                logger_js_1.log.warn(`embedded run abort still streaming: runId=${params.runId} sessionId=${params.sessionId}`);
                            }
                        }, 10000);
                    }
                }, Math.max(1, delayMs));
            };
            scheduleAbortTimer(params.timeoutMs, "initial");
            let messagesSnapshot = [];
            let sessionIdUsed = activeSession.sessionId;
            const onAbort = () => {
                externalAbort = true;
                const reason = params.abortSignal ? getAbortReason(params.abortSignal) : undefined;
                const timeout = reason ? (0, failover_error_js_1.isTimeoutError)(reason) : false;
                if ((0, compaction_timeout_js_1.shouldFlagCompactionTimeout)({
                    isTimeout: timeout,
                    isCompactionPendingOrRetrying: subscription.isCompacting(),
                    isCompactionInFlight: activeSession.isCompacting,
                })) {
                    timedOutDuringCompaction = true;
                }
                abortRun(timeout, reason);
            };
            if (params.abortSignal) {
                if (params.abortSignal.aborted) {
                    onAbort();
                }
                else {
                    params.abortSignal.addEventListener("abort", onAbort, {
                        once: true,
                    });
                }
            }
            // Hook runner was already obtained earlier before tool creation
            const hookAgentId = sessionAgentId;
            let promptError = null;
            let preflightRecovery;
            let promptErrorSource = null;
            let skipPromptSubmission = false;
            try {
                const promptStartedAt = Date.now();
                // Run before_prompt_build hooks to allow plugins to inject prompt context.
                // Legacy compatibility: before_agent_start is also checked for context fields.
                let effectivePrompt = (0, bootstrap_budget_js_1.prependBootstrapPromptWarning)(params.prompt, bootstrapPromptWarning.lines, {
                    preserveExactPrompt: heartbeatPrompt,
                });
                if (userPromptPrefixText) {
                    effectivePrompt = `${userPromptPrefixText}\n\n${effectivePrompt}`;
                }
                const hookCtx = {
                    runId: params.runId,
                    agentId: hookAgentId,
                    sessionKey: params.sessionKey,
                    sessionId: params.sessionId,
                    workspaceDir: params.workspaceDir,
                    modelProviderId: params.model.provider,
                    modelId: params.model.id,
                    messageProvider: params.messageProvider ?? undefined,
                    trigger: params.trigger,
                    channelId: params.messageChannel ?? params.messageProvider ?? undefined,
                };
                const hookResult = await (0, attempt_prompt_helpers_js_1.resolvePromptBuildHookResult)({
                    prompt: params.prompt,
                    messages: activeSession.messages,
                    hookCtx,
                    hookRunner,
                    legacyBeforeAgentStartResult: params.legacyBeforeAgentStartResult,
                });
                {
                    if (hookResult?.prependContext) {
                        effectivePrompt = `${hookResult.prependContext}\n\n${effectivePrompt}`;
                        logger_js_1.log.debug(`hooks: prepended context to prompt (${hookResult.prependContext.length} chars)`);
                    }
                    const legacySystemPrompt = (0, string_coerce_js_2.normalizeOptionalString)(hookResult?.systemPrompt) ?? "";
                    if (legacySystemPrompt) {
                        (0, system_prompt_js_1.applySystemPromptOverrideToSession)(activeSession, legacySystemPrompt);
                        systemPromptText = legacySystemPrompt;
                        logger_js_1.log.debug(`hooks: applied systemPrompt override (${legacySystemPrompt.length} chars)`);
                    }
                    const prependedOrAppendedSystemPrompt = (0, attempt_thread_helpers_js_1.composeSystemPromptWithHookContext)({
                        baseSystemPrompt: systemPromptText,
                        prependSystemContext: (0, attempt_prompt_helpers_js_1.resolveAttemptPrependSystemContext)({
                            sessionKey: params.sessionKey,
                            trigger: params.trigger,
                            hookPrependSystemContext: hookResult?.prependSystemContext,
                        }),
                        appendSystemContext: hookResult?.appendSystemContext,
                    });
                    if (prependedOrAppendedSystemPrompt) {
                        const prependSystemLen = hookResult?.prependSystemContext?.trim().length ?? 0;
                        const appendSystemLen = hookResult?.appendSystemContext?.trim().length ?? 0;
                        (0, system_prompt_js_1.applySystemPromptOverrideToSession)(activeSession, prependedOrAppendedSystemPrompt);
                        systemPromptText = prependedOrAppendedSystemPrompt;
                        logger_js_1.log.debug(`hooks: applied prependSystemContext/appendSystemContext (${prependSystemLen}+${appendSystemLen} chars)`);
                    }
                }
                if (cacheObservabilityEnabled) {
                    const cacheObservation = (0, prompt_cache_observability_js_1.beginPromptCacheObservation)({
                        sessionId: params.sessionId,
                        sessionKey: params.sessionKey,
                        provider: params.provider,
                        modelId: params.modelId,
                        modelApi: params.model.api,
                        cacheRetention: effectivePromptCacheRetention,
                        streamStrategy,
                        transport: effectiveAgentTransport,
                        systemPrompt: systemPromptText,
                        toolNames: promptCacheToolNames,
                    });
                    promptCacheChangesForTurn = cacheObservation.changes;
                    cacheTrace?.recordStage("cache:state", {
                        options: {
                            snapshot: cacheObservation.snapshot,
                            previousCacheRead: cacheObservation.previousCacheRead ?? undefined,
                            changes: cacheObservation.changes?.map((change) => ({
                                code: change.code,
                                detail: change.detail,
                            })) ?? undefined,
                        },
                    });
                }
                const googlePromptCacheStreamFn = await (0, google_prompt_cache_js_1.prepareGooglePromptCacheStreamFn)({
                    apiKey: await (0, stream_resolution_js_1.resolveEmbeddedAgentApiKey)({
                        provider: params.provider,
                        resolvedApiKey: params.resolvedApiKey,
                        authStorage: params.authStorage,
                    }),
                    extraParams: effectiveExtraParams,
                    model: params.model,
                    modelId: params.modelId,
                    provider: params.provider,
                    sessionManager,
                    signal: runAbortController.signal,
                    streamFn: activeSession.agent.streamFn,
                    systemPrompt: systemPromptText,
                });
                if (googlePromptCacheStreamFn) {
                    activeSession.agent.streamFn = googlePromptCacheStreamFn;
                }
                const routingSummary = (0, provider_attribution_js_1.describeProviderRequestRoutingSummary)({
                    provider: params.provider,
                    api: params.model.api,
                    baseUrl: params.model.baseUrl,
                    capability: "llm",
                    transport: "stream",
                });
                logger_js_1.log.debug(`embedded run prompt start: runId=${params.runId} sessionId=${params.sessionId} ` +
                    routingSummary);
                cacheTrace?.recordStage("prompt:before", {
                    prompt: effectivePrompt,
                    messages: activeSession.messages,
                });
                // Repair orphaned trailing user messages so new prompts don't violate role ordering.
                const leafEntry = sessionManager.getLeafEntry();
                if (leafEntry?.type === "message" && leafEntry.message.role === "user") {
                    const orphanPromptMerge = (0, attempt_prompt_helpers_js_1.mergeOrphanedTrailingUserPrompt)({
                        prompt: effectivePrompt,
                        trigger: params.trigger,
                        leafMessage: leafEntry.message,
                    });
                    effectivePrompt = orphanPromptMerge.prompt;
                    if (leafEntry.parentId) {
                        sessionManager.branch(leafEntry.parentId);
                    }
                    else {
                        sessionManager.resetLeaf();
                    }
                    const sessionContext = sessionManager.buildSessionContext();
                    activeSession.agent.state.messages = sessionContext.messages;
                    const orphanRepairMessage = `${orphanPromptMerge.merged ? "Merged and removed" : "Removed"} orphaned user message ` +
                        `to prevent consecutive user turns. ` +
                        `runId=${params.runId} sessionId=${params.sessionId} trigger=${params.trigger}`;
                    if ((0, attempt_prompt_helpers_js_1.shouldWarnOnOrphanedUserRepair)(params.trigger)) {
                        logger_js_1.log.warn(orphanRepairMessage);
                    }
                    else {
                        logger_js_1.log.debug(orphanRepairMessage);
                    }
                }
                const transcriptLeafId = sessionManager.getLeafEntry()?.id ?? null;
                const heartbeatSummary = params.config && sessionAgentId
                    ? (0, heartbeat_summary_js_1.resolveHeartbeatSummaryForAgent)(params.config, sessionAgentId)
                    : undefined;
                try {
                    // Idempotent cleanup: prune old image blocks to limit context
                    // growth. Only mutates turns older than a few assistant replies;
                    // the delay also reduces prompt-cache churn.
                    const didPruneImages = (0, history_image_prune_js_1.pruneProcessedHistoryImages)(activeSession.messages);
                    if (didPruneImages) {
                        activeSession.agent.state.messages = activeSession.messages;
                    }
                    const filteredMessages = (0, heartbeat_filter_js_1.filterHeartbeatPairs)(activeSession.messages, heartbeatSummary?.ackMaxChars, heartbeatSummary?.prompt);
                    if (filteredMessages.length < activeSession.messages.length) {
                        activeSession.agent.state.messages = filteredMessages;
                    }
                    prePromptMessageCount = activeSession.messages.length;
                    // Detect and load images referenced in the prompt for vision-capable models.
                    // Images are prompt-local only (pi-like behavior).
                    const imageResult = await (0, images_js_1.detectAndLoadPromptImages)({
                        prompt: effectivePrompt,
                        workspaceDir: effectiveWorkspace,
                        model: params.model,
                        existingImages: params.images,
                        imageOrder: params.imageOrder,
                        maxBytes: constants_js_1.MAX_IMAGE_BYTES,
                        maxDimensionPx: (0, image_sanitization_js_1.resolveImageSanitizationLimits)(params.config).maxDimensionPx,
                        workspaceOnly: effectiveFsWorkspaceOnly,
                        // Enforce sandbox path restrictions when sandbox is enabled
                        sandbox: sandbox?.enabled && sandbox?.fsBridge
                            ? { root: sandbox.workspaceDir, bridge: sandbox.fsBridge }
                            : undefined,
                    });
                    cacheTrace?.recordStage("prompt:images", {
                        prompt: effectivePrompt,
                        messages: activeSession.messages,
                        note: `images: prompt=${imageResult.images.length}`,
                    });
                    // Diagnostic: log context sizes before prompt to help debug early overflow errors.
                    if (logger_js_1.log.isEnabled("debug")) {
                        const msgCount = activeSession.messages.length;
                        const systemLen = systemPromptText?.length ?? 0;
                        const promptLen = effectivePrompt.length;
                        const sessionSummary = summarizeSessionContext(activeSession.messages);
                        logger_js_1.log.debug(`[context-diag] pre-prompt: sessionKey=${params.sessionKey ?? params.sessionId} ` +
                            `messages=${msgCount} roleCounts=${sessionSummary.roleCounts} ` +
                            `historyTextChars=${sessionSummary.totalTextChars} ` +
                            `maxMessageTextChars=${sessionSummary.maxMessageTextChars} ` +
                            `historyImageBlocks=${sessionSummary.totalImageBlocks} ` +
                            `systemPromptChars=${systemLen} promptChars=${promptLen} ` +
                            `promptImages=${imageResult.images.length} ` +
                            `provider=${params.provider}/${params.modelId} sessionFile=${params.sessionFile}`);
                    }
                    if (hookRunner?.hasHooks("llm_input")) {
                        hookRunner
                            .runLlmInput({
                            runId: params.runId,
                            sessionId: params.sessionId,
                            provider: params.provider,
                            model: params.modelId,
                            systemPrompt: systemPromptText,
                            prompt: effectivePrompt,
                            historyMessages: activeSession.messages,
                            imagesCount: imageResult.images.length,
                        }, {
                            runId: params.runId,
                            agentId: hookAgentId,
                            sessionKey: params.sessionKey,
                            sessionId: params.sessionId,
                            workspaceDir: params.workspaceDir,
                            messageProvider: params.messageProvider ?? undefined,
                            trigger: params.trigger,
                            channelId: params.messageChannel ?? params.messageProvider ?? undefined,
                        })
                            .catch((err) => {
                            logger_js_1.log.warn(`llm_input hook failed: ${String(err)}`);
                        });
                    }
                    const reserveTokens = settingsManager.getCompactionReserveTokens();
                    const contextTokenBudget = params.contextTokenBudget ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS;
                    const preemptiveCompaction = params.contextEngine?.info?.ownsCompaction === true
                        ? {
                            route: "fits",
                            shouldCompact: false,
                            estimatedPromptTokens: 0,
                            promptBudgetBeforeReserve: 0,
                            overflowTokens: 0,
                            toolResultReducibleChars: 0,
                            effectiveReserveTokens: reserveTokens,
                        }
                        : (0, preemptive_compaction_js_1.shouldPreemptivelyCompactBeforePrompt)({
                            messages: activeSession.messages,
                            systemPrompt: systemPromptText,
                            prompt: effectivePrompt,
                            contextTokenBudget,
                            reserveTokens,
                            toolResultMaxChars: (0, tool_result_truncation_js_1.resolveLiveToolResultMaxChars)({
                                contextWindowTokens: contextTokenBudget,
                                cfg: params.config,
                                agentId: sessionAgentId,
                            }),
                        });
                    if (preemptiveCompaction.route === "truncate_tool_results_only") {
                        const toolResultMaxChars = (0, tool_result_truncation_js_1.resolveLiveToolResultMaxChars)({
                            contextWindowTokens: contextTokenBudget,
                            cfg: params.config,
                            agentId: sessionAgentId,
                        });
                        const truncationResult = (0, tool_result_truncation_js_1.truncateOversizedToolResultsInSessionManager)({
                            sessionManager,
                            contextWindowTokens: contextTokenBudget,
                            maxCharsOverride: toolResultMaxChars,
                            sessionFile: params.sessionFile,
                            sessionId: params.sessionId,
                            sessionKey: params.sessionKey,
                        });
                        if (truncationResult.truncated) {
                            preflightRecovery = {
                                route: "truncate_tool_results_only",
                                handled: true,
                                truncatedCount: truncationResult.truncatedCount,
                            };
                            logger_js_1.log.info(`[context-overflow-precheck] early tool-result truncation succeeded for ` +
                                `${params.provider}/${params.modelId} route=${preemptiveCompaction.route} ` +
                                `truncatedCount=${truncationResult.truncatedCount} ` +
                                `estimatedPromptTokens=${preemptiveCompaction.estimatedPromptTokens} ` +
                                `promptBudgetBeforeReserve=${preemptiveCompaction.promptBudgetBeforeReserve} ` +
                                `overflowTokens=${preemptiveCompaction.overflowTokens} ` +
                                `toolResultReducibleChars=${preemptiveCompaction.toolResultReducibleChars} ` +
                                `effectiveReserveTokens=${preemptiveCompaction.effectiveReserveTokens} ` +
                                `sessionFile=${params.sessionFile}`);
                            skipPromptSubmission = true;
                        }
                        if (!skipPromptSubmission) {
                            logger_js_1.log.warn(`[context-overflow-precheck] early tool-result truncation did not help for ` +
                                `${params.provider}/${params.modelId}; falling back to compaction ` +
                                `reason=${truncationResult.reason ?? "unknown"} sessionFile=${params.sessionFile}`);
                            preflightRecovery = { route: "compact_only" };
                            promptError = new Error(preemptive_compaction_js_1.PREEMPTIVE_OVERFLOW_ERROR_TEXT);
                            promptErrorSource = "precheck";
                            skipPromptSubmission = true;
                        }
                    }
                    if (preemptiveCompaction.shouldCompact) {
                        preflightRecovery =
                            preemptiveCompaction.route === "compact_then_truncate"
                                ? { route: "compact_then_truncate" }
                                : { route: "compact_only" };
                        promptError = new Error(preemptive_compaction_js_1.PREEMPTIVE_OVERFLOW_ERROR_TEXT);
                        promptErrorSource = "precheck";
                        logger_js_1.log.warn(`[context-overflow-precheck] sessionKey=${params.sessionKey ?? params.sessionId} ` +
                            `provider=${params.provider}/${params.modelId} ` +
                            `route=${preemptiveCompaction.route} ` +
                            `estimatedPromptTokens=${preemptiveCompaction.estimatedPromptTokens} ` +
                            `promptBudgetBeforeReserve=${preemptiveCompaction.promptBudgetBeforeReserve} ` +
                            `overflowTokens=${preemptiveCompaction.overflowTokens} ` +
                            `toolResultReducibleChars=${preemptiveCompaction.toolResultReducibleChars} ` +
                            `reserveTokens=${reserveTokens} ` +
                            `effectiveReserveTokens=${preemptiveCompaction.effectiveReserveTokens} ` +
                            `sessionFile=${params.sessionFile}`);
                        skipPromptSubmission = true;
                    }
                    if (!skipPromptSubmission) {
                        finalPromptText = effectivePrompt;
                        const btwSnapshotMessages = activeSession.messages.slice(-MAX_BTW_SNAPSHOT_MESSAGES);
                        (0, runs_js_1.updateActiveEmbeddedRunSnapshot)(params.sessionId, {
                            transcriptLeafId,
                            messages: btwSnapshotMessages,
                            inFlightPrompt: effectivePrompt,
                        });
                        // Only pass images option if there are actually images to pass
                        // This avoids potential issues with models that don't expect the images parameter
                        if (imageResult.images.length > 0) {
                            await abortable(activeSession.prompt(effectivePrompt, { images: imageResult.images }));
                        }
                        else {
                            await abortable(activeSession.prompt(effectivePrompt));
                        }
                    }
                }
                catch (err) {
                    yieldAborted =
                        yieldDetected &&
                            (0, abort_js_1.isRunnerAbortError)(err) &&
                            err instanceof Error &&
                            err.cause === "sessions_yield";
                    if (yieldAborted) {
                        aborted = false;
                        await (0, attempt_sessions_yield_js_1.waitForSessionsYieldAbortSettle)({
                            settlePromise: yieldAbortSettled,
                            runId: params.runId,
                            sessionId: params.sessionId,
                        });
                        (0, attempt_sessions_yield_js_1.stripSessionsYieldArtifacts)(activeSession);
                        if (yieldMessage) {
                            await (0, attempt_sessions_yield_js_1.persistSessionsYieldContextMessage)(activeSession, yieldMessage);
                        }
                    }
                    else {
                        promptError = err;
                        promptErrorSource = "prompt";
                    }
                }
                finally {
                    logger_js_1.log.debug(`embedded run prompt end: runId=${params.runId} sessionId=${params.sessionId} durationMs=${Date.now() - promptStartedAt}`);
                }
                // Capture snapshot before compaction wait so we have complete messages if timeout occurs
                // Check compaction state before and after to avoid race condition where compaction starts during capture
                // Use session state (not subscription) for snapshot decisions - need instantaneous compaction status
                const wasCompactingBefore = activeSession.isCompacting;
                const snapshot = activeSession.messages.slice();
                const wasCompactingAfter = activeSession.isCompacting;
                // Only trust snapshot if compaction wasn't running before or after capture
                const preCompactionSnapshot = wasCompactingBefore || wasCompactingAfter ? null : snapshot;
                const preCompactionSessionId = activeSession.sessionId;
                const COMPACTION_RETRY_AGGREGATE_TIMEOUT_MS = 60000;
                try {
                    // Flush buffered block replies before waiting for compaction so the
                    // user receives the assistant response immediately.  Without this,
                    // coalesced/buffered blocks stay in the pipeline until compaction
                    // finishes — which can take minutes on large contexts (#35074).
                    if (params.onBlockReplyFlush) {
                        await params.onBlockReplyFlush();
                    }
                    // Skip compaction wait when yield aborted the run — the signal is
                    // already tripped and abortable() would immediately reject.
                    const compactionRetryWait = yieldAborted
                        ? { timedOut: false }
                        : await (0, compaction_retry_aggregate_timeout_js_1.waitForCompactionRetryWithAggregateTimeout)({
                            waitForCompactionRetry,
                            abortable,
                            aggregateTimeoutMs: COMPACTION_RETRY_AGGREGATE_TIMEOUT_MS,
                            isCompactionStillInFlight: isCompactionInFlight,
                        });
                    if (compactionRetryWait.timedOut) {
                        timedOutDuringCompaction = true;
                        if (!isProbeSession) {
                            logger_js_1.log.warn(`compaction retry aggregate timeout (${COMPACTION_RETRY_AGGREGATE_TIMEOUT_MS}ms): ` +
                                `proceeding with pre-compaction state runId=${params.runId} sessionId=${params.sessionId}`);
                        }
                    }
                }
                catch (err) {
                    if ((0, abort_js_1.isRunnerAbortError)(err)) {
                        if (!promptError) {
                            promptError = err;
                            promptErrorSource = "compaction";
                        }
                        if (!isProbeSession) {
                            logger_js_1.log.debug(`compaction wait aborted: runId=${params.runId} sessionId=${params.sessionId}`);
                        }
                    }
                    else {
                        throw err;
                    }
                }
                // Check if ANY compaction occurred during the entire attempt (prompt + retry).
                // Using a cumulative count (> 0) instead of a delta check avoids missing
                // compactions that complete during activeSession.prompt() before the delta
                // baseline is sampled.
                const compactionOccurredThisAttempt = getCompactionCount() > 0;
                // Append cache-TTL timestamp AFTER prompt + compaction retry completes.
                // Previously this was before the prompt, which caused a custom entry to be
                // inserted between compaction and the next prompt — breaking the
                // prepareCompaction() guard that checks the last entry type, leading to
                // double-compaction. See: https://github.com/openclaw/openclaw/issues/9282
                // Skip when timed out during compaction — session state may be inconsistent.
                // Also skip when compaction ran this attempt — appending a custom entry
                // after compaction would break the guard again. See: #28491
                (0, attempt_thread_helpers_js_1.appendAttemptCacheTtlIfNeeded)({
                    sessionManager,
                    timedOutDuringCompaction,
                    compactionOccurredThisAttempt,
                    config: params.config,
                    provider: params.provider,
                    modelId: params.modelId,
                    modelApi: params.model.api,
                    isCacheTtlEligibleProvider: cache_ttl_js_1.isCacheTtlEligibleProvider,
                });
                // If timeout occurred during compaction, use pre-compaction snapshot when available
                // (compaction restructures messages but does not add user/assistant turns).
                const snapshotSelection = (0, compaction_timeout_js_1.selectCompactionTimeoutSnapshot)({
                    timedOutDuringCompaction,
                    preCompactionSnapshot,
                    preCompactionSessionId,
                    currentSnapshot: activeSession.messages.slice(),
                    currentSessionId: activeSession.sessionId,
                });
                if (timedOutDuringCompaction) {
                    if (!isProbeSession) {
                        logger_js_1.log.warn(`using ${snapshotSelection.source} snapshot: timed out during compaction runId=${params.runId} sessionId=${params.sessionId}`);
                    }
                }
                messagesSnapshot = snapshotSelection.messagesSnapshot;
                sessionIdUsed = snapshotSelection.sessionIdUsed;
                lastAssistant = messagesSnapshot
                    .slice()
                    .toReversed()
                    .find((m) => m.role === "assistant");
                currentAttemptAssistant = (0, attempt_context_engine_helpers_js_2.findCurrentAttemptAssistantMessage)({
                    messagesSnapshot,
                    prePromptMessageCount,
                });
                attemptUsage = getUsageTotals();
                cacheBreak = cacheObservabilityEnabled
                    ? (0, prompt_cache_observability_js_1.completePromptCacheObservation)({
                        sessionId: params.sessionId,
                        sessionKey: params.sessionKey,
                        usage: attemptUsage,
                    })
                    : null;
                const lastCallUsage = (0, usage_js_1.normalizeUsage)(currentAttemptAssistant?.usage);
                const promptCacheObservation = cacheObservabilityEnabled &&
                    (cacheBreak || promptCacheChangesForTurn || typeof attemptUsage?.cacheRead === "number")
                    ? {
                        broke: Boolean(cacheBreak),
                        ...(typeof cacheBreak?.previousCacheRead === "number"
                            ? { previousCacheRead: cacheBreak.previousCacheRead }
                            : {}),
                        ...(typeof cacheBreak?.cacheRead === "number"
                            ? { cacheRead: cacheBreak.cacheRead }
                            : typeof attemptUsage?.cacheRead === "number"
                                ? { cacheRead: attemptUsage.cacheRead }
                                : {}),
                        changes: cacheBreak?.changes ?? promptCacheChangesForTurn,
                    }
                    : undefined;
                const fallbackLastCacheTouchAt = (0, cache_ttl_js_1.readLastCacheTtlTimestamp)(sessionManager, {
                    provider: params.provider,
                    modelId: params.modelId,
                });
                promptCache = (0, attempt_context_engine_helpers_js_2.buildContextEnginePromptCacheInfo)({
                    retention: effectivePromptCacheRetention,
                    lastCallUsage,
                    observation: promptCacheObservation,
                    lastCacheTouchAt: (0, attempt_context_engine_helpers_js_2.resolvePromptCacheTouchTimestamp)({
                        lastCallUsage,
                        assistantTimestamp: currentAttemptAssistant?.timestamp,
                        fallbackLastCacheTouchAt,
                    }),
                });
                if (promptError && promptErrorSource === "prompt" && !compactionOccurredThisAttempt) {
                    try {
                        sessionManager.appendCustomEntry("openclaw:prompt-error", {
                            timestamp: Date.now(),
                            runId: params.runId,
                            sessionId: params.sessionId,
                            provider: params.provider,
                            model: params.modelId,
                            api: params.model.api,
                            error: (0, errors_js_1.formatErrorMessage)(promptError),
                        });
                    }
                    catch (entryErr) {
                        logger_js_1.log.warn(`failed to persist prompt error entry: ${String(entryErr)}`);
                    }
                }
                // Let the active context engine run its post-turn lifecycle.
                if (params.contextEngine) {
                    const afterTurnRuntimeContext = (0, attempt_prompt_helpers_js_1.buildAfterTurnRuntimeContextFromUsage)({
                        attempt: params,
                        workspaceDir: effectiveWorkspace,
                        agentDir,
                        tokenBudget: params.contextTokenBudget,
                        lastCallUsage,
                        promptCache,
                    });
                    await (0, attempt_context_engine_helpers_js_2.finalizeAttemptContextEngineTurn)({
                        contextEngine: params.contextEngine,
                        promptError: Boolean(promptError),
                        aborted,
                        yieldAborted,
                        sessionIdUsed,
                        sessionKey: params.sessionKey,
                        sessionFile: params.sessionFile,
                        messagesSnapshot,
                        prePromptMessageCount,
                        tokenBudget: params.contextTokenBudget,
                        runtimeContext: afterTurnRuntimeContext,
                        runMaintenance: async (contextParams) => await (0, context_engine_maintenance_js_1.runContextEngineMaintenance)({
                            contextEngine: contextParams.contextEngine,
                            sessionId: contextParams.sessionId,
                            sessionKey: contextParams.sessionKey,
                            sessionFile: contextParams.sessionFile,
                            reason: contextParams.reason,
                            sessionManager: contextParams.sessionManager,
                            runtimeContext: contextParams.runtimeContext,
                        }),
                        sessionManager,
                        warn: (message) => logger_js_1.log.warn(message),
                    });
                }
                if ((0, attempt_thread_helpers_js_1.shouldPersistCompletedBootstrapTurn)({
                    shouldRecordCompletedBootstrapTurn,
                    promptError,
                    aborted,
                    timedOutDuringCompaction,
                    compactionOccurredThisAttempt,
                })) {
                    try {
                        sessionManager.appendCustomEntry(bootstrap_files_js_1.FULL_BOOTSTRAP_COMPLETED_CUSTOM_TYPE, {
                            timestamp: Date.now(),
                            runId: params.runId,
                            sessionId: params.sessionId,
                        });
                    }
                    catch (entryErr) {
                        logger_js_1.log.warn(`failed to persist bootstrap completion entry: ${String(entryErr)}`);
                    }
                }
                cacheTrace?.recordStage("session:after", {
                    messages: messagesSnapshot,
                    note: timedOutDuringCompaction
                        ? "compaction timeout"
                        : promptError
                            ? "prompt error"
                            : undefined,
                });
                anthropicPayloadLogger?.recordUsage(messagesSnapshot, promptError);
                // Run agent_end hooks to allow plugins to analyze the conversation
                // This is fire-and-forget, so we don't await
                // Run even on compaction timeout so plugins can log/cleanup
                if (hookRunner?.hasHooks("agent_end")) {
                    hookRunner
                        .runAgentEnd({
                        messages: messagesSnapshot,
                        success: !aborted && !promptError,
                        error: promptError ? (0, errors_js_1.formatErrorMessage)(promptError) : undefined,
                        durationMs: Date.now() - promptStartedAt,
                    }, {
                        runId: params.runId,
                        agentId: hookAgentId,
                        sessionKey: params.sessionKey,
                        sessionId: params.sessionId,
                        workspaceDir: params.workspaceDir,
                        messageProvider: params.messageProvider ?? undefined,
                        trigger: params.trigger,
                        channelId: params.messageChannel ?? params.messageProvider ?? undefined,
                    })
                        .catch((err) => {
                        logger_js_1.log.warn(`agent_end hook failed: ${err}`);
                    });
                }
            }
            finally {
                clearTimeout(abortTimer);
                if (abortWarnTimer) {
                    clearTimeout(abortWarnTimer);
                }
                if (!isProbeSession && (aborted || timedOut) && !timedOutDuringCompaction) {
                    logger_js_1.log.debug(`run cleanup: runId=${params.runId} sessionId=${params.sessionId} aborted=${aborted} timedOut=${timedOut}`);
                }
                try {
                    unsubscribe();
                }
                catch (err) {
                    // unsubscribe() should never throw; if it does, it indicates a serious bug.
                    // Log at error level to ensure visibility, but don't rethrow in finally block
                    // as it would mask any exception from the try block above.
                    logger_js_1.log.error(`CRITICAL: unsubscribe failed, possible resource leak: runId=${params.runId} ${String(err)}`);
                }
                if (params.replyOperation) {
                    params.replyOperation.detachBackend(queueHandle);
                }
                (0, runs_js_1.clearActiveEmbeddedRun)(params.sessionId, queueHandle, params.sessionKey);
                params.abortSignal?.removeEventListener?.("abort", onAbort);
            }
            const toolMetasNormalized = toolMetas
                .filter((entry) => typeof entry.toolName === "string" && entry.toolName.trim().length > 0)
                .map((entry) => ({ toolName: entry.toolName, meta: entry.meta }));
            if (cacheObservabilityEnabled) {
                if (cacheBreak) {
                    const changeSummary = cacheBreak.changes?.map((change) => `${change.code}(${change.detail})`).join(", ") ??
                        "no tracked cache input change";
                    logger_js_1.log.warn(`[prompt-cache] cache read dropped ${cacheBreak.previousCacheRead} -> ${cacheBreak.cacheRead} ` +
                        `for ${params.provider}/${params.modelId} via ${streamStrategy}; ${changeSummary}`);
                    cacheTrace?.recordStage("cache:result", {
                        options: {
                            previousCacheRead: cacheBreak.previousCacheRead,
                            cacheRead: cacheBreak.cacheRead,
                            changes: cacheBreak.changes?.map((change) => ({
                                code: change.code,
                                detail: change.detail,
                            })) ?? undefined,
                        },
                    });
                }
                else if (cacheTrace && promptCacheChangesForTurn) {
                    cacheTrace.recordStage("cache:result", {
                        note: "state changed without a cache-read break",
                        options: {
                            cacheRead: attemptUsage?.cacheRead ?? 0,
                            changes: promptCacheChangesForTurn.map((change) => ({
                                code: change.code,
                                detail: change.detail,
                            })),
                        },
                    });
                }
                else if (cacheTrace) {
                    cacheTrace.recordStage("cache:result", {
                        note: "stable cache inputs",
                        options: {
                            cacheRead: attemptUsage?.cacheRead ?? 0,
                        },
                    });
                }
            }
            if (hookRunner?.hasHooks("llm_output")) {
                hookRunner
                    .runLlmOutput({
                    runId: params.runId,
                    sessionId: params.sessionId,
                    provider: params.provider,
                    model: params.modelId,
                    assistantTexts,
                    lastAssistant,
                    usage: attemptUsage,
                }, {
                    runId: params.runId,
                    agentId: hookAgentId,
                    sessionKey: params.sessionKey,
                    sessionId: params.sessionId,
                    workspaceDir: params.workspaceDir,
                    messageProvider: params.messageProvider ?? undefined,
                    trigger: params.trigger,
                    channelId: params.messageChannel ?? params.messageProvider ?? undefined,
                })
                    .catch((err) => {
                    logger_js_1.log.warn(`llm_output hook failed: ${String(err)}`);
                });
            }
            const observedReplayMetadata = (0, incomplete_turn_js_1.buildAttemptReplayMetadata)({
                toolMetas: toolMetasNormalized,
                didSendViaMessagingTool: didSendViaMessagingTool(),
                successfulCronAdds: getSuccessfulCronAdds(),
            });
            const replayMetadata = (0, replay_state_js_1.replayMetadataFromState)((0, replay_state_js_1.observeReplayMetadata)(getReplayState(), observedReplayMetadata));
            return {
                replayMetadata,
                itemLifecycle: getItemLifecycle(),
                setTerminalLifecycleMeta,
                aborted,
                externalAbort,
                timedOut,
                idleTimedOut,
                timedOutDuringCompaction,
                promptError,
                promptErrorSource,
                preflightRecovery,
                sessionIdUsed,
                bootstrapPromptWarningSignaturesSeen: bootstrapPromptWarning.warningSignaturesSeen,
                bootstrapPromptWarningSignature: bootstrapPromptWarning.signature,
                systemPromptReport,
                finalPromptText,
                messagesSnapshot,
                assistantTexts,
                toolMetas: toolMetasNormalized,
                lastAssistant,
                currentAttemptAssistant,
                lastToolError: getLastToolError?.(),
                didSendViaMessagingTool: didSendViaMessagingTool(),
                messagingToolSentTexts: getMessagingToolSentTexts(),
                messagingToolSentMediaUrls: getMessagingToolSentMediaUrls(),
                messagingToolSentTargets: getMessagingToolSentTargets(),
                successfulCronAdds: getSuccessfulCronAdds(),
                cloudCodeAssistFormatError: Boolean(lastAssistant?.errorMessage && (0, pi_embedded_helpers_js_1.isCloudCodeAssistFormatError)(lastAssistant.errorMessage)),
                attemptUsage,
                promptCache,
                compactionCount: getCompactionCount(),
                // Client tool call detected (OpenResponses hosted tools)
                clientToolCall: clientToolCallDetected ?? undefined,
                yieldDetected: yieldDetected || undefined,
            };
        }
        finally {
            // Always tear down the session (and release the lock) before we leave this attempt.
            //
            // BUGFIX: Wait for the agent to be truly idle before flushing pending tool results.
            // pi-agent-core's auto-retry resolves waitForRetry() on assistant message receipt,
            // *before* tool execution completes in the retried agent loop. Without this wait,
            // flushPendingToolResults() fires while tools are still executing, inserting
            // synthetic "missing tool result" errors and causing silent agent failures.
            // See: https://github.com/openclaw/openclaw/issues/8643
            await (0, attempt_subscription_cleanup_js_1.cleanupEmbeddedAttemptResources)({
                removeToolResultContextGuard,
                flushPendingToolResultsAfterIdle: wait_for_idle_before_flush_js_1.flushPendingToolResultsAfterIdle,
                session,
                sessionManager,
                releaseWsSession: openai_ws_stream_js_1.releaseWsSession,
                sessionId: params.sessionId,
                bundleLspRuntime,
                sessionLock,
            });
        }
    }
    finally {
        restoreSkillEnv?.();
    }
}
