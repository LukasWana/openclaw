"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACP_SPAWN_SESSION_ACCEPTED_NOTE = exports.ACP_SPAWN_ACCEPTED_NOTE = exports.ACP_SPAWN_ERROR_CODES = exports.ACP_SPAWN_STREAM_TARGETS = exports.ACP_SPAWN_SANDBOX_MODES = exports.ACP_SPAWN_MODES = void 0;
exports.isSpawnAcpAcceptedResult = isSpawnAcpAcceptedResult;
exports.resolveAcpSpawnRuntimePolicyError = resolveAcpSpawnRuntimePolicyError;
exports.spawnAcpDirect = spawnAcpDirect;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const manager_js_1 = require("../acp/control-plane/manager.js");
const spawn_js_1 = require("../acp/control-plane/spawn.js");
const policy_js_1 = require("../acp/policy.js");
const session_identifiers_js_1 = require("../acp/runtime/session-identifiers.js");
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const index_js_1 = require("../channels/plugins/index.js");
const thread_binding_api_js_1 = require("../channels/plugins/thread-binding-api.js");
const thread_bindings_messages_js_1 = require("../channels/thread-bindings-messages.js");
const thread_bindings_policy_js_1 = require("../channels/thread-bindings-policy.js");
const parse_duration_js_1 = require("../cli/parse-duration.js");
const config_js_1 = require("../config/config.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_js_1 = require("../config/sessions/store.js");
const transcript_js_1 = require("../config/sessions/transcript.js");
const call_js_1 = require("../gateway/call.js");
const heartbeat_wake_js_1 = require("../infra/heartbeat-wake.js");
const conversation_id_js_1 = require("../infra/outbound/conversation-id.js");
const session_binding_normalization_js_1 = require("../infra/outbound/session-binding-normalization.js");
const session_binding_service_js_1 = require("../infra/outbound/session-binding-service.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const task_executor_js_1 = require("../tasks/task-executor.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const acp_spawn_parent_stream_js_1 = require("./acp-spawn-parent-stream.js");
const agent_scope_js_1 = require("./agent-scope.js");
const runtime_status_js_1 = require("./sandbox/runtime-status.js");
const spawned_context_js_1 = require("./spawned-context.js");
const sessions_helpers_js_1 = require("./tools/sessions-helpers.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/acp-spawn");
exports.ACP_SPAWN_MODES = ["run", "session"];
exports.ACP_SPAWN_SANDBOX_MODES = ["inherit", "require"];
exports.ACP_SPAWN_STREAM_TARGETS = ["parent"];
exports.ACP_SPAWN_ERROR_CODES = [
    "acp_disabled",
    "requester_session_required",
    "runtime_policy",
    "thread_required",
    "target_agent_required",
    "agent_forbidden",
    "cwd_resolution_failed",
    "thread_binding_invalid",
    "spawn_failed",
    "dispatch_failed",
];
function isSpawnAcpAcceptedResult(result) {
    return result.status === "accepted";
}
exports.ACP_SPAWN_ACCEPTED_NOTE = "initial ACP task queued in isolated session; follow-ups continue in the bound thread.";
exports.ACP_SPAWN_SESSION_ACCEPTED_NOTE = "thread-bound ACP session stays active after this task; continue in-thread for follow-ups.";
function resolveAcpSpawnRuntimePolicyError(params) {
    const sandboxMode = params.sandbox === "require" ? "require" : "inherit";
    const requesterRuntime = (0, runtime_status_js_1.resolveSandboxRuntimeStatus)({
        cfg: params.cfg,
        sessionKey: params.requesterSessionKey,
    });
    const requesterSandboxed = params.requesterSandboxed === true || requesterRuntime.sandboxed;
    if (requesterSandboxed) {
        return 'Sandboxed sessions cannot spawn ACP sessions because runtime="acp" runs on the host. Use runtime="subagent" from sandboxed sessions.';
    }
    if (sandboxMode === "require") {
        return 'sessions_spawn sandbox="require" is unsupported for runtime="acp" because ACP sessions run outside the sandbox. Use runtime="subagent" or sandbox="inherit".';
    }
    return undefined;
}
function resolvePlacementWithoutChannelPlugin(params) {
    switch (params.channel) {
        case "discord":
        case "matrix":
            return params.capabilities.placements.includes("child") ? "child" : "current";
        case "line":
        case "telegram":
            return "current";
    }
    return params.capabilities.placements.includes("child") ? "child" : "current";
}
function normalizeLineConversationIdFallback(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!trimmed) {
        return undefined;
    }
    const normalized = trimmed.match(/^line:(?:(?:user|group|room):)?(.+)$/i)?.[1]?.trim() ?? trimmed;
    return normalized ? normalized : undefined;
}
function normalizeTelegramConversationIdFallback(params) {
    const explicitGroupId = (0, string_coerce_js_1.normalizeOptionalString)(params.groupId);
    const explicitThreadId = params.threadId != null ? (0, string_coerce_js_1.normalizeOptionalString)(String(params.threadId)) : undefined;
    if (explicitGroupId &&
        explicitThreadId &&
        /^-?\d+$/.test(explicitGroupId) &&
        /^\d+$/.test(explicitThreadId)) {
        return `${explicitGroupId}:topic:${explicitThreadId}`;
    }
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(params.to) ?? "";
    if (!trimmed) {
        return undefined;
    }
    const normalized = trimmed.replace(/^telegram:(?:group:|channel:|direct:)?/i, "");
    const topicMatch = /^(-?\d+):topic:(\d+)$/i.exec(normalized);
    if (topicMatch?.[1] && topicMatch[2]) {
        return `${topicMatch[1]}:topic:${topicMatch[2]}`;
    }
    return /^-?\d+$/.test(normalized) ? normalized : undefined;
}
const threadBindingFallbackConversationResolvers = {
    line: (params) => normalizeLineConversationIdFallback(params.groupId ?? params.to),
    telegram: (params) => normalizeTelegramConversationIdFallback(params),
};
function resolvePluginConversationRefForThreadBinding(params) {
    const resolverParams = {
        // Keep the live delivery target authoritative; conversationId is only a fallback hint.
        to: params.to,
        conversationId: params.groupId ?? params.to,
        threadId: params.threadId,
        isGroup: true,
    };
    const loadedPluginConversation = (0, index_js_1.getLoadedChannelPlugin)(params.channelId)?.messaging?.resolveInboundConversation?.(resolverParams);
    const bundledApiConversation = loadedPluginConversation === undefined
        ? (0, thread_binding_api_js_1.resolveBundledChannelThreadBindingInboundConversation)({
            channelId: params.channelId,
            ...resolverParams,
        })
        : undefined;
    const resolvedConversation = loadedPluginConversation ??
        (bundledApiConversation !== undefined
            ? bundledApiConversation
            : (0, index_js_1.getChannelPlugin)(params.channelId)?.messaging?.resolveInboundConversation?.(resolverParams));
    const conversationId = (0, string_coerce_js_1.normalizeOptionalString)(resolvedConversation?.conversationId);
    if (!conversationId) {
        return null;
    }
    return (0, session_binding_normalization_js_1.normalizeConversationTargetRef)({
        conversationId,
        parentConversationId: resolvedConversation?.parentConversationId,
    });
}
function resolveSpawnMode(params) {
    if (params.requestedMode === "run" || params.requestedMode === "session") {
        return params.requestedMode;
    }
    // Thread-bound spawns should default to persistent sessions.
    return params.threadRequested ? "session" : "run";
}
function resolveAcpSessionMode(mode) {
    return mode === "session" ? "persistent" : "oneshot";
}
function isHeartbeatEnabledForSessionAgent(params) {
    if (!(0, heartbeat_wake_js_1.areHeartbeatsEnabled)()) {
        return false;
    }
    const requesterAgentId = (0, session_key_js_1.parseAgentSessionKey)(params.sessionKey)?.agentId;
    if (!requesterAgentId) {
        return true;
    }
    const agentEntries = params.cfg.agents?.list ?? [];
    const hasExplicitHeartbeatAgents = agentEntries.some((entry) => Boolean(entry?.heartbeat));
    const enabledByPolicy = hasExplicitHeartbeatAgents
        ? agentEntries.some((entry) => Boolean(entry?.heartbeat) && (0, session_key_js_1.normalizeAgentId)(entry?.id) === requesterAgentId)
        : requesterAgentId === (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg);
    if (!enabledByPolicy) {
        return false;
    }
    const heartbeatEvery = (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, requesterAgentId)?.heartbeat?.every ??
        params.cfg.agents?.defaults?.heartbeat?.every ??
        heartbeat_js_1.DEFAULT_HEARTBEAT_EVERY;
    const trimmedEvery = (0, string_coerce_js_1.normalizeOptionalString)(heartbeatEvery) ?? "";
    if (!trimmedEvery) {
        return false;
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(trimmedEvery, { defaultUnit: "m" }) > 0;
    }
    catch {
        return false;
    }
}
function resolveHeartbeatConfigForAgent(params) {
    const defaults = params.cfg.agents?.defaults?.heartbeat;
    const overrides = (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId)?.heartbeat;
    if (!defaults && !overrides) {
        return undefined;
    }
    return {
        ...defaults,
        ...overrides,
    };
}
function hasSessionLocalHeartbeatRelayRoute(params) {
    const scope = params.cfg.session?.scope ?? "per-sender";
    if (scope === "global") {
        return false;
    }
    const heartbeat = resolveHeartbeatConfigForAgent({
        cfg: params.cfg,
        agentId: params.requesterAgentId,
    });
    if ((heartbeat?.target ?? "none") !== "last") {
        return false;
    }
    // Explicit delivery overrides are not session-local and can route updates
    // to unrelated destinations (for example a pinned ops channel).
    if ((0, string_coerce_js_1.normalizeOptionalString)(heartbeat?.to)) {
        return false;
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(heartbeat?.accountId)) {
        return false;
    }
    const storePath = (0, paths_js_1.resolveStorePath)(params.cfg.session?.store, {
        agentId: params.requesterAgentId,
    });
    const sessionStore = (0, store_js_1.loadSessionStore)(storePath);
    const parentEntry = sessionStore[params.parentSessionKey];
    const parentDeliveryContext = (0, delivery_context_js_1.deliveryContextFromSession)(parentEntry);
    return Boolean(parentDeliveryContext?.channel && parentDeliveryContext.to);
}
function resolveTargetAcpAgentId(params) {
    const requested = normalizeOptionalAgentId(params.requestedAgentId);
    if (requested) {
        return { ok: true, agentId: requested };
    }
    const configuredDefault = normalizeOptionalAgentId(params.cfg.acp?.defaultAgent);
    if (configuredDefault) {
        return { ok: true, agentId: configuredDefault };
    }
    return {
        ok: false,
        error: "ACP target agent is not configured. Pass `agentId` in `sessions_spawn` or set `acp.defaultAgent` in config.",
    };
}
function normalizeOptionalAgentId(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!trimmed) {
        return undefined;
    }
    return (0, session_key_js_1.normalizeAgentId)(trimmed);
}
function summarizeError(err) {
    if (err instanceof Error) {
        return err.message;
    }
    if (typeof err === "string") {
        return err;
    }
    return "error";
}
function createAcpSpawnFailure(params) {
    return {
        status: params.status,
        errorCode: params.errorCode,
        error: params.error,
        ...(params.childSessionKey ? { childSessionKey: params.childSessionKey } : {}),
    };
}
function isMissingPathError(error) {
    const code = error instanceof Error ? error.code : undefined;
    return code === "ENOENT" || code === "ENOTDIR";
}
async function resolveRuntimeCwdForAcpSpawn(params) {
    if (!params.resolvedCwd) {
        return undefined;
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(params.explicitCwd)) {
        return params.resolvedCwd;
    }
    try {
        await promises_1.default.access(params.resolvedCwd);
        return params.resolvedCwd;
    }
    catch (error) {
        if (isMissingPathError(error)) {
            return undefined;
        }
        throw error;
    }
}
function resolveRequesterInternalSessionKey(params) {
    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(params.cfg);
    const requesterSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSessionKey);
    return requesterSessionKey
        ? (0, sessions_helpers_js_1.resolveInternalSessionKey)({
            key: requesterSessionKey,
            alias,
            mainKey,
        })
        : alias;
}
async function persistAcpSpawnSessionFileBestEffort(params) {
    try {
        const resolvedSessionFile = await (0, transcript_js_1.resolveSessionTranscriptFile)({
            sessionId: params.sessionId,
            sessionKey: params.sessionKey,
            sessionEntry: params.sessionEntry,
            sessionStore: params.sessionStore,
            storePath: params.storePath,
            agentId: params.agentId,
            threadId: params.threadId,
        });
        return resolvedSessionFile.sessionEntry;
    }
    catch (error) {
        log.warn(`ACP session-file persistence failed during ${params.stage} for ${params.sessionKey}: ${summarizeError(error)}`);
        return params.sessionEntry;
    }
}
function resolveConversationRefForThreadBinding(params) {
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const normalizedChannelId = channel ? (0, index_js_1.normalizeChannelId)(channel) : null;
    const channelKey = normalizedChannelId ?? channel ?? null;
    const pluginResolvedConversation = normalizedChannelId
        ? resolvePluginConversationRefForThreadBinding({
            channelId: normalizedChannelId,
            to: params.to,
            threadId: params.threadId,
            groupId: params.groupId,
        })
        : null;
    if (pluginResolvedConversation) {
        return pluginResolvedConversation;
    }
    const compatibilityConversationId = channelKey && Object.hasOwn(threadBindingFallbackConversationResolvers, channelKey)
        ? threadBindingFallbackConversationResolvers[channelKey](params)
        : undefined;
    if (compatibilityConversationId) {
        return (0, session_binding_normalization_js_1.normalizeConversationTargetRef)({ conversationId: compatibilityConversationId });
    }
    const parentConversationId = (0, conversation_id_js_1.resolveConversationIdFromTargets)({
        targets: [params.to],
    });
    const genericConversationId = (0, conversation_id_js_1.resolveConversationIdFromTargets)({
        threadId: params.threadId,
        targets: [params.to],
    });
    if (genericConversationId) {
        return (0, session_binding_normalization_js_1.normalizeConversationTargetRef)({
            conversationId: genericConversationId,
            parentConversationId: params.threadId != null ? parentConversationId : undefined,
        });
    }
    return null;
}
function resolveAcpSpawnChannelAccountId(params) {
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const explicitAccountId = (0, string_coerce_js_1.normalizeOptionalString)(params.accountId);
    if (explicitAccountId) {
        return explicitAccountId;
    }
    if (!channel) {
        return undefined;
    }
    const channels = params.cfg.channels;
    const configuredDefaultAccountId = channels?.[channel]?.defaultAccount;
    return (0, string_coerce_js_1.normalizeOptionalString)(configuredDefaultAccountId) ?? "default";
}
function prepareAcpThreadBinding(params) {
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    if (!channel) {
        return {
            ok: false,
            error: "thread=true for ACP sessions requires a channel context.",
        };
    }
    const accountId = resolveAcpSpawnChannelAccountId({
        cfg: params.cfg,
        channel,
        accountId: params.accountId,
    });
    const policy = (0, thread_bindings_policy_js_1.resolveThreadBindingSpawnPolicy)({
        cfg: params.cfg,
        channel,
        accountId,
        kind: "acp",
    });
    if (!policy.enabled) {
        return {
            ok: false,
            error: (0, thread_bindings_policy_js_1.formatThreadBindingDisabledError)({
                channel: policy.channel,
                accountId: policy.accountId,
                kind: "acp",
            }),
        };
    }
    if (!policy.spawnEnabled) {
        return {
            ok: false,
            error: (0, thread_bindings_policy_js_1.formatThreadBindingSpawnDisabledError)({
                channel: policy.channel,
                accountId: policy.accountId,
                kind: "acp",
            }),
        };
    }
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const capabilities = bindingService.getCapabilities({
        channel: policy.channel,
        accountId: policy.accountId,
    });
    if (!capabilities.adapterAvailable) {
        return {
            ok: false,
            error: `Thread bindings are unavailable for ${policy.channel}.`,
        };
    }
    const loadedPluginPlacement = (0, index_js_1.getLoadedChannelPlugin)(policy.channel)?.conversationBindings
        ?.defaultTopLevelPlacement;
    const bundledApiPlacement = loadedPluginPlacement ?? (0, thread_binding_api_js_1.resolveBundledChannelThreadBindingDefaultPlacement)(policy.channel);
    const pluginPlacement = bundledApiPlacement ??
        (0, index_js_1.getChannelPlugin)(policy.channel)?.conversationBindings?.defaultTopLevelPlacement;
    const placementToUse = pluginPlacement ??
        resolvePlacementWithoutChannelPlugin({
            channel: policy.channel,
            capabilities,
        });
    if (!capabilities.bindSupported || !capabilities.placements.includes(placementToUse)) {
        return {
            ok: false,
            error: `Thread bindings do not support ${placementToUse} placement for ${policy.channel}.`,
        };
    }
    const conversationRef = resolveConversationRefForThreadBinding({
        channel: policy.channel,
        to: params.to,
        threadId: params.threadId,
        groupId: params.groupId,
    });
    if (!conversationRef?.conversationId) {
        return {
            ok: false,
            error: `Could not resolve a ${policy.channel} conversation for ACP thread spawn.`,
        };
    }
    return {
        ok: true,
        binding: {
            channel: policy.channel,
            accountId: policy.accountId,
            placement: placementToUse,
            conversationId: conversationRef.conversationId,
            ...(conversationRef.parentConversationId
                ? { parentConversationId: conversationRef.parentConversationId }
                : {}),
        },
    };
}
function resolveAcpSpawnRequesterState(params) {
    const bindingService = (0, session_binding_service_js_1.getSessionBindingService)();
    const requesterParsedSession = (0, session_key_js_1.parseAgentSessionKey)(params.parentSessionKey);
    const isSubagentSession = Boolean(requesterParsedSession) && (0, session_key_js_1.isSubagentSessionKey)(params.parentSessionKey);
    const hasActiveSubagentBinding = isSubagentSession && params.parentSessionKey
        ? bindingService
            .listBySession(params.parentSessionKey)
            .some((record) => record.targetKind === "subagent" && record.status !== "ended")
        : false;
    const hasThreadContext = typeof params.ctx.agentThreadId === "string"
        ? Boolean((0, string_coerce_js_1.normalizeOptionalString)(params.ctx.agentThreadId))
        : params.ctx.agentThreadId != null;
    const requesterAgentId = requesterParsedSession?.agentId;
    return {
        parentSessionKey: params.parentSessionKey,
        isSubagentSession,
        hasActiveSubagentBinding,
        hasThreadContext,
        heartbeatEnabled: isHeartbeatEnabledForSessionAgent({
            cfg: params.cfg,
            sessionKey: params.parentSessionKey,
        }),
        heartbeatRelayRouteUsable: params.parentSessionKey && requesterAgentId
            ? hasSessionLocalHeartbeatRelayRoute({
                cfg: params.cfg,
                parentSessionKey: params.parentSessionKey,
                requesterAgentId,
            })
            : false,
        origin: (0, delivery_context_js_1.normalizeDeliveryContext)({
            channel: params.ctx.agentChannel,
            accountId: params.ctx.agentAccountId,
            to: params.ctx.agentTo,
            threadId: params.ctx.agentThreadId,
        }),
    };
}
function resolveAcpSpawnStreamPlan(params) {
    // For mode=run without thread binding, implicitly route output to parent
    // only for spawned subagent orchestrator sessions with heartbeat enabled
    // AND a session-local heartbeat delivery route (target=last + usable last route).
    // Skip requester sessions that are thread-bound (or carrying thread context)
    // so user-facing threads do not receive unsolicited ACP progress chatter
    // unless streamTo="parent" is explicitly requested. Use resolved spawnMode
    // (not params.mode) so default mode selection works.
    const implicitStreamToParent = !params.streamToParentRequested &&
        params.spawnMode === "run" &&
        !params.requestThreadBinding &&
        params.requester.isSubagentSession &&
        !params.requester.hasActiveSubagentBinding &&
        !params.requester.hasThreadContext &&
        params.requester.heartbeatEnabled &&
        params.requester.heartbeatRelayRouteUsable;
    return {
        implicitStreamToParent,
        effectiveStreamToParent: params.streamToParentRequested || implicitStreamToParent,
    };
}
async function initializeAcpSpawnRuntime(params) {
    const storePath = (0, paths_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: params.targetAgentId });
    const sessionStore = (0, store_js_1.loadSessionStore)(storePath);
    let sessionEntry = sessionStore[params.sessionKey];
    const sessionId = sessionEntry?.sessionId;
    if (sessionId) {
        sessionEntry = await persistAcpSpawnSessionFileBestEffort({
            sessionId,
            sessionKey: params.sessionKey,
            sessionStore,
            storePath,
            sessionEntry,
            agentId: params.targetAgentId,
            stage: "spawn",
        });
    }
    const initialized = await (0, manager_js_1.getAcpSessionManager)().initializeSession({
        cfg: params.cfg,
        sessionKey: params.sessionKey,
        agent: params.targetAgentId,
        mode: params.runtimeMode,
        resumeSessionId: params.resumeSessionId,
        cwd: params.cwd,
        backendId: params.cfg.acp?.backend,
    });
    return {
        initialized,
        runtimeCloseHandle: {
            runtime: initialized.runtime,
            handle: initialized.handle,
        },
        sessionId,
        sessionEntry,
        sessionStore,
        storePath,
    };
}
async function bindPreparedAcpThread(params) {
    const binding = await (0, session_binding_service_js_1.getSessionBindingService)().bind({
        targetSessionKey: params.sessionKey,
        targetKind: "session",
        conversation: {
            channel: params.preparedBinding.channel,
            accountId: params.preparedBinding.accountId,
            conversationId: params.preparedBinding.conversationId,
            ...(params.preparedBinding.parentConversationId
                ? { parentConversationId: params.preparedBinding.parentConversationId }
                : {}),
        },
        placement: params.preparedBinding.placement,
        metadata: {
            threadName: (0, thread_bindings_messages_js_1.resolveThreadBindingThreadName)({
                agentId: params.targetAgentId,
                label: params.label || params.targetAgentId,
            }),
            agentId: params.targetAgentId,
            label: params.label || undefined,
            boundBy: "system",
            introText: (0, thread_bindings_messages_js_1.resolveThreadBindingIntroText)({
                agentId: params.targetAgentId,
                label: params.label || undefined,
                idleTimeoutMs: (0, thread_bindings_policy_js_1.resolveThreadBindingIdleTimeoutMsForChannel)({
                    cfg: params.cfg,
                    channel: params.preparedBinding.channel,
                    accountId: params.preparedBinding.accountId,
                }),
                maxAgeMs: (0, thread_bindings_policy_js_1.resolveThreadBindingMaxAgeMsForChannel)({
                    cfg: params.cfg,
                    channel: params.preparedBinding.channel,
                    accountId: params.preparedBinding.accountId,
                }),
                sessionCwd: (0, session_identifiers_js_1.resolveAcpSessionCwd)(params.initializedRuntime.initialized.meta),
                sessionDetails: (0, session_identifiers_js_1.resolveAcpThreadSessionDetailLines)({
                    sessionKey: params.sessionKey,
                    meta: params.initializedRuntime.initialized.meta,
                }),
            }),
        },
    });
    if (!binding.conversation.conversationId) {
        throw new Error(params.preparedBinding.placement === "child"
            ? `Failed to create and bind a ${params.preparedBinding.channel} thread for this ACP session.`
            : `Failed to bind the current ${params.preparedBinding.channel} conversation for this ACP session.`);
    }
    let sessionEntry = params.initializedRuntime.sessionEntry;
    if (params.initializedRuntime.sessionId && params.preparedBinding.placement === "child") {
        const boundThreadId = (0, string_coerce_js_1.normalizeOptionalString)(binding.conversation.conversationId);
        if (boundThreadId) {
            sessionEntry = await persistAcpSpawnSessionFileBestEffort({
                sessionId: params.initializedRuntime.sessionId,
                sessionKey: params.sessionKey,
                sessionStore: params.initializedRuntime.sessionStore,
                storePath: params.initializedRuntime.storePath,
                sessionEntry,
                agentId: params.targetAgentId,
                threadId: boundThreadId,
                stage: "thread-bind",
            });
        }
    }
    return { binding, sessionEntry };
}
function resolveAcpSpawnBootstrapDeliveryPlan(params) {
    // Child-thread ACP spawns deliver bootstrap output to the new thread; current-conversation
    // binds deliver back to the originating target.
    const boundThreadIdRaw = params.binding?.conversation.conversationId;
    const boundThreadId = boundThreadIdRaw ? (0, string_coerce_js_1.normalizeOptionalString)(boundThreadIdRaw) : undefined;
    const fallbackThreadIdRaw = params.requester.origin?.threadId;
    const fallbackThreadId = fallbackThreadIdRaw != null ? (0, string_coerce_js_1.normalizeOptionalString)(String(fallbackThreadIdRaw)) : undefined;
    const deliveryThreadId = boundThreadId ?? fallbackThreadId;
    const requesterConversationRef = resolveConversationRefForThreadBinding({
        channel: params.requester.origin?.channel,
        threadId: fallbackThreadId,
        to: params.requester.origin?.to,
    });
    const requesterAccountId = resolveAcpSpawnChannelAccountId({
        cfg: params.cfg,
        channel: params.requester.origin?.channel,
        accountId: params.requester.origin?.accountId,
    });
    const bindingMatchesRequesterConversation = Boolean(params.requester.origin?.channel &&
        params.binding?.conversation.channel === params.requester.origin.channel &&
        params.binding?.conversation.accountId === requesterAccountId &&
        requesterConversationRef?.conversationId &&
        params.binding?.conversation.conversationId === requesterConversationRef.conversationId &&
        (params.binding?.conversation.parentConversationId ?? undefined) ===
            (requesterConversationRef.parentConversationId ?? undefined));
    const boundDeliveryTarget = (0, delivery_context_js_1.resolveConversationDeliveryTarget)({
        channel: params.requester.origin?.channel ?? params.binding?.conversation.channel,
        conversationId: params.binding?.conversation.conversationId,
        parentConversationId: params.binding?.conversation.parentConversationId,
    });
    const inferredDeliveryTo = (bindingMatchesRequesterConversation
        ? (0, string_coerce_js_1.normalizeOptionalString)(params.requester.origin?.to)
        : undefined) ??
        boundDeliveryTarget.to ??
        (0, string_coerce_js_1.normalizeOptionalString)(params.requester.origin?.to) ??
        (0, delivery_context_js_1.formatConversationTarget)({
            channel: params.requester.origin?.channel,
            conversationId: deliveryThreadId,
        });
    const resolvedDeliveryThreadId = bindingMatchesRequesterConversation
        ? fallbackThreadId
        : (boundDeliveryTarget.threadId ?? deliveryThreadId);
    const hasDeliveryTarget = Boolean(params.requester.origin?.channel && inferredDeliveryTo);
    // Thread-bound session spawns always deliver inline to their bound thread.
    // Background run-mode spawns should stay internal and report back through
    // the parent task lifecycle notifier instead of letting the child ACP
    // session write raw output directly into the originating channel.
    const useInlineDelivery = hasDeliveryTarget && !params.effectiveStreamToParent && params.spawnMode === "session";
    return {
        useInlineDelivery,
        channel: useInlineDelivery ? params.requester.origin?.channel : undefined,
        accountId: useInlineDelivery ? requesterAccountId : undefined,
        to: useInlineDelivery ? inferredDeliveryTo : undefined,
        threadId: useInlineDelivery ? resolvedDeliveryThreadId : undefined,
    };
}
async function spawnAcpDirect(params, ctx) {
    const cfg = (0, config_js_1.loadConfig)();
    const requesterInternalKey = resolveRequesterInternalSessionKey({
        cfg,
        requesterSessionKey: ctx.agentSessionKey,
    });
    if (!(0, policy_js_1.isAcpEnabledByPolicy)(cfg)) {
        return createAcpSpawnFailure({
            status: "forbidden",
            errorCode: "acp_disabled",
            error: "ACP is disabled by policy (`acp.enabled=false`).",
        });
    }
    const streamToParentRequested = params.streamTo === "parent";
    const parentSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(ctx.agentSessionKey);
    if (streamToParentRequested && !parentSessionKey) {
        return createAcpSpawnFailure({
            status: "error",
            errorCode: "requester_session_required",
            error: 'sessions_spawn streamTo="parent" requires an active requester session context.',
        });
    }
    let requestThreadBinding = params.thread === true;
    const runtimePolicyError = resolveAcpSpawnRuntimePolicyError({
        cfg,
        requesterSessionKey: ctx.agentSessionKey,
        requesterSandboxed: ctx.sandboxed,
        sandbox: params.sandbox,
    });
    if (runtimePolicyError) {
        return createAcpSpawnFailure({
            status: "forbidden",
            errorCode: "runtime_policy",
            error: runtimePolicyError,
        });
    }
    const spawnMode = resolveSpawnMode({
        requestedMode: params.mode,
        threadRequested: requestThreadBinding,
    });
    if (spawnMode === "session" && !requestThreadBinding) {
        return createAcpSpawnFailure({
            status: "error",
            errorCode: "thread_required",
            error: 'mode="session" requires thread=true so the ACP session can stay bound to a thread.',
        });
    }
    const requesterState = resolveAcpSpawnRequesterState({
        cfg,
        parentSessionKey,
        ctx,
    });
    const { effectiveStreamToParent } = resolveAcpSpawnStreamPlan({
        spawnMode,
        requestThreadBinding,
        streamToParentRequested,
        requester: requesterState,
    });
    const targetAgentResult = resolveTargetAcpAgentId({
        requestedAgentId: params.agentId,
        cfg,
    });
    if (!targetAgentResult.ok) {
        return createAcpSpawnFailure({
            status: "error",
            errorCode: "target_agent_required",
            error: targetAgentResult.error,
        });
    }
    const targetAgentId = targetAgentResult.agentId;
    const agentPolicyError = (0, policy_js_1.resolveAcpAgentPolicyError)(cfg, targetAgentId);
    if (agentPolicyError) {
        return createAcpSpawnFailure({
            status: "forbidden",
            errorCode: "agent_forbidden",
            error: agentPolicyError.message,
        });
    }
    const sessionKey = `agent:${targetAgentId}:acp:${node_crypto_1.default.randomUUID()}`;
    const runtimeMode = resolveAcpSessionMode(spawnMode);
    const resolvedCwd = (0, spawned_context_js_1.resolveSpawnedWorkspaceInheritance)({
        config: cfg,
        targetAgentId,
        requesterSessionKey: ctx.agentSessionKey,
        explicitWorkspaceDir: params.cwd,
    });
    let runtimeCwd;
    try {
        runtimeCwd = await resolveRuntimeCwdForAcpSpawn({
            resolvedCwd,
            explicitCwd: params.cwd,
        });
    }
    catch (error) {
        return createAcpSpawnFailure({
            status: "error",
            errorCode: "cwd_resolution_failed",
            error: summarizeError(error),
        });
    }
    let preparedBinding = null;
    if (requestThreadBinding) {
        const prepared = prepareAcpThreadBinding({
            cfg,
            channel: ctx.agentChannel,
            accountId: ctx.agentAccountId,
            to: ctx.agentTo,
            threadId: ctx.agentThreadId,
            groupId: ctx.agentGroupId,
        });
        if (!prepared.ok) {
            return createAcpSpawnFailure({
                status: "error",
                errorCode: "thread_binding_invalid",
                error: prepared.error,
            });
        }
        preparedBinding = prepared.binding;
    }
    let binding = null;
    let sessionCreated = false;
    let initializedRuntime;
    try {
        await (0, call_js_1.callGateway)({
            method: "sessions.patch",
            params: {
                key: sessionKey,
                spawnedBy: requesterInternalKey,
                ...(params.label ? { label: params.label } : {}),
            },
            timeoutMs: 10000,
        });
        sessionCreated = true;
        const initializedSession = await initializeAcpSpawnRuntime({
            cfg,
            sessionKey,
            targetAgentId,
            runtimeMode,
            resumeSessionId: params.resumeSessionId,
            cwd: runtimeCwd,
        });
        initializedRuntime = initializedSession.runtimeCloseHandle;
        if (preparedBinding) {
            ({ binding } = await bindPreparedAcpThread({
                cfg,
                sessionKey,
                targetAgentId,
                label: params.label,
                preparedBinding,
                initializedRuntime: initializedSession,
            }));
        }
    }
    catch (err) {
        await (0, spawn_js_1.cleanupFailedAcpSpawn)({
            cfg,
            sessionKey,
            shouldDeleteSession: sessionCreated,
            deleteTranscript: true,
            runtimeCloseHandle: initializedRuntime,
        });
        return createAcpSpawnFailure({
            status: "error",
            errorCode: (0, session_binding_service_js_1.isSessionBindingError)(err) ? "thread_binding_invalid" : "spawn_failed",
            error: (0, session_binding_service_js_1.isSessionBindingError)(err) ? err.message : summarizeError(err),
        });
    }
    const deliveryPlan = resolveAcpSpawnBootstrapDeliveryPlan({
        cfg,
        spawnMode,
        requestThreadBinding,
        effectiveStreamToParent,
        requester: requesterState,
        binding,
    });
    const childIdem = node_crypto_1.default.randomUUID();
    let childRunId = childIdem;
    const streamLogPath = effectiveStreamToParent && parentSessionKey
        ? (0, acp_spawn_parent_stream_js_1.resolveAcpSpawnStreamLogPath)({
            childSessionKey: sessionKey,
        })
        : undefined;
    // Resolve parent session delivery context so system events route to the
    // correct thread/topic instead of falling back to the main DM.
    const parentDeliveryCtx = effectiveStreamToParent && parentSessionKey
        ? (0, delivery_context_js_1.deliveryContextFromSession)((0, store_js_1.loadSessionStore)((0, paths_js_1.resolveStorePath)(cfg.session?.store, {
            agentId: (0, session_key_js_1.resolveAgentIdFromSessionKey)(parentSessionKey),
        }))[parentSessionKey])
        : undefined;
    let parentRelay;
    if (effectiveStreamToParent && parentSessionKey) {
        // Register relay before dispatch so fast lifecycle failures are not missed.
        parentRelay = (0, acp_spawn_parent_stream_js_1.startAcpSpawnParentStreamRelay)({
            runId: childIdem,
            parentSessionKey,
            childSessionKey: sessionKey,
            agentId: targetAgentId,
            logPath: streamLogPath,
            deliveryContext: parentDeliveryCtx,
            emitStartNotice: false,
        });
    }
    try {
        const response = await (0, call_js_1.callGateway)({
            method: "agent",
            params: {
                message: params.task,
                sessionKey,
                channel: deliveryPlan.channel,
                to: deliveryPlan.to,
                accountId: deliveryPlan.accountId,
                threadId: deliveryPlan.threadId,
                idempotencyKey: childIdem,
                deliver: deliveryPlan.useInlineDelivery,
                label: params.label || undefined,
            },
            timeoutMs: 10000,
        });
        const responseRunId = (0, string_coerce_js_1.normalizeOptionalString)(response?.runId);
        if (responseRunId) {
            childRunId = responseRunId;
        }
    }
    catch (err) {
        parentRelay?.dispose();
        await (0, spawn_js_1.cleanupFailedAcpSpawn)({
            cfg,
            sessionKey,
            shouldDeleteSession: true,
            deleteTranscript: true,
        });
        return createAcpSpawnFailure({
            status: "error",
            errorCode: "dispatch_failed",
            error: summarizeError(err),
            childSessionKey: sessionKey,
        });
    }
    if (effectiveStreamToParent && parentSessionKey) {
        if (parentRelay && childRunId !== childIdem) {
            parentRelay.dispose();
            // Defensive fallback if gateway returns a runId that differs from idempotency key.
            parentRelay = (0, acp_spawn_parent_stream_js_1.startAcpSpawnParentStreamRelay)({
                runId: childRunId,
                parentSessionKey,
                childSessionKey: sessionKey,
                agentId: targetAgentId,
                logPath: streamLogPath,
                deliveryContext: parentDeliveryCtx,
                emitStartNotice: false,
            });
        }
        parentRelay?.notifyStarted();
        try {
            (0, task_executor_js_1.createRunningTaskRun)({
                runtime: "acp",
                sourceId: childRunId,
                ownerKey: requesterInternalKey,
                scopeKind: "session",
                requesterOrigin: requesterState.origin,
                childSessionKey: sessionKey,
                runId: childRunId,
                label: params.label,
                task: params.task,
                preferMetadata: true,
                deliveryStatus: requesterInternalKey ? "pending" : "parent_missing",
                startedAt: Date.now(),
            });
        }
        catch (error) {
            log.warn("Failed to create background task for ACP spawn", {
                sessionKey,
                runId: childRunId,
                error,
            });
        }
        return {
            status: "accepted",
            childSessionKey: sessionKey,
            runId: childRunId,
            mode: spawnMode,
            ...(streamLogPath ? { streamLogPath } : {}),
            note: spawnMode === "session" ? exports.ACP_SPAWN_SESSION_ACCEPTED_NOTE : exports.ACP_SPAWN_ACCEPTED_NOTE,
        };
    }
    try {
        (0, task_executor_js_1.createRunningTaskRun)({
            runtime: "acp",
            sourceId: childRunId,
            ownerKey: requesterInternalKey,
            scopeKind: "session",
            requesterOrigin: requesterState.origin,
            childSessionKey: sessionKey,
            runId: childRunId,
            label: params.label,
            task: params.task,
            preferMetadata: true,
            deliveryStatus: requesterInternalKey ? "pending" : "parent_missing",
            startedAt: Date.now(),
        });
    }
    catch (error) {
        log.warn("Failed to create background task for ACP spawn", {
            sessionKey,
            runId: childRunId,
            error,
        });
    }
    return {
        status: "accepted",
        childSessionKey: sessionKey,
        runId: childRunId,
        mode: spawnMode,
        note: spawnMode === "session" ? exports.ACP_SPAWN_SESSION_ACCEPTED_NOTE : exports.ACP_SPAWN_ACCEPTED_NOTE,
    };
}
