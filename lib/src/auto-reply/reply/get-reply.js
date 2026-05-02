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
exports.getReplyFromConfig = getReplyFromConfig;
const promises_1 = __importDefault(require("node:fs/promises"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const timeout_js_1 = require("../../agents/timeout.js");
const workspace_js_1 = require("../../agents/workspace.js");
const model_overrides_js_1 = require("../../channels/model-overrides.js");
const config_js_1 = require("../../config/config.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const thinking_js_1 = require("../thinking.js");
const tokens_js_1 = require("../tokens.js");
const directive_handling_defaults_js_1 = require("./directive-handling.defaults.js");
const get_reply_directives_utils_js_1 = require("./get-reply-directives-utils.js");
const get_reply_directives_js_1 = require("./get-reply-directives.js");
const get_reply_fast_path_js_1 = require("./get-reply-fast-path.js");
const get_reply_inline_actions_js_1 = require("./get-reply-inline-actions.js");
const get_reply_run_js_1 = require("./get-reply-run.js");
const inbound_context_js_1 = require("./inbound-context.js");
const message_preprocess_hooks_js_1 = require("./message-preprocess-hooks.js");
const model_selection_js_2 = require("./model-selection.js");
const session_js_1 = require("./session.js");
const stored_model_override_js_1 = require("./stored-model-override.js");
const typing_js_1 = require("./typing.js");
let sessionResetModelRuntimePromise = null;
let stageSandboxMediaRuntimePromise = null;
function loadSessionResetModelRuntime() {
    sessionResetModelRuntimePromise ?? (sessionResetModelRuntimePromise = Promise.resolve().then(() => __importStar(require("./session-reset-model.runtime.js"))));
    return sessionResetModelRuntimePromise;
}
function loadStageSandboxMediaRuntime() {
    stageSandboxMediaRuntimePromise ?? (stageSandboxMediaRuntimePromise = Promise.resolve().then(() => __importStar(require("./stage-sandbox-media.runtime.js"))));
    return stageSandboxMediaRuntimePromise;
}
let hookRunnerGlobalPromise = null;
let originRoutingPromise = null;
function loadHookRunnerGlobal() {
    hookRunnerGlobalPromise ?? (hookRunnerGlobalPromise = Promise.resolve().then(() => __importStar(require("../../plugins/hook-runner-global.js"))));
    return hookRunnerGlobalPromise;
}
function loadOriginRouting() {
    originRoutingPromise ?? (originRoutingPromise = Promise.resolve().then(() => __importStar(require("./origin-routing.js"))));
    return originRoutingPromise;
}
function mergeSkillFilters(channelFilter, agentFilter) {
    const normalize = (list) => {
        if (!Array.isArray(list)) {
            return undefined;
        }
        return (0, string_normalization_js_1.normalizeStringEntries)(list);
    };
    const channel = normalize(channelFilter);
    const agent = normalize(agentFilter);
    if (!channel && !agent) {
        return undefined;
    }
    if (!channel) {
        return agent;
    }
    if (!agent) {
        return channel;
    }
    if (channel.length === 0 || agent.length === 0) {
        return [];
    }
    const agentSet = new Set(agent);
    return channel.filter((name) => agentSet.has(name));
}
function hasInboundMedia(ctx) {
    return Boolean(ctx.StickerMediaIncluded ||
        ctx.Sticker ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaPath) ||
        (0, string_coerce_js_1.normalizeOptionalString)(ctx.MediaUrl) ||
        ctx.MediaPaths?.some((value) => (0, string_coerce_js_1.normalizeOptionalString)(value)) ||
        ctx.MediaUrls?.some((value) => (0, string_coerce_js_1.normalizeOptionalString)(value)) ||
        ctx.MediaTypes?.length);
}
function hasLinkCandidate(ctx) {
    const message = ctx.BodyForCommands ?? ctx.CommandBody ?? ctx.RawBody ?? ctx.Body;
    if (!message) {
        return false;
    }
    return /\bhttps?:\/\/\S+/i.test(message);
}
async function applyMediaUnderstandingIfNeeded(params) {
    if (!hasInboundMedia(params.ctx)) {
        return false;
    }
    const { applyMediaUnderstanding } = await Promise.resolve().then(() => __importStar(require("../../media-understanding/apply.runtime.js")));
    await applyMediaUnderstanding(params);
    return true;
}
async function applyLinkUnderstandingIfNeeded(params) {
    if (!hasLinkCandidate(params.ctx)) {
        return false;
    }
    const { applyLinkUnderstanding } = await Promise.resolve().then(() => __importStar(require("../../link-understanding/apply.runtime.js")));
    await applyLinkUnderstanding(params);
    return true;
}
async function getReplyFromConfig(ctx, opts, configOverride) {
    const isFastTestEnv = process.env.OPENCLAW_TEST_FAST === "1";
    const cfg = (0, get_reply_fast_path_js_1.resolveGetReplyConfig)({
        loadConfig: config_js_1.loadConfig,
        isFastTestEnv,
        configOverride,
    });
    const useFastTestBootstrap = (0, get_reply_fast_path_js_1.shouldUseReplyFastTestBootstrap)({
        isFastTestEnv,
        configOverride,
    });
    const useFastTestRuntime = (0, get_reply_fast_path_js_1.shouldUseReplyFastTestRuntime)({
        cfg,
        isFastTestEnv,
    });
    const targetSessionKey = ctx.CommandSource === "native"
        ? (0, string_coerce_js_1.normalizeOptionalString)(ctx.CommandTargetSessionKey)
        : undefined;
    const agentSessionKey = targetSessionKey || ctx.SessionKey;
    const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: agentSessionKey,
        config: cfg,
    });
    const mergedSkillFilter = mergeSkillFilters(opts?.skillFilter, (0, agent_scope_js_1.resolveAgentSkillsFilter)(cfg, agentId));
    const resolvedOpts = mergedSkillFilter !== undefined ? { ...opts, skillFilter: mergedSkillFilter } : opts;
    const agentCfg = cfg.agents?.defaults;
    const sessionCfg = cfg.session;
    const { defaultProvider, defaultModel, aliasIndex } = (0, directive_handling_defaults_js_1.resolveDefaultModel)({
        cfg,
        agentId,
    });
    let provider = defaultProvider;
    let model = defaultModel;
    let hasResolvedHeartbeatModelOverride = false;
    if (opts?.isHeartbeat) {
        // Prefer the resolved per-agent heartbeat model passed from the heartbeat runner,
        // fall back to the global defaults heartbeat model for backward compatibility.
        const heartbeatRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts.heartbeatModelOverride) ??
            (0, string_coerce_js_1.normalizeOptionalString)(agentCfg?.heartbeat?.model) ??
            "";
        const heartbeatRef = heartbeatRaw
            ? (0, model_selection_js_1.resolveModelRefFromString)({
                raw: heartbeatRaw,
                defaultProvider,
                aliasIndex,
            })
            : null;
        if (heartbeatRef) {
            provider = heartbeatRef.ref.provider;
            model = heartbeatRef.ref.model;
            hasResolvedHeartbeatModelOverride = true;
        }
    }
    const workspaceDirRaw = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId) ?? workspace_js_1.DEFAULT_AGENT_WORKSPACE_DIR;
    const workspace = useFastTestBootstrap
        ? (await promises_1.default.mkdir(workspaceDirRaw, { recursive: true }), { dir: workspaceDirRaw })
        : await (0, workspace_js_1.ensureAgentWorkspace)({
            dir: workspaceDirRaw,
            ensureBootstrapFiles: !agentCfg?.skipBootstrap && !isFastTestEnv,
        });
    const workspaceDir = workspace.dir;
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, agentId);
    const timeoutMs = (0, timeout_js_1.resolveAgentTimeoutMs)({ cfg, overrideSeconds: opts?.timeoutOverrideSeconds });
    const configuredTypingSeconds = agentCfg?.typingIntervalSeconds ?? sessionCfg?.typingIntervalSeconds;
    const typingIntervalSeconds = typeof configuredTypingSeconds === "number" ? configuredTypingSeconds : 6;
    const typing = (0, typing_js_1.createTypingController)({
        onReplyStart: opts?.onReplyStart,
        onCleanup: opts?.onTypingCleanup,
        typingIntervalSeconds,
        silentToken: tokens_js_1.SILENT_REPLY_TOKEN,
        log: runtime_js_1.defaultRuntime.log,
    });
    opts?.onTypingController?.(typing);
    const finalized = (0, inbound_context_js_1.finalizeInboundContext)(ctx);
    if (!isFastTestEnv) {
        await applyMediaUnderstandingIfNeeded({
            ctx: finalized,
            cfg,
            agentDir,
            activeModel: { provider, model },
        });
        await applyLinkUnderstandingIfNeeded({
            ctx: finalized,
            cfg,
        });
    }
    (0, message_preprocess_hooks_js_1.emitPreAgentMessageHooks)({
        ctx: finalized,
        cfg,
        isFastTestEnv,
    });
    const commandAuthorized = finalized.CommandAuthorized;
    const sessionState = useFastTestBootstrap
        ? (0, get_reply_fast_path_js_1.initFastReplySessionState)({
            ctx: finalized,
            cfg,
            agentId,
            commandAuthorized,
            workspaceDir,
        })
        : await (0, session_js_1.initSessionState)({
            ctx: finalized,
            cfg,
            commandAuthorized,
        });
    let { sessionCtx, sessionEntry, previousSessionEntry, sessionStore, sessionKey, sessionId, isNewSession, resetTriggered, systemSent, abortedLastRun, storePath, sessionScope, groupResolution, isGroup, triggerBodyNormalized, bodyStripped, } = sessionState;
    if (resetTriggered && (0, string_coerce_js_1.normalizeOptionalString)(bodyStripped)) {
        const { applyResetModelOverride } = await loadSessionResetModelRuntime();
        await applyResetModelOverride({
            cfg,
            agentId,
            resetTriggered,
            bodyStripped,
            sessionCtx,
            ctx: finalized,
            sessionEntry,
            sessionStore,
            sessionKey,
            storePath,
            defaultProvider,
            defaultModel,
            aliasIndex,
        });
    }
    const channelModelOverride = (0, model_overrides_js_1.resolveChannelModelOverride)({
        cfg,
        channel: groupResolution?.channel ??
            sessionEntry.channel ??
            sessionEntry.origin?.provider ??
            (typeof finalized.OriginatingChannel === "string"
                ? finalized.OriginatingChannel
                : undefined) ??
            finalized.Provider,
        groupId: groupResolution?.id ?? sessionEntry.groupId,
        groupChatType: sessionEntry.chatType ?? sessionCtx.ChatType ?? finalized.ChatType,
        groupChannel: sessionEntry.groupChannel ?? sessionCtx.GroupChannel ?? finalized.GroupChannel,
        groupSubject: sessionEntry.subject ?? sessionCtx.GroupSubject ?? finalized.GroupSubject,
        parentSessionKey: sessionCtx.ParentSessionKey,
    });
    const hasSessionModelOverride = Boolean((0, string_coerce_js_1.normalizeOptionalString)(sessionEntry.modelOverride) ||
        (0, string_coerce_js_1.normalizeOptionalString)(sessionEntry.providerOverride));
    const storedModelOverride = (0, stored_model_override_js_1.resolveStoredModelOverride)({
        sessionEntry,
        sessionStore,
        sessionKey,
        parentSessionKey: sessionEntry.parentSessionKey ?? sessionCtx.ParentSessionKey,
        defaultProvider,
    });
    if (storedModelOverride?.model && !hasResolvedHeartbeatModelOverride) {
        provider = storedModelOverride.provider ?? defaultProvider;
        model = storedModelOverride.model;
    }
    if (!hasResolvedHeartbeatModelOverride && !hasSessionModelOverride && channelModelOverride) {
        const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
            raw: channelModelOverride.model,
            defaultProvider,
            aliasIndex,
        });
        if (resolved) {
            provider = resolved.ref.provider;
            model = resolved.ref.model;
        }
    }
    if ((0, get_reply_fast_path_js_1.shouldUseReplyFastDirectiveExecution)({
        isFastTestBootstrap: useFastTestRuntime,
        isGroup,
        isHeartbeat: opts?.isHeartbeat === true,
        resetTriggered,
        triggerBodyNormalized,
    })) {
        const fastCommand = (0, get_reply_fast_path_js_1.buildFastReplyCommandContext)({
            ctx,
            cfg,
            agentId,
            sessionKey,
            isGroup,
            triggerBodyNormalized,
            commandAuthorized,
        });
        return (0, get_reply_run_js_1.runPreparedReply)({
            ctx,
            sessionCtx,
            cfg,
            agentId,
            agentDir,
            agentCfg,
            sessionCfg,
            commandAuthorized,
            command: fastCommand,
            commandSource: finalized.BodyForCommands ?? finalized.CommandBody ?? finalized.RawBody ?? "",
            allowTextCommands: (0, get_reply_fast_path_js_1.shouldHandleFastReplyTextCommands)({
                cfg,
                commandSource: finalized.CommandSource,
            }),
            directives: (0, get_reply_directives_utils_js_1.clearInlineDirectives)(finalized.BodyForCommands ?? finalized.CommandBody ?? finalized.RawBody ?? ""),
            defaultActivation: "always",
            resolvedThinkLevel: undefined,
            resolvedVerboseLevel: (0, thinking_js_1.normalizeVerboseLevel)(agentCfg?.verboseDefault),
            resolvedReasoningLevel: "off",
            resolvedElevatedLevel: "off",
            execOverrides: undefined,
            elevatedEnabled: false,
            elevatedAllowed: false,
            blockStreamingEnabled: false,
            blockReplyChunking: undefined,
            resolvedBlockStreamingBreak: "text_end",
            modelState: (0, model_selection_js_2.createFastTestModelSelectionState)({
                agentCfg,
                provider,
                model,
            }),
            provider,
            model,
            perMessageQueueMode: undefined,
            perMessageQueueOptions: undefined,
            typing,
            opts: resolvedOpts,
            defaultProvider,
            defaultModel,
            timeoutMs,
            isNewSession,
            resetTriggered,
            systemSent,
            sessionEntry,
            sessionStore,
            sessionKey,
            sessionId,
            storePath,
            workspaceDir,
            abortedLastRun,
        });
    }
    const directiveResult = await (0, get_reply_directives_js_1.resolveReplyDirectives)({
        ctx: finalized,
        cfg,
        agentId,
        agentDir,
        workspaceDir,
        agentCfg,
        sessionCtx,
        sessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        sessionScope,
        groupResolution,
        isGroup,
        triggerBodyNormalized,
        commandAuthorized,
        defaultProvider,
        defaultModel,
        aliasIndex,
        provider,
        model,
        hasResolvedHeartbeatModelOverride,
        typing,
        opts: resolvedOpts,
        skillFilter: mergedSkillFilter,
    });
    if (directiveResult.kind === "reply") {
        return directiveResult.reply;
    }
    let { commandSource, command, allowTextCommands, skillCommands, directives, cleanedBody, elevatedEnabled, elevatedAllowed, elevatedFailures, defaultActivation, resolvedThinkLevel, resolvedVerboseLevel, resolvedReasoningLevel, resolvedElevatedLevel, execOverrides, blockStreamingEnabled, blockReplyChunking, resolvedBlockStreamingBreak, provider: resolvedProvider, model: resolvedModel, modelState, contextTokens, inlineStatusRequested, directiveAck, perMessageQueueMode, perMessageQueueOptions, } = directiveResult.result;
    provider = resolvedProvider;
    model = resolvedModel;
    const maybeEmitMissingResetHooks = async () => {
        if (!resetTriggered || !command.isAuthorizedSender || command.resetHookTriggered) {
            return;
        }
        const resetMatch = command.commandBodyNormalized.match(/^\/(new|reset)(?:\s|$)/);
        if (!resetMatch) {
            return;
        }
        const { emitResetCommandHooks } = await Promise.resolve().then(() => __importStar(require("./commands-core.runtime.js")));
        const action = resetMatch[1] === "reset" ? "reset" : "new";
        await emitResetCommandHooks({
            action,
            ctx,
            cfg,
            command,
            sessionKey,
            sessionEntry,
            previousSessionEntry,
            workspaceDir,
        });
    };
    const inlineActionResult = await (0, get_reply_inline_actions_js_1.handleInlineActions)({
        ctx,
        sessionCtx,
        cfg,
        agentId,
        agentDir,
        sessionEntry,
        previousSessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        sessionScope,
        workspaceDir,
        isGroup,
        opts: resolvedOpts,
        typing,
        allowTextCommands,
        inlineStatusRequested,
        command,
        skillCommands,
        directives,
        cleanedBody,
        elevatedEnabled,
        elevatedAllowed,
        elevatedFailures,
        defaultActivation: () => defaultActivation,
        resolvedThinkLevel,
        resolvedVerboseLevel,
        resolvedReasoningLevel,
        resolvedElevatedLevel,
        blockReplyChunking,
        resolvedBlockStreamingBreak,
        resolveDefaultThinkingLevel: modelState.resolveDefaultThinkingLevel,
        provider,
        model,
        contextTokens,
        directiveAck,
        abortedLastRun,
        skillFilter: mergedSkillFilter,
    });
    if (inlineActionResult.kind === "reply") {
        await maybeEmitMissingResetHooks();
        return inlineActionResult.reply;
    }
    await maybeEmitMissingResetHooks();
    directives = inlineActionResult.directives;
    abortedLastRun = inlineActionResult.abortedLastRun ?? abortedLastRun;
    // Allow plugins to intercept and return a synthetic reply before the LLM runs.
    if (!useFastTestBootstrap) {
        const { getGlobalHookRunner } = await loadHookRunnerGlobal();
        const hookRunner = getGlobalHookRunner();
        if (hookRunner?.hasHooks("before_agent_reply")) {
            const { resolveOriginMessageProvider } = await loadOriginRouting();
            const hookMessageProvider = resolveOriginMessageProvider({
                originatingChannel: sessionCtx.OriginatingChannel,
                provider: sessionCtx.Provider,
            });
            const hookResult = await hookRunner.runBeforeAgentReply({ cleanedBody }, {
                agentId,
                sessionKey: agentSessionKey,
                sessionId,
                workspaceDir,
                messageProvider: hookMessageProvider,
                trigger: opts?.isHeartbeat ? "heartbeat" : "user",
                channelId: hookMessageProvider,
            });
            if (hookResult?.handled) {
                return hookResult.reply ?? { text: tokens_js_1.SILENT_REPLY_TOKEN };
            }
        }
    }
    if (!useFastTestBootstrap && sessionKey && hasInboundMedia(ctx)) {
        const { stageSandboxMedia } = await loadStageSandboxMediaRuntime();
        await stageSandboxMedia({
            ctx,
            sessionCtx,
            cfg,
            sessionKey,
            workspaceDir,
        });
    }
    return (0, get_reply_run_js_1.runPreparedReply)({
        ctx,
        sessionCtx,
        cfg,
        agentId,
        agentDir,
        agentCfg,
        sessionCfg,
        commandAuthorized,
        command,
        commandSource,
        allowTextCommands,
        directives,
        defaultActivation,
        resolvedThinkLevel,
        resolvedVerboseLevel,
        resolvedReasoningLevel,
        resolvedElevatedLevel,
        execOverrides,
        elevatedEnabled,
        elevatedAllowed,
        blockStreamingEnabled,
        blockReplyChunking,
        resolvedBlockStreamingBreak,
        modelState,
        provider,
        model,
        perMessageQueueMode,
        perMessageQueueOptions,
        typing,
        opts: resolvedOpts,
        defaultProvider,
        defaultModel,
        timeoutMs,
        isNewSession,
        resetTriggered,
        systemSent,
        sessionEntry,
        sessionStore,
        sessionKey,
        sessionId,
        storePath,
        workspaceDir,
        abortedLastRun,
    });
}
