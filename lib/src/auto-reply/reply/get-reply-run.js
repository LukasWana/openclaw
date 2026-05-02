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
exports.buildExecOverridePromptHint = buildExecOverridePromptHint;
exports.runPreparedReply = runPreparedReply;
const node_crypto_1 = __importDefault(require("node:crypto"));
const session_override_js_1 = require("../../agents/auth-profiles/session-override.js");
const fast_mode_js_1 = require("../../agents/fast-mode.js");
const sandbox_info_js_1 = require("../../agents/pi-embedded-runner/sandbox-info.js");
const spawned_context_js_1 = require("../../agents/spawned-context.js");
const group_js_1 = require("../../config/sessions/group.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_js_1 = require("../../config/sessions/store.js");
const globals_js_1 = require("../../globals.js");
const command_queue_js_1 = require("../../process/command-queue.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_utils_js_1 = require("../../utils/provider-utils.js");
const command_detection_js_1 = require("../command-detection.js");
const envelope_js_1 = require("../envelope.js");
const thinking_js_1 = require("../thinking.js");
const tokens_js_1 = require("../tokens.js");
const body_js_1 = require("./body.js");
const get_reply_fast_path_js_1 = require("./get-reply-fast-path.js");
const get_reply_run_queue_js_1 = require("./get-reply-run-queue.js");
const groups_js_1 = require("./groups.js");
const inbound_meta_js_1 = require("./inbound-meta.js");
const origin_routing_js_1 = require("./origin-routing.js");
const prompt_prelude_js_1 = require("./prompt-prelude.js");
const queue_policy_js_1 = require("./queue-policy.js");
const settings_runtime_js_1 = require("./queue/settings-runtime.js");
const session_reset_prompt_js_1 = require("./session-reset-prompt.js");
const session_reset_prompt_js_2 = require("./session-reset-prompt.js");
const session_system_events_js_1 = require("./session-system-events.js");
const startup_context_js_1 = require("./startup-context.js");
const typing_mode_js_1 = require("./typing-mode.js");
const typing_policy_js_1 = require("./typing-policy.js");
function buildExecOverridePromptHint(params) {
    const exec = params.execOverrides;
    if (!exec && params.elevatedLevel === "off") {
        return undefined;
    }
    const parts = [
        exec?.host ? `host=${exec.host}` : undefined,
        exec?.security ? `security=${exec.security}` : undefined,
        exec?.ask ? `ask=${exec.ask}` : undefined,
        exec?.node ? `node=${exec.node}` : undefined,
    ].filter(Boolean);
    const execLine = parts.length > 0
        ? `Current session exec defaults: ${parts.join(" ")}.`
        : "Current session exec defaults: inherited from configured agent/global defaults.";
    const elevatedLine = `Current elevated level: ${params.elevatedLevel}.`;
    const fullAccessLine = params.fullAccessAvailable === false
        ? `Auto-approved /elevated full is unavailable here (${params.fullAccessBlockedReason ?? "runtime"}). Do not ask the user to switch to /elevated full.`
        : undefined;
    return [
        "## Current Exec Session State",
        execLine,
        elevatedLine,
        fullAccessLine,
        "If the user asks to run a command, use the current exec state above. Do not assume a prior denial still applies after `/exec` or `/elevated` changed.",
    ]
        .filter(Boolean)
        .join("\n");
}
let piEmbeddedRuntimePromise = null;
let agentRunnerRuntimePromise = null;
let sessionUpdatesRuntimePromise = null;
let sessionStoreRuntimePromise = null;
const UNTRUSTED_SYSTEM_EVENT_LINE_RE = /^System \(untrusted\):/m;
function loadPiEmbeddedRuntime() {
    piEmbeddedRuntimePromise ?? (piEmbeddedRuntimePromise = Promise.resolve().then(() => __importStar(require("../../agents/pi-embedded.runtime.js"))));
    return piEmbeddedRuntimePromise;
}
function loadAgentRunnerRuntime() {
    agentRunnerRuntimePromise ?? (agentRunnerRuntimePromise = Promise.resolve().then(() => __importStar(require("./agent-runner.runtime.js"))));
    return agentRunnerRuntimePromise;
}
function loadSessionUpdatesRuntime() {
    sessionUpdatesRuntimePromise ?? (sessionUpdatesRuntimePromise = Promise.resolve().then(() => __importStar(require("./session-updates.runtime.js"))));
    return sessionUpdatesRuntimePromise;
}
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
function stripPromptThinkingDirectives(body) {
    return body
        .split("\n")
        .map((line) => line
        .replace(/(^|\s)\/(?:thinking|think|t)(?=$|\s|:)(?:\s*:\s*|\s+)?[A-Za-z-]*/gi, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trimEnd())
        .join("\n");
}
async function runPreparedReply(params) {
    const { ctx, sessionCtx, cfg, agentId, agentDir, agentCfg, sessionCfg, commandAuthorized, command, allowTextCommands, directives, defaultActivation, elevatedEnabled, elevatedAllowed, blockStreamingEnabled, blockReplyChunking, resolvedBlockStreamingBreak, modelState, provider, model, perMessageQueueMode, perMessageQueueOptions, typing, opts, defaultModel, timeoutMs, isNewSession, resetTriggered, systemSent, sessionKey, sessionId, storePath, workspaceDir, sessionStore, } = params;
    let { sessionEntry, resolvedThinkLevel, resolvedVerboseLevel, resolvedReasoningLevel, resolvedElevatedLevel, execOverrides, abortedLastRun, } = params;
    const useFastReplyRuntime = (0, get_reply_fast_path_js_1.shouldUseReplyFastTestRuntime)({
        cfg,
        isFastTestEnv: process.env.OPENCLAW_TEST_FAST === "1",
    });
    const fullAccessState = (0, sandbox_info_js_1.resolveEmbeddedFullAccessState)({
        execElevated: {
            enabled: elevatedEnabled,
            allowed: elevatedAllowed,
            defaultLevel: resolvedElevatedLevel ?? "off",
        },
    });
    let currentSystemSent = systemSent;
    const isFirstTurnInSession = isNewSession || !currentSystemSent;
    const isGroupChat = sessionCtx.ChatType === "group";
    const wasMentioned = ctx.WasMentioned === true;
    const isHeartbeat = opts?.isHeartbeat === true;
    const { typingPolicy, suppressTyping } = (0, typing_policy_js_1.resolveRunTypingPolicy)({
        requestedPolicy: opts?.typingPolicy,
        suppressTyping: opts?.suppressTyping === true,
        isHeartbeat,
        originatingChannel: ctx.OriginatingChannel,
    });
    const typingMode = (0, typing_mode_js_1.resolveTypingMode)({
        configured: sessionCfg?.typingMode ?? agentCfg?.typingMode,
        isGroupChat,
        wasMentioned,
        isHeartbeat,
        typingPolicy,
        suppressTyping,
    });
    const shouldInjectGroupIntro = Boolean(isGroupChat && (isFirstTurnInSession || sessionEntry?.groupActivationNeedsSystemIntro));
    // Always include persistent group chat context (name, participants, reply guidance)
    const groupChatContext = isGroupChat ? (0, groups_js_1.buildGroupChatContext)({ sessionCtx }) : "";
    // Behavioral intro (activation mode, lurking, etc.) only on first turn / activation needed
    const groupIntro = shouldInjectGroupIntro
        ? (0, groups_js_1.buildGroupIntro)({
            cfg,
            sessionCtx,
            sessionEntry,
            defaultActivation,
            silentToken: tokens_js_1.SILENT_REPLY_TOKEN,
        })
        : "";
    const groupSystemPrompt = (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.GroupSystemPrompt) ?? "";
    const inboundMetaPrompt = (0, inbound_meta_js_1.buildInboundMetaSystemPrompt)(isNewSession ? sessionCtx : { ...sessionCtx, ThreadStarterBody: undefined }, { includeFormattingHints: !useFastReplyRuntime });
    const extraSystemPromptParts = [
        inboundMetaPrompt,
        groupChatContext,
        groupIntro,
        groupSystemPrompt,
        buildExecOverridePromptHint({
            execOverrides,
            elevatedLevel: resolvedElevatedLevel,
            fullAccessAvailable: fullAccessState.available,
            fullAccessBlockedReason: fullAccessState.blockedReason,
        }),
    ].filter(Boolean);
    const baseBody = sessionCtx.BodyStripped ?? sessionCtx.Body ?? "";
    // Use CommandBody/RawBody for bare reset detection (clean message without structural context).
    const rawBodyTrimmed = (ctx.CommandBody ?? ctx.RawBody ?? ctx.Body ?? "").trim();
    const baseBodyTrimmedRaw = baseBody.trim();
    const normalizedCommandBody = command.commandBodyNormalized.trim();
    const isWholeMessageCommand = normalizedCommandBody === rawBodyTrimmed ||
        normalizedCommandBody === rawBodyTrimmed.toLowerCase();
    const isResetOrNewCommand = /^\/(new|reset)(?:\s|$)/.test(normalizedCommandBody);
    if (allowTextCommands &&
        (!commandAuthorized || !command.isAuthorizedSender) &&
        isWholeMessageCommand &&
        ((0, command_detection_js_1.hasControlCommand)(rawBodyTrimmed, cfg) || isResetOrNewCommand)) {
        typing.cleanup();
        return undefined;
    }
    const isBareNewOrReset = /^\/(new|reset)$/.test(normalizedCommandBody);
    const isBareSessionReset = isNewSession &&
        ((baseBodyTrimmedRaw.length === 0 && rawBodyTrimmed.length > 0) || isBareNewOrReset);
    const startupAction = /^\/reset(?:\s|$)/.test(normalizedCommandBody) ? "reset" : "new";
    const spawnedWorkspaceOverride = (0, spawned_context_js_1.resolveIngressWorkspaceOverrideForSpawnedRun)({
        spawnedBy: sessionEntry?.spawnedBy,
        workspaceDir: sessionEntry?.spawnedWorkspaceDir,
    });
    const bareResetPromptState = isBareSessionReset && workspaceDir
        ? await (0, session_reset_prompt_js_1.resolveBareSessionResetPromptState)({
            cfg,
            workspaceDir,
            isPrimaryRun: !(0, session_key_js_1.isSubagentSessionKey)(sessionKey) && !(0, session_key_js_1.isAcpSessionKey)(sessionKey),
            isCanonicalWorkspace: !spawnedWorkspaceOverride,
            hasBootstrapFileAccess: (0, session_reset_prompt_js_2.resolveBareResetBootstrapFileAccess)({
                cfg,
                agentId,
                sessionKey,
                workspaceDir,
                modelProvider: provider,
                modelId: model,
            }),
        })
        : null;
    const startupContextPrelude = isBareSessionReset &&
        bareResetPromptState?.shouldPrependStartupContext !== false &&
        (0, startup_context_js_1.shouldApplyStartupContext)({ cfg, action: startupAction })
        ? await (0, startup_context_js_1.buildSessionStartupContextPrelude)({
            workspaceDir,
            cfg,
        })
        : null;
    const baseBodyFinal = isBareSessionReset
        ? (bareResetPromptState?.prompt ?? "")
        : stripPromptThinkingDirectives(baseBody);
    const envelopeOptions = (0, envelope_js_1.resolveEnvelopeFormatOptions)(cfg);
    const inboundUserContext = (0, inbound_meta_js_1.buildInboundUserContextPrefix)(isNewSession
        ? {
            ...sessionCtx,
            ...((0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.ThreadHistoryBody)
                ? { InboundHistory: undefined, ThreadStarterBody: undefined }
                : {}),
        }
        : { ...sessionCtx, ThreadStarterBody: undefined }, envelopeOptions);
    const baseBodyForPrompt = isBareSessionReset
        ? [startupContextPrelude, baseBodyFinal].filter(Boolean).join("\n\n")
        : [inboundUserContext, baseBodyFinal].filter(Boolean).join("\n\n");
    const hasUserBody = baseBodyFinal.trim().length > 0;
    const hasMediaAttachment = Boolean(sessionCtx.MediaPath || (sessionCtx.MediaPaths && sessionCtx.MediaPaths.length > 0));
    if (!hasUserBody && !hasMediaAttachment) {
        // Skip onReplyStart when typing is suppressed (e.g. sendPolicy deny) —
        // otherwise channels that wire onReplyStart to typing indicators leak
        // visible signals even though outbound delivery is suppressed.
        if (!suppressTyping) {
            await typing.onReplyStart();
        }
        (0, globals_js_1.logVerbose)("Inbound body empty after normalization; skipping agent run");
        typing.cleanup();
        return {
            text: "I didn't receive any text in your message. Please resend or add a caption.",
        };
    }
    // Prefix-only inbound metadata should not force a run on empty turns. When media
    // arrives without text, keep the contextual prefix but append a minimal placeholder
    // so the embedded runner can inject the attachment.
    const effectiveBaseBody = hasUserBody
        ? baseBodyForPrompt
        : [inboundUserContext, "[User sent media without caption]"].filter(Boolean).join("\n\n");
    let prefixedBodyBase = await (0, body_js_1.applySessionHints)({
        baseBody: effectiveBaseBody,
        abortedLastRun,
        sessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        abortKey: command.abortKey,
    });
    const isGroupSession = sessionEntry?.chatType === "group" || sessionEntry?.chatType === "channel";
    const isMainSession = !isGroupSession && sessionKey === (0, session_key_js_1.normalizeMainKey)(sessionCfg?.mainKey);
    // Extract first-token think hint from the user body BEFORE prepending system events.
    // If done after, the System: prefix becomes parts[0] and silently shadows any
    // low|medium|high shorthand the user typed.
    if (!resolvedThinkLevel && prefixedBodyBase) {
        const parts = prefixedBodyBase.split(/\s+/);
        const maybeLevel = (0, thinking_js_1.normalizeThinkLevel)(parts[0]);
        if (maybeLevel && (maybeLevel !== "xhigh" || (0, thinking_js_1.supportsXHighThinking)(provider, model))) {
            resolvedThinkLevel = maybeLevel;
            prefixedBodyBase = parts.slice(1).join(" ").trim();
        }
    }
    const prefixedBodyCore = prefixedBodyBase;
    const threadStarterBody = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ThreadStarterBody);
    const threadHistoryBody = (0, string_coerce_js_1.normalizeOptionalString)(ctx.ThreadHistoryBody);
    const threadContextNote = threadHistoryBody
        ? `[Thread history - for context]\n${threadHistoryBody}`
        : threadStarterBody
            ? `[Thread starter - for context]\n${threadStarterBody}`
            : undefined;
    const drainedSystemEventBlocks = [];
    let forceSenderIsOwnerFalseFromSystemEvents = false;
    const rebuildPromptBodies = async () => {
        if (!useFastReplyRuntime) {
            const eventsBlock = await (0, session_system_events_js_1.drainFormattedSystemEvents)({
                cfg,
                sessionKey,
                isMainSession,
                isNewSession,
            });
            if (eventsBlock) {
                drainedSystemEventBlocks.push(eventsBlock);
                if (UNTRUSTED_SYSTEM_EVENT_LINE_RE.test(eventsBlock)) {
                    forceSenderIsOwnerFalseFromSystemEvents = true;
                }
            }
        }
        return (0, prompt_prelude_js_1.buildReplyPromptBodies)({
            ctx,
            sessionCtx,
            effectiveBaseBody,
            prefixedBody: prefixedBodyCore,
            threadContextNote,
            systemEventBlocks: drainedSystemEventBlocks,
        });
    };
    const skillResult = process.env.OPENCLAW_TEST_FAST === "1"
        ? {
            sessionEntry,
            skillsSnapshot: sessionEntry?.skillsSnapshot,
            systemSent: currentSystemSent,
        }
        : await (async () => {
            const { ensureSkillSnapshot } = await loadSessionUpdatesRuntime();
            return ensureSkillSnapshot({
                sessionEntry,
                sessionStore,
                sessionKey,
                storePath,
                sessionId,
                isFirstTurnInSession,
                workspaceDir,
                cfg,
                skillFilter: opts?.skillFilter,
            });
        })();
    sessionEntry = skillResult.sessionEntry ?? sessionEntry;
    currentSystemSent = skillResult.systemSent;
    const skillsSnapshot = skillResult.skillsSnapshot;
    let { prefixedCommandBody, queuedBody } = await rebuildPromptBodies();
    if (!resolvedThinkLevel) {
        resolvedThinkLevel = await modelState.resolveDefaultThinkingLevel();
    }
    if (resolvedThinkLevel === "xhigh" && !(0, thinking_js_1.supportsXHighThinking)(provider, model)) {
        const explicitThink = directives.hasThinkDirective && directives.thinkLevel !== undefined;
        if (explicitThink) {
            typing.cleanup();
            return {
                text: `Thinking level "xhigh" is only supported for ${(0, thinking_js_1.formatXHighModelHint)()}. Use /think high or switch to one of those models.`,
            };
        }
        resolvedThinkLevel = "high";
        if (sessionEntry && sessionStore && sessionKey && sessionEntry.thinkingLevel === "xhigh") {
            sessionEntry.thinkingLevel = "high";
            sessionEntry.updatedAt = Date.now();
            sessionStore[sessionKey] = sessionEntry;
            if (storePath) {
                const { updateSessionStore } = await loadSessionStoreRuntime();
                await updateSessionStore(storePath, (store) => {
                    store[sessionKey] = sessionEntry;
                });
            }
        }
    }
    const sessionIdFinal = sessionId ?? node_crypto_1.default.randomUUID();
    const sessionFilePathOptions = (0, paths_js_1.resolveSessionFilePathOptions)({ agentId, storePath });
    const resolvePreparedSessionState = () => {
        const latestSessionEntry = sessionStore && sessionKey
            ? ((0, store_js_1.resolveSessionStoreEntry)({
                store: sessionStore,
                sessionKey,
            }).existing ?? sessionEntry)
            : sessionEntry;
        const latestSessionId = latestSessionEntry?.sessionId ?? sessionIdFinal;
        return {
            sessionEntry: latestSessionEntry,
            sessionId: latestSessionId,
            sessionFile: (0, paths_js_1.resolveSessionFilePath)(latestSessionId, latestSessionEntry, sessionFilePathOptions),
        };
    };
    let preparedSessionState = resolvePreparedSessionState();
    const resolvedQueue = useFastReplyRuntime
        ? {
            mode: "collect",
            debounceMs: 0,
            cap: 1,
            dropPolicy: "summarize",
        }
        : (0, settings_runtime_js_1.resolveQueueSettings)({
            cfg,
            channel: sessionCtx.Provider,
            sessionEntry,
            inlineMode: perMessageQueueMode,
            inlineOptions: perMessageQueueOptions,
        });
    const piRuntime = useFastReplyRuntime ? null : await loadPiEmbeddedRuntime();
    const sessionLaneKey = piRuntime
        ? piRuntime.resolveEmbeddedSessionLane(sessionKey ?? sessionIdFinal)
        : undefined;
    const laneSize = sessionLaneKey ? (0, command_queue_js_1.getQueueSize)(sessionLaneKey) : 0;
    if (resolvedQueue.mode === "interrupt" && sessionLaneKey && laneSize > 0) {
        const cleared = (0, command_queue_js_1.clearCommandLane)(sessionLaneKey);
        const activeSessionId = piRuntime?.resolveActiveEmbeddedRunSessionId(sessionKey);
        const aborted = piRuntime?.abortEmbeddedPiRun(activeSessionId ?? preparedSessionState.sessionId);
        (0, globals_js_1.logVerbose)(`Interrupting ${sessionLaneKey} (cleared ${cleared}, aborted=${aborted})`);
    }
    let authProfileId = useFastReplyRuntime
        ? undefined
        : await (0, session_override_js_1.resolveSessionAuthProfileOverride)({
            cfg,
            provider,
            agentDir,
            sessionEntry: preparedSessionState.sessionEntry,
            sessionStore,
            sessionKey,
            storePath,
            isNewSession,
        });
    const { runReplyAgent } = await loadAgentRunnerRuntime();
    const queueKey = sessionKey ?? sessionIdFinal;
    preparedSessionState = resolvePreparedSessionState();
    const resolveActiveQueueSessionId = () => piRuntime?.resolveActiveEmbeddedRunSessionId(sessionKey) ?? preparedSessionState.sessionId;
    const resolveQueueBusyState = () => {
        const activeSessionId = resolveActiveQueueSessionId();
        if (!activeSessionId || !piRuntime) {
            return { activeSessionId: undefined, isActive: false, isStreaming: false };
        }
        return {
            activeSessionId,
            isActive: piRuntime.isEmbeddedPiRunActive(activeSessionId),
            isStreaming: piRuntime.isEmbeddedPiRunStreaming(activeSessionId),
        };
    };
    let { activeSessionId, isActive, isStreaming } = resolveQueueBusyState();
    const shouldSteer = resolvedQueue.mode === "steer" || resolvedQueue.mode === "steer-backlog";
    const shouldFollowup = resolvedQueue.mode === "followup" ||
        resolvedQueue.mode === "collect" ||
        resolvedQueue.mode === "steer-backlog";
    const activeRunQueueAction = (0, queue_policy_js_1.resolveActiveRunQueueAction)({
        isActive,
        isHeartbeat: opts?.isHeartbeat === true,
        shouldFollowup,
        queueMode: resolvedQueue.mode,
    });
    if (isActive && activeRunQueueAction === "run-now") {
        const queueState = await (0, get_reply_run_queue_js_1.resolvePreparedReplyQueueState)({
            activeRunQueueAction,
            activeSessionId: activeSessionId ?? resolveActiveQueueSessionId(),
            queueMode: resolvedQueue.mode,
            sessionKey,
            sessionId: sessionIdFinal,
            abortActiveRun: (activeRunSessionId) => piRuntime?.abortEmbeddedPiRun(activeRunSessionId) ?? false,
            waitForActiveRunEnd: (activeRunSessionId) => piRuntime?.waitForEmbeddedPiRunEnd(activeRunSessionId) ?? Promise.resolve(undefined),
            refreshPreparedState: async () => {
                preparedSessionState = resolvePreparedSessionState();
                authProfileId = useFastReplyRuntime
                    ? undefined
                    : await (0, session_override_js_1.resolveSessionAuthProfileOverride)({
                        cfg,
                        provider,
                        agentDir,
                        sessionEntry: preparedSessionState.sessionEntry,
                        sessionStore,
                        sessionKey,
                        storePath,
                        isNewSession,
                    });
                preparedSessionState = resolvePreparedSessionState();
                ({ prefixedCommandBody, queuedBody } = await rebuildPromptBodies());
            },
            resolveBusyState: resolveQueueBusyState,
        });
        if (queueState.kind === "reply") {
            typing.cleanup();
            return queueState.reply;
        }
        ({ activeSessionId, isActive, isStreaming } = queueState.busyState);
    }
    const authProfileIdSource = preparedSessionState.sessionEntry?.authProfileOverrideSource;
    const followupRun = {
        prompt: queuedBody,
        messageId: sessionCtx.MessageSidFull ?? sessionCtx.MessageSid,
        summaryLine: baseBodyTrimmedRaw,
        enqueuedAt: Date.now(),
        // Originating channel for reply routing.
        originatingChannel: ctx.OriginatingChannel,
        originatingTo: ctx.OriginatingTo,
        originatingAccountId: sessionCtx.AccountId,
        originatingThreadId: ctx.MessageThreadId,
        originatingChatType: ctx.ChatType,
        run: {
            agentId,
            agentDir,
            sessionId: preparedSessionState.sessionId,
            sessionKey,
            messageProvider: (0, origin_routing_js_1.resolveOriginMessageProvider)({
                originatingChannel: ctx.OriginatingChannel ?? sessionCtx.OriginatingChannel,
                // Prefer Provider over Surface for fallback channel identity.
                // Surface can carry relayed metadata (for example "webchat") while Provider
                // still reflects the active channel that should own tool routing.
                provider: ctx.Provider ?? ctx.Surface ?? sessionCtx.Provider,
            }),
            agentAccountId: sessionCtx.AccountId,
            groupId: (0, group_js_1.resolveGroupSessionKey)(sessionCtx)?.id ?? undefined,
            groupChannel: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.GroupChannel) ??
                (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.GroupSubject),
            groupSpace: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.GroupSpace),
            senderId: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderId),
            senderName: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderName),
            senderUsername: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderUsername),
            senderE164: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderE164),
            senderIsOwner: forceSenderIsOwnerFalseFromSystemEvents ? false : command.senderIsOwner,
            traceAuthorized: (forceSenderIsOwnerFalseFromSystemEvents ? false : command.senderIsOwner) ||
                (ctx.GatewayClientScopes ?? []).includes("operator.admin"),
            sessionFile: preparedSessionState.sessionFile,
            workspaceDir,
            config: cfg,
            skillsSnapshot,
            provider,
            model,
            authProfileId,
            authProfileIdSource,
            thinkLevel: resolvedThinkLevel,
            fastMode: useFastReplyRuntime
                ? false
                : (0, fast_mode_js_1.resolveFastModeState)({
                    cfg,
                    provider,
                    model,
                    agentId,
                    sessionEntry: preparedSessionState.sessionEntry,
                }).enabled,
            verboseLevel: resolvedVerboseLevel,
            reasoningLevel: resolvedReasoningLevel,
            elevatedLevel: resolvedElevatedLevel,
            execOverrides,
            bashElevated: {
                enabled: elevatedEnabled,
                allowed: elevatedAllowed,
                defaultLevel: resolvedElevatedLevel ?? "off",
                fullAccessAvailable: fullAccessState.available,
                ...(fullAccessState.blockedReason
                    ? { fullAccessBlockedReason: fullAccessState.blockedReason }
                    : {}),
            },
            timeoutMs,
            blockReplyBreak: resolvedBlockStreamingBreak,
            ownerNumbers: command.ownerList.length > 0 ? command.ownerList : undefined,
            inputProvenance: ctx.InputProvenance ?? sessionCtx.InputProvenance,
            extraSystemPrompt: extraSystemPromptParts.join("\n\n") || undefined,
            skipProviderRuntimeHints: useFastReplyRuntime,
            ...(!useFastReplyRuntime &&
                (0, provider_utils_js_1.isReasoningTagProvider)(provider, {
                    config: cfg,
                    workspaceDir,
                    modelId: model,
                })
                ? { enforceFinalTag: true }
                : {}),
        },
    };
    return runReplyAgent({
        commandBody: prefixedCommandBody,
        followupRun,
        queueKey,
        resolvedQueue,
        shouldSteer,
        shouldFollowup,
        isActive,
        isRunActive: () => {
            const latestSessionState = resolvePreparedSessionState();
            const latestActiveSessionId = piRuntime?.resolveActiveEmbeddedRunSessionId(sessionKey) ?? latestSessionState.sessionId;
            return piRuntime?.isEmbeddedPiRunActive(latestActiveSessionId) ?? false;
        },
        isStreaming,
        opts,
        typing,
        sessionEntry: preparedSessionState.sessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        defaultModel,
        agentCfgContextTokens: agentCfg?.contextTokens,
        resolvedVerboseLevel: resolvedVerboseLevel ?? "off",
        isNewSession,
        blockStreamingEnabled,
        blockReplyChunking,
        resolvedBlockStreamingBreak,
        sessionCtx,
        shouldInjectGroupIntro,
        typingMode,
        resetTriggered,
    });
}
