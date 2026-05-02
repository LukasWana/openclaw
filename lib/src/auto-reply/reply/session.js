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
exports.initSessionState = initSessionState;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const bootstrap_cache_js_1 = require("../../agents/bootstrap-cache.js");
const registry_js_1 = require("../../agents/harness/registry.js");
const pi_bundle_mcp_tools_js_1 = require("../../agents/pi-bundle-mcp-tools.js");
const chat_type_js_1 = require("../../channels/chat-type.js");
const group_js_1 = require("../../config/sessions/group.js");
const main_session_js_1 = require("../../config/sessions/main-session.js");
const metadata_js_1 = require("../../config/sessions/metadata.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const reset_js_1 = require("../../config/sessions/reset.js");
const session_file_js_1 = require("../../config/sessions/session-file.js");
const session_key_js_1 = require("../../config/sessions/session-key.js");
const store_maintenance_js_1 = require("../../config/sessions/store-maintenance.js");
const store_js_1 = require("../../config/sessions/store.js");
const thread_info_js_1 = require("../../config/sessions/thread-info.js");
const types_js_1 = require("../../config/sessions/types.js");
const session_binding_service_js_1 = require("../../infra/outbound/session-binding-service.js");
const session_maintenance_warning_js_1 = require("../../infra/session-maintenance-warning.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const session_key_js_2 = require("../../routing/session-key.js");
const input_provenance_js_1 = require("../../sessions/input-provenance.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const command_auth_js_1 = require("../command-auth.js");
const conversation_binding_input_js_1 = require("./conversation-binding-input.js");
const inbound_text_js_1 = require("./inbound-text.js");
const mentions_js_1 = require("./mentions.js");
const session_delivery_js_1 = require("./session-delivery.js");
const session_fork_js_1 = require("./session-fork.js");
const session_hooks_js_1 = require("./session-hooks.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("session-init");
let sessionArchiveRuntimePromise = null;
function loadSessionArchiveRuntime() {
    sessionArchiveRuntimePromise ?? (sessionArchiveRuntimePromise = Promise.resolve().then(() => __importStar(require("../../gateway/session-archive.runtime.js"))));
    return sessionArchiveRuntimePromise;
}
function stripThreadIdFromDeliveryContext(context) {
    if (!context || context.threadId == null || context.threadId === "") {
        return context;
    }
    const { threadId: _threadId, ...rest } = context;
    return Object.keys(rest).length > 0 ? rest : undefined;
}
function stripThreadIdFromOrigin(origin) {
    if (!origin || origin.threadId == null || origin.threadId === "") {
        return origin;
    }
    const { threadId: _threadId, ...rest } = origin;
    return Object.keys(rest).length > 0 ? rest : undefined;
}
function resolveExplicitSessionEndReason(matchedResetTriggerLower) {
    return matchedResetTriggerLower === "/reset" ? "reset" : "new";
}
function resolveSessionDefaultAccountId(params) {
    const explicit = (0, string_coerce_js_1.normalizeOptionalString)(params.accountIdRaw);
    if (explicit) {
        return explicit;
    }
    const persisted = (0, string_coerce_js_1.normalizeOptionalString)(params.persistedLastAccountId);
    if (persisted) {
        return persisted;
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channelRaw);
    if (!channel) {
        return undefined;
    }
    const channels = params.cfg.channels;
    const configuredDefault = channels?.[channel]?.defaultAccount;
    return (0, string_coerce_js_1.normalizeOptionalString)(configuredDefault);
}
function resolveStaleSessionEndReason(params) {
    if (!params.entry || !params.freshness) {
        return undefined;
    }
    const staleDaily = params.freshness.dailyResetAt != null && params.entry.updatedAt < params.freshness.dailyResetAt;
    const staleIdle = params.freshness.idleExpiresAt != null && params.now > params.freshness.idleExpiresAt;
    if (staleIdle) {
        return "idle";
    }
    if (staleDaily) {
        return "daily";
    }
    return undefined;
}
function isResetAuthorizedForContext(params) {
    const auth = (0, command_auth_js_1.resolveCommandAuthorization)(params);
    if (!params.commandAuthorized && !auth.isAuthorizedSender) {
        return false;
    }
    const provider = params.ctx.Provider;
    const internalGatewayCaller = provider
        ? (0, message_channel_js_1.isInternalMessageChannel)(provider)
        : (0, message_channel_js_1.isInternalMessageChannel)(params.ctx.Surface);
    if (!internalGatewayCaller) {
        return true;
    }
    const scopes = params.ctx.GatewayClientScopes;
    if (!Array.isArray(scopes) || scopes.length === 0) {
        return true;
    }
    return scopes.includes("operator.admin");
}
function resolveSessionConversationBindingContext(cfg, ctx) {
    const bindingContext = (0, conversation_binding_input_js_1.resolveConversationBindingContextFromMessage)({
        cfg,
        ctx,
    });
    if (!bindingContext) {
        return null;
    }
    return {
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        ...(bindingContext.parentConversationId
            ? { parentConversationId: bindingContext.parentConversationId }
            : {}),
    };
}
function resolveBoundConversationSessionKey(params) {
    const bindingContext = params.bindingContext ?? resolveSessionConversationBindingContext(params.cfg, params.ctx);
    if (!bindingContext) {
        return undefined;
    }
    const binding = (0, session_binding_service_js_1.getSessionBindingService)().resolveByConversation({
        channel: bindingContext.channel,
        accountId: bindingContext.accountId,
        conversationId: bindingContext.conversationId,
        ...(bindingContext.parentConversationId
            ? { parentConversationId: bindingContext.parentConversationId }
            : {}),
    });
    if (!binding?.targetSessionKey) {
        return undefined;
    }
    (0, session_binding_service_js_1.getSessionBindingService)().touch(binding.bindingId);
    return binding.targetSessionKey;
}
async function initSessionState(params) {
    const { ctx, cfg, commandAuthorized } = params;
    const conversationBindingContext = resolveSessionConversationBindingContext(cfg, ctx);
    // Native slash commands (Telegram/Discord/Slack) are delivered on a separate
    // "slash session" key, but should mutate the target chat session.
    const commandTargetSessionKey = ctx.CommandSource === "native"
        ? (0, string_coerce_js_1.normalizeOptionalString)(ctx.CommandTargetSessionKey)
        : undefined;
    // Native slash/menu commands can arrive on a transport-specific "slash session"
    // while explicitly targeting an existing chat session. Honor that explicit target
    // before any binding lookup so command-side mutations land on the intended session.
    const targetSessionKey = commandTargetSessionKey ??
        resolveBoundConversationSessionKey({
            cfg,
            ctx,
            bindingContext: conversationBindingContext,
        });
    const sessionCtxForState = targetSessionKey && targetSessionKey !== ctx.SessionKey
        ? { ...ctx, SessionKey: targetSessionKey }
        : ctx;
    const sessionCfg = cfg.session;
    const maintenanceConfig = (0, store_maintenance_js_1.resolveMaintenanceConfigFromInput)(sessionCfg?.maintenance);
    const mainKey = (0, session_key_js_2.normalizeMainKey)(sessionCfg?.mainKey);
    const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: sessionCtxForState.SessionKey,
        config: cfg,
    });
    const groupResolution = (0, group_js_1.resolveGroupSessionKey)(sessionCtxForState) ?? undefined;
    const resetTriggers = sessionCfg?.resetTriggers?.length
        ? sessionCfg.resetTriggers
        : types_js_1.DEFAULT_RESET_TRIGGERS;
    const parentForkMaxTokens = (0, session_fork_js_1.resolveParentForkMaxTokens)(cfg);
    const sessionScope = sessionCfg?.scope ?? "per-sender";
    const storePath = (0, paths_js_1.resolveStorePath)(sessionCfg?.store, { agentId });
    const ingressTimingEnabled = process.env.OPENCLAW_DEBUG_INGRESS_TIMING === "1";
    // CRITICAL: Skip cache to ensure fresh data when resolving session identity.
    // Stale cache (especially with multiple gateway processes or on Windows where
    // mtime granularity may miss rapid writes) can cause incorrect sessionId
    // generation, leading to orphaned transcript files. See #17971.
    const sessionStoreLoadStartMs = ingressTimingEnabled ? Date.now() : 0;
    const sessionStore = (0, store_js_1.loadSessionStore)(storePath, {
        skipCache: true,
    });
    if (ingressTimingEnabled) {
        log.info(`session-init store-load agent=${agentId} session=${sessionCtxForState.SessionKey ?? "(no-session)"} ` +
            `elapsedMs=${Date.now() - sessionStoreLoadStartMs} path=${storePath}`);
    }
    let sessionKey;
    let sessionEntry;
    let sessionId;
    let isNewSession = false;
    let bodyStripped;
    let systemSent = false;
    let abortedLastRun = false;
    let resetTriggered = false;
    let persistedThinking;
    let persistedVerbose;
    let persistedTrace;
    let persistedReasoning;
    let persistedTtsAuto;
    let persistedModelOverride;
    let persistedProviderOverride;
    let persistedAuthProfileOverride;
    let persistedAuthProfileOverrideSource;
    let persistedAuthProfileOverrideCompactionCount;
    let persistedLabel;
    let persistedSpawnedBy;
    let persistedSpawnedWorkspaceDir;
    let persistedParentSessionKey;
    let persistedForkedFromParent;
    let persistedSpawnDepth;
    let persistedSubagentRole;
    let persistedSubagentControlScope;
    let persistedDisplayName;
    const normalizedChatType = (0, chat_type_js_1.normalizeChatType)(ctx.ChatType);
    const isGroup = normalizedChatType != null && normalizedChatType !== "direct" ? true : Boolean(groupResolution);
    // Prefer CommandBody/RawBody (clean message) for command detection; fall back
    // to Body which may contain structural context (history, sender labels).
    const commandSource = ctx.BodyForCommands ?? ctx.CommandBody ?? ctx.RawBody ?? ctx.Body ?? "";
    // IMPORTANT: do NOT lowercase the entire command body.
    // Users often pass case-sensitive arguments (e.g. filesystem paths on Linux).
    // Command parsing downstream lowercases only the command token for matching.
    const triggerBodyNormalized = (0, mentions_js_1.stripStructuralPrefixes)(commandSource).trim();
    // Use CommandBody/RawBody for reset trigger matching (clean message without structural context).
    const rawBody = commandSource;
    const trimmedBody = rawBody.trim();
    const resetAuthorized = isResetAuthorizedForContext({
        ctx,
        cfg,
        commandAuthorized,
    });
    // Timestamp/message prefixes (e.g. "[Dec 4 17:35] ") are added by the
    // web inbox before we get here. They prevented reset triggers like "/new"
    // from matching, so strip structural wrappers when checking for resets.
    const strippedForReset = isGroup
        ? (0, mentions_js_1.stripMentions)(triggerBodyNormalized, ctx, cfg, agentId)
        : triggerBodyNormalized;
    // Reset triggers are configured as lowercased commands (e.g. "/new"), but users may type
    // "/NEW" etc. Match case-insensitively while keeping the original casing for any stripped body.
    const trimmedBodyLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmedBody);
    const strippedForResetLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(strippedForReset);
    let matchedResetTriggerLower;
    for (const trigger of resetTriggers) {
        if (!trigger) {
            continue;
        }
        if (!resetAuthorized) {
            break;
        }
        const triggerLower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trigger);
        if (trimmedBodyLower === triggerLower || strippedForResetLower === triggerLower) {
            isNewSession = true;
            bodyStripped = "";
            resetTriggered = true;
            matchedResetTriggerLower = triggerLower;
            break;
        }
        const triggerPrefixLower = `${triggerLower} `;
        if (trimmedBodyLower.startsWith(triggerPrefixLower) ||
            strippedForResetLower.startsWith(triggerPrefixLower)) {
            isNewSession = true;
            bodyStripped = strippedForReset.slice(trigger.length).trimStart();
            resetTriggered = true;
            matchedResetTriggerLower = triggerLower;
            break;
        }
    }
    // Canonicalize so the written key matches what all read paths produce.
    // resolveSessionKey uses DEFAULT_AGENT_ID="main"; the configured default
    // agent may differ, causing key mismatch and orphaned sessions (#29683).
    sessionKey = (0, main_session_js_1.canonicalizeMainSessionAlias)({
        cfg,
        agentId,
        sessionKey: (0, session_key_js_1.resolveSessionKey)(sessionScope, sessionCtxForState, mainKey),
    });
    const retiredLegacyMainDelivery = (0, session_delivery_js_1.maybeRetireLegacyMainDeliveryRoute)({
        sessionCfg,
        sessionKey,
        sessionStore,
        agentId,
        mainKey,
        isGroup,
        ctx,
    });
    if (retiredLegacyMainDelivery) {
        sessionStore[retiredLegacyMainDelivery.key] = retiredLegacyMainDelivery.entry;
    }
    const entry = sessionStore[sessionKey];
    const now = Date.now();
    const isThread = (0, reset_js_1.resolveThreadFlag)({
        sessionKey,
        messageThreadId: ctx.MessageThreadId,
        threadLabel: ctx.ThreadLabel,
        threadStarterBody: ctx.ThreadStarterBody,
        parentSessionKey: ctx.ParentSessionKey,
    });
    const resetType = (0, reset_js_1.resolveSessionResetType)({ sessionKey, isGroup, isThread });
    const channelReset = (0, reset_js_1.resolveChannelResetConfig)({
        sessionCfg,
        channel: groupResolution?.channel ??
            ctx.OriginatingChannel ??
            ctx.Surface ??
            ctx.Provider,
    });
    const resetPolicy = (0, reset_js_1.resolveSessionResetPolicy)({
        sessionCfg,
        resetType,
        resetOverride: channelReset,
    });
    // Heartbeat, cron-event, and exec-event runs should NEVER trigger session resets.
    // These are automated system events, not user interactions that should affect
    // session continuity. Forcing freshEntry=true prevents accidental data loss.
    // See #58409 for details on silent session reset bug.
    const isSystemEvent = ctx.Provider === "heartbeat" || ctx.Provider === "cron-event" || ctx.Provider === "exec-event";
    const entryFreshness = entry
        ? isSystemEvent
            ? { fresh: true }
            : (0, reset_js_1.evaluateSessionFreshness)({ updatedAt: entry.updatedAt, now, policy: resetPolicy })
        : undefined;
    const freshEntry = entryFreshness?.fresh ?? false;
    // Capture the current session entry before any reset so its transcript can be
    // archived afterward.  We need to do this for both explicit resets (/new, /reset)
    // and for scheduled/daily resets where the session has become stale (!freshEntry).
    // Without this, daily-reset transcripts are left as orphaned files on disk (#35481).
    const previousSessionEntry = (resetTriggered || !freshEntry) && entry ? { ...entry } : undefined;
    const previousSessionEndReason = resetTriggered
        ? resolveExplicitSessionEndReason(matchedResetTriggerLower)
        : resolveStaleSessionEndReason({
            entry,
            freshness: entryFreshness,
            now,
        });
    (0, bootstrap_cache_js_1.clearBootstrapSnapshotOnSessionRollover)({
        sessionKey,
        previousSessionId: previousSessionEntry?.sessionId,
    });
    if (!isNewSession && freshEntry) {
        sessionId = entry.sessionId;
        systemSent = entry.systemSent ?? false;
        abortedLastRun = entry.abortedLastRun ?? false;
        persistedThinking = entry.thinkingLevel;
        persistedVerbose = entry.verboseLevel;
        persistedTrace = entry.traceLevel;
        persistedReasoning = entry.reasoningLevel;
        persistedTtsAuto = entry.ttsAuto;
        persistedModelOverride = entry.modelOverride;
        persistedProviderOverride = entry.providerOverride;
        persistedAuthProfileOverride = entry.authProfileOverride;
        persistedAuthProfileOverrideSource = entry.authProfileOverrideSource;
        persistedAuthProfileOverrideCompactionCount = entry.authProfileOverrideCompactionCount;
        persistedLabel = entry.label;
    }
    else {
        sessionId = node_crypto_1.default.randomUUID();
        isNewSession = true;
        systemSent = false;
        abortedLastRun = false;
        // When a reset trigger (/new, /reset) starts a new session, carry over
        // user-set behavior overrides (verbose, thinking, reasoning, ttsAuto)
        // so the user doesn't have to re-enable them every time.
        if (resetTriggered && entry) {
            persistedThinking = entry.thinkingLevel;
            persistedVerbose = entry.verboseLevel;
            persistedTrace = entry.traceLevel;
            persistedReasoning = entry.reasoningLevel;
            persistedTtsAuto = entry.ttsAuto;
            persistedModelOverride = entry.modelOverride;
            persistedProviderOverride = entry.providerOverride;
            persistedAuthProfileOverride = entry.authProfileOverride;
            persistedAuthProfileOverrideSource = entry.authProfileOverrideSource;
            persistedAuthProfileOverrideCompactionCount = entry.authProfileOverrideCompactionCount;
            // Explicit /new and /reset should rotate the underlying CLI conversation too.
            // Keep the model/auth choice, but force the next turn to mint a fresh CLI binding.
            persistedLabel = entry.label;
            persistedSpawnedBy = entry.spawnedBy;
            persistedSpawnedWorkspaceDir = entry.spawnedWorkspaceDir;
            persistedParentSessionKey = entry.parentSessionKey;
            persistedForkedFromParent = entry.forkedFromParent;
            persistedSpawnDepth = entry.spawnDepth;
            persistedSubagentRole = entry.subagentRole;
            persistedSubagentControlScope = entry.subagentControlScope;
            persistedDisplayName = entry.displayName;
        }
    }
    const baseEntry = !isNewSession && freshEntry ? entry : undefined;
    // Track the originating channel/to for announce routing (subagent announce-back).
    const originatingChannelRaw = ctx.OriginatingChannel;
    const isInterSession = (0, input_provenance_js_1.isInterSessionInputProvenance)(ctx.InputProvenance);
    // Automated heartbeat/cron/exec turns run inside the conversation session,
    // but they must not rewrite the session's remembered external delivery route.
    // Otherwise a heartbeat target like "group:..." or a synthetic sender like
    // "heartbeat" leaks into the shared session and later user replies route to
    // the wrong chat.
    const lastChannelRaw = isSystemEvent
        ? baseEntry?.lastChannel
        : (0, session_delivery_js_1.resolveLastChannelRaw)({
            originatingChannelRaw,
            persistedLastChannel: baseEntry?.lastChannel,
            sessionKey,
            isInterSession,
        });
    const lastToRaw = isSystemEvent
        ? baseEntry?.lastTo
        : (0, session_delivery_js_1.resolveLastToRaw)({
            originatingChannelRaw,
            originatingToRaw: ctx.OriginatingTo,
            toRaw: ctx.To,
            persistedLastTo: baseEntry?.lastTo,
            persistedLastChannel: baseEntry?.lastChannel,
            sessionKey,
            isInterSession,
        });
    const lastAccountIdRaw = isSystemEvent
        ? baseEntry?.lastAccountId
        : resolveSessionDefaultAccountId({
            cfg,
            channelRaw: lastChannelRaw,
            accountIdRaw: ctx.AccountId,
            persistedLastAccountId: baseEntry?.lastAccountId,
        });
    // Only fall back to persisted threadId for thread sessions. Non-thread
    // sessions (e.g. DM without topics) must not inherit a stale threadId from a
    // previous interaction that happened inside a topic/thread.
    const lastThreadIdRaw = isSystemEvent
        ? baseEntry?.lastThreadId
        : ctx.MessageThreadId || (isThread ? baseEntry?.lastThreadId : undefined);
    const deliveryFields = isSystemEvent
        ? (0, delivery_context_shared_js_1.normalizeSessionDeliveryFields)({
            channel: baseEntry?.channel,
            lastChannel: baseEntry?.lastChannel,
            lastTo: baseEntry?.lastTo,
            lastAccountId: baseEntry?.lastAccountId,
            lastThreadId: baseEntry?.lastThreadId ??
                baseEntry?.deliveryContext?.threadId ??
                baseEntry?.origin?.threadId,
            deliveryContext: baseEntry?.deliveryContext,
        })
        : (0, delivery_context_shared_js_1.normalizeSessionDeliveryFields)({
            deliveryContext: {
                channel: lastChannelRaw,
                to: lastToRaw,
                accountId: lastAccountIdRaw,
                threadId: lastThreadIdRaw,
            },
        });
    const lastChannel = deliveryFields.lastChannel ?? lastChannelRaw;
    const lastTo = deliveryFields.lastTo ?? lastToRaw;
    const lastAccountId = deliveryFields.lastAccountId ?? lastAccountIdRaw;
    const lastThreadId = deliveryFields.lastThreadId ?? lastThreadIdRaw;
    sessionEntry = {
        ...baseEntry,
        sessionId,
        updatedAt: Date.now(),
        systemSent,
        abortedLastRun,
        // Persist previously stored thinking/verbose levels when present.
        thinkingLevel: persistedThinking ?? baseEntry?.thinkingLevel,
        verboseLevel: persistedVerbose ?? baseEntry?.verboseLevel,
        traceLevel: persistedTrace ?? baseEntry?.traceLevel,
        reasoningLevel: persistedReasoning ?? baseEntry?.reasoningLevel,
        ttsAuto: persistedTtsAuto ?? baseEntry?.ttsAuto,
        responseUsage: baseEntry?.responseUsage,
        modelOverride: persistedModelOverride ?? baseEntry?.modelOverride,
        providerOverride: persistedProviderOverride ?? baseEntry?.providerOverride,
        authProfileOverride: persistedAuthProfileOverride ?? baseEntry?.authProfileOverride,
        authProfileOverrideSource: persistedAuthProfileOverrideSource ?? baseEntry?.authProfileOverrideSource,
        authProfileOverrideCompactionCount: persistedAuthProfileOverrideCompactionCount ?? baseEntry?.authProfileOverrideCompactionCount,
        cliSessionIds: baseEntry?.cliSessionIds,
        cliSessionBindings: baseEntry?.cliSessionBindings,
        claudeCliSessionId: baseEntry?.claudeCliSessionId,
        label: persistedLabel ?? baseEntry?.label,
        spawnedBy: persistedSpawnedBy ?? baseEntry?.spawnedBy,
        spawnedWorkspaceDir: persistedSpawnedWorkspaceDir ?? baseEntry?.spawnedWorkspaceDir,
        parentSessionKey: persistedParentSessionKey ?? baseEntry?.parentSessionKey,
        forkedFromParent: persistedForkedFromParent ?? baseEntry?.forkedFromParent,
        spawnDepth: persistedSpawnDepth ?? baseEntry?.spawnDepth,
        subagentRole: persistedSubagentRole ?? baseEntry?.subagentRole,
        subagentControlScope: persistedSubagentControlScope ?? baseEntry?.subagentControlScope,
        sendPolicy: baseEntry?.sendPolicy,
        queueMode: baseEntry?.queueMode,
        queueDebounceMs: baseEntry?.queueDebounceMs,
        queueCap: baseEntry?.queueCap,
        queueDrop: baseEntry?.queueDrop,
        displayName: persistedDisplayName ?? baseEntry?.displayName,
        chatType: baseEntry?.chatType,
        channel: baseEntry?.channel,
        groupId: baseEntry?.groupId,
        subject: baseEntry?.subject,
        groupChannel: baseEntry?.groupChannel,
        space: baseEntry?.space,
        deliveryContext: deliveryFields.deliveryContext,
        // Track originating channel for subagent announce routing.
        lastChannel,
        lastTo,
        lastAccountId,
        lastThreadId,
    };
    const metaPatch = (0, metadata_js_1.deriveSessionMetaPatch)({
        ctx: sessionCtxForState,
        sessionKey,
        existing: sessionEntry,
        groupResolution,
        skipSystemEventOrigin: isSystemEvent,
    });
    if (metaPatch) {
        sessionEntry = { ...sessionEntry, ...metaPatch };
    }
    if (isSystemEvent && !isThread) {
        sessionEntry = {
            ...sessionEntry,
            lastThreadId: undefined,
            deliveryContext: stripThreadIdFromDeliveryContext(sessionEntry.deliveryContext),
            origin: stripThreadIdFromOrigin(sessionEntry.origin),
        };
    }
    if (!sessionEntry.chatType) {
        sessionEntry.chatType = "direct";
    }
    const threadLabel = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ThreadLabel);
    if (threadLabel) {
        sessionEntry.displayName = threadLabel;
    }
    const parentSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ParentSessionKey);
    const alreadyForked = sessionEntry.forkedFromParent === true;
    if (parentSessionKey &&
        parentSessionKey !== sessionKey &&
        sessionStore[parentSessionKey] &&
        !alreadyForked) {
        const parentTokens = sessionStore[parentSessionKey].totalTokens ?? 0;
        if (parentForkMaxTokens > 0 && parentTokens > parentForkMaxTokens) {
            // Parent context is too large — forking would create a thread session
            // that immediately overflows the model's context window. Start fresh
            // instead and mark as forked to prevent re-attempts. See #26905.
            log.warn(`skipping parent fork (parent too large): parentKey=${parentSessionKey} → sessionKey=${sessionKey} ` +
                `parentTokens=${parentTokens} maxTokens=${parentForkMaxTokens}`);
            sessionEntry.forkedFromParent = true;
        }
        else {
            log.warn(`forking from parent session: parentKey=${parentSessionKey} → sessionKey=${sessionKey} ` +
                `parentTokens=${parentTokens}`);
            const forked = await (0, session_fork_js_1.forkSessionFromParent)({
                parentEntry: sessionStore[parentSessionKey],
                agentId,
                sessionsDir: node_path_1.default.dirname(storePath),
            });
            if (forked) {
                sessionId = forked.sessionId;
                sessionEntry.sessionId = forked.sessionId;
                sessionEntry.sessionFile = forked.sessionFile;
                sessionEntry.forkedFromParent = true;
                log.warn(`forked session created: file=${forked.sessionFile}`);
            }
        }
    }
    const threadIdFromSessionKey = (0, thread_info_js_1.parseSessionThreadInfo)(sessionCtxForState.SessionKey ?? sessionKey).threadId;
    const fallbackSessionFile = !sessionEntry.sessionFile
        ? (0, paths_js_1.resolveSessionTranscriptPath)(sessionEntry.sessionId, agentId, ctx.MessageThreadId ?? threadIdFromSessionKey)
        : undefined;
    const resolvedSessionFile = await (0, session_file_js_1.resolveAndPersistSessionFile)({
        sessionId: sessionEntry.sessionId,
        sessionKey,
        sessionStore,
        storePath,
        sessionEntry,
        agentId,
        sessionsDir: node_path_1.default.dirname(storePath),
        fallbackSessionFile,
        activeSessionKey: sessionKey,
        maintenanceConfig,
    });
    sessionEntry = resolvedSessionFile.sessionEntry;
    if (isNewSession) {
        sessionEntry.compactionCount = 0;
        sessionEntry.memoryFlushCompactionCount = undefined;
        sessionEntry.memoryFlushAt = undefined;
        // Clear stale context hash so the first flush in the new session is not
        // incorrectly skipped due to a hash match with the old transcript (#30115).
        sessionEntry.memoryFlushContextHash = undefined;
        // Clear stale token metrics from previous session so /status doesn't
        // display the old session's context usage after /new or /reset.
        sessionEntry.totalTokens = undefined;
        sessionEntry.inputTokens = undefined;
        sessionEntry.outputTokens = undefined;
        sessionEntry.estimatedCostUsd = undefined;
        sessionEntry.contextTokens = undefined;
    }
    // Preserve per-session overrides while resetting compaction state on /new.
    sessionStore[sessionKey] = { ...sessionStore[sessionKey], ...sessionEntry };
    await (0, store_js_1.updateSessionStore)(storePath, (store) => {
        // Preserve per-session overrides while resetting compaction state on /new.
        store[sessionKey] = { ...store[sessionKey], ...sessionEntry };
        if (retiredLegacyMainDelivery) {
            store[retiredLegacyMainDelivery.key] = retiredLegacyMainDelivery.entry;
        }
    }, {
        activeSessionKey: sessionKey,
        maintenanceConfig,
        onWarn: (warning) => (0, session_maintenance_warning_js_1.deliverSessionMaintenanceWarning)({
            cfg,
            sessionKey,
            entry: sessionEntry,
            warning,
        }),
    });
    // Archive old transcript so it doesn't accumulate on disk (#14869).
    let previousSessionTranscript = {};
    if (previousSessionEntry?.sessionId) {
        const { archiveSessionTranscriptsDetailed, resolveStableSessionEndTranscript } = await loadSessionArchiveRuntime();
        const archivedTranscripts = archiveSessionTranscriptsDetailed({
            sessionId: previousSessionEntry.sessionId,
            storePath,
            sessionFile: previousSessionEntry.sessionFile,
            agentId,
            reason: "reset",
        });
        previousSessionTranscript = resolveStableSessionEndTranscript({
            sessionId: previousSessionEntry.sessionId,
            storePath,
            sessionFile: previousSessionEntry.sessionFile,
            agentId,
            archivedTranscripts,
        });
        await (0, pi_bundle_mcp_tools_js_1.disposeSessionMcpRuntime)(previousSessionEntry.sessionId).catch((error) => {
            log.warn(`failed to dispose bundle MCP runtime for session ${previousSessionEntry.sessionId}`, {
                error: String(error),
            });
        });
        await (0, registry_js_1.resetRegisteredAgentHarnessSessions)({
            sessionId: previousSessionEntry.sessionId,
            sessionKey,
            sessionFile: previousSessionEntry.sessionFile,
            reason: previousSessionEndReason ?? "unknown",
        });
    }
    const sessionCtx = {
        ...sessionCtxForState,
        // Keep BodyStripped aligned with Body (best default for agent prompts).
        // RawBody is reserved for command/directive parsing and may omit context.
        BodyStripped: (0, inbound_text_js_1.normalizeInboundTextNewlines)(bodyStripped ??
            sessionCtxForState.BodyForAgent ??
            sessionCtxForState.Body ??
            sessionCtxForState.CommandBody ??
            sessionCtxForState.RawBody ??
            sessionCtxForState.BodyForCommands ??
            ""),
        SessionId: sessionId,
        IsNewSession: isNewSession ? "true" : "false",
    };
    // Run session plugin hooks (fire-and-forget)
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (hookRunner && isNewSession) {
        const effectiveSessionId = sessionId ?? "";
        // If replacing an existing session, fire session_end for the old one
        if (previousSessionEntry?.sessionId && previousSessionEntry.sessionId !== effectiveSessionId) {
            if (hookRunner.hasHooks("session_end")) {
                const payload = (0, session_hooks_js_1.buildSessionEndHookPayload)({
                    sessionId: previousSessionEntry.sessionId,
                    sessionKey,
                    cfg,
                    reason: previousSessionEndReason,
                    sessionFile: previousSessionTranscript.sessionFile,
                    transcriptArchived: previousSessionTranscript.transcriptArchived,
                    nextSessionId: effectiveSessionId,
                });
                void hookRunner.runSessionEnd(payload.event, payload.context).catch(() => { });
            }
        }
        // Fire session_start for the new session
        if (hookRunner.hasHooks("session_start")) {
            const payload = (0, session_hooks_js_1.buildSessionStartHookPayload)({
                sessionId: effectiveSessionId,
                sessionKey,
                cfg,
                resumedFrom: previousSessionEntry?.sessionId,
            });
            void hookRunner.runSessionStart(payload.event, payload.context).catch(() => { });
        }
    }
    return {
        sessionCtx,
        sessionEntry,
        previousSessionEntry,
        sessionStore,
        sessionKey,
        sessionId: sessionId ?? node_crypto_1.default.randomUUID(),
        isNewSession,
        resetTriggered,
        systemSent,
        abortedLastRun,
        storePath,
        sessionScope,
        groupResolution,
        isGroup,
        bodyStripped,
        triggerBodyNormalized,
    };
}
