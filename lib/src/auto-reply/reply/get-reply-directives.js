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
exports.resolveReplyDirectives = resolveReplyDirectives;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const defaults_js_1 = require("../../agents/defaults.js");
const fast_mode_js_1 = require("../../agents/fast-mode.js");
const runtime_status_js_1 = require("../../agents/sandbox/runtime-status.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const commands_text_routing_js_1 = require("../commands-text-routing.js");
const block_streaming_js_1 = require("./block-streaming.js");
const commands_context_js_1 = require("./commands-context.js");
const directive_handling_parse_js_1 = require("./directive-handling.parse.js");
const get_reply_directive_aliases_js_1 = require("./get-reply-directive-aliases.js");
const get_reply_directives_apply_js_1 = require("./get-reply-directives-apply.js");
const get_reply_directives_utils_js_1 = require("./get-reply-directives-utils.js");
const get_reply_exec_overrides_js_1 = require("./get-reply-exec-overrides.js");
const get_reply_fast_path_js_1 = require("./get-reply-fast-path.js");
const groups_js_1 = require("./groups.js");
const mentions_js_1 = require("./mentions.js");
const model_selection_js_1 = require("./model-selection.js");
const reply_elevated_js_1 = require("./reply-elevated.js");
const reply_inline_js_1 = require("./reply-inline.js");
let commandsRegistryPromise = null;
let skillCommandsPromise = null;
function loadCommandsRegistry() {
    commandsRegistryPromise ?? (commandsRegistryPromise = Promise.resolve().then(() => __importStar(require("../commands-registry.runtime.js"))));
    return commandsRegistryPromise;
}
function loadSkillCommands() {
    skillCommandsPromise ?? (skillCommandsPromise = Promise.resolve().then(() => __importStar(require("../skill-commands.runtime.js"))));
    return skillCommandsPromise;
}
function resolveDirectiveCommandText(params) {
    const commandSource = params.sessionCtx.BodyForCommands ??
        params.sessionCtx.CommandBody ??
        params.sessionCtx.RawBody ??
        params.sessionCtx.Transcript ??
        params.sessionCtx.BodyStripped ??
        params.sessionCtx.Body ??
        params.ctx.BodyForCommands ??
        params.ctx.CommandBody ??
        params.ctx.RawBody ??
        "";
    const promptSource = params.sessionCtx.BodyForAgent ??
        params.sessionCtx.BodyStripped ??
        params.sessionCtx.Body ??
        "";
    return {
        commandSource,
        promptSource,
        commandText: commandSource || promptSource,
    };
}
async function resolveReplyDirectives(params) {
    const { ctx, cfg, agentId, agentCfg, agentDir, workspaceDir, sessionCtx, sessionEntry, sessionStore, sessionKey, storePath, sessionScope, groupResolution, isGroup, triggerBodyNormalized, commandAuthorized, defaultProvider, defaultModel, provider: initialProvider, model: initialModel, hasResolvedHeartbeatModelOverride, typing, opts, skillFilter, } = params;
    const agentEntry = (0, agent_scope_js_1.listAgentEntries)(cfg).find((entry) => (0, session_key_js_1.normalizeAgentId)(entry.id) === (0, session_key_js_1.normalizeAgentId)(agentId));
    const targetSessionEntry = sessionStore[sessionKey] ?? sessionEntry;
    let provider = initialProvider;
    let model = initialModel;
    // Prefer CommandBody/RawBody (clean message without structural context) for directive parsing.
    // Keep `Body`/`BodyStripped` as the best-available prompt text (may include context).
    const { commandText } = resolveDirectiveCommandText({
        ctx,
        sessionCtx,
    });
    const command = (0, commands_context_js_1.buildCommandContext)({
        ctx,
        cfg,
        agentId,
        sessionKey,
        isGroup,
        triggerBodyNormalized,
        commandAuthorized,
    });
    const allowTextCommands = (0, commands_text_routing_js_1.shouldHandleTextCommands)({
        cfg,
        surface: command.surface,
        commandSource: ctx.CommandSource,
    });
    const commandTextHasSlash = commandText.includes("/");
    const reservedCommands = new Set();
    if (commandTextHasSlash) {
        const { listChatCommands } = await loadCommandsRegistry();
        for (const chatCommand of listChatCommands()) {
            for (const alias of chatCommand.textAliases) {
                reservedCommands.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias.replace(/^\//, "")));
            }
        }
    }
    const rawAliases = (0, get_reply_directive_aliases_js_1.resolveConfiguredDirectiveAliases)({
        cfg,
        commandTextHasSlash,
        reservedCommands,
    });
    // Only load workspace skill commands when we actually need them to filter aliases.
    // This avoids scanning skills for messages that only use plain text with no slash syntax.
    const skillCommands = allowTextCommands && commandTextHasSlash && rawAliases.length > 0
        ? (await loadSkillCommands()).listSkillCommandsForWorkspace({
            workspaceDir,
            cfg,
            agentId,
            skillFilter,
        })
        : [];
    (0, get_reply_directive_aliases_js_1.reserveSkillCommandNames)({ reservedCommands, skillCommands });
    const configuredAliases = rawAliases.filter((alias) => !reservedCommands.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias)));
    const allowStatusDirective = allowTextCommands && command.isAuthorizedSender;
    let parsedDirectives = (0, directive_handling_parse_js_1.parseInlineDirectives)(commandText, {
        modelAliases: configuredAliases,
        allowStatusDirective,
    });
    const hasInlineStatus = parsedDirectives.hasStatusDirective && parsedDirectives.cleaned.trim().length > 0;
    if (hasInlineStatus) {
        parsedDirectives = {
            ...parsedDirectives,
            hasStatusDirective: false,
        };
    }
    if (isGroup && ctx.WasMentioned !== true && parsedDirectives.hasElevatedDirective) {
        if (parsedDirectives.elevatedLevel !== "off") {
            parsedDirectives = {
                ...parsedDirectives,
                hasElevatedDirective: false,
                elevatedLevel: undefined,
                rawElevatedLevel: undefined,
            };
        }
    }
    if (isGroup && ctx.WasMentioned !== true && parsedDirectives.hasExecDirective) {
        if (parsedDirectives.execSecurity !== "deny") {
            parsedDirectives = (0, get_reply_directives_utils_js_1.clearExecInlineDirectives)(parsedDirectives);
        }
    }
    const hasInlineDirective = parsedDirectives.hasThinkDirective ||
        parsedDirectives.hasVerboseDirective ||
        parsedDirectives.hasTraceDirective ||
        parsedDirectives.hasFastDirective ||
        parsedDirectives.hasReasoningDirective ||
        parsedDirectives.hasElevatedDirective ||
        parsedDirectives.hasExecDirective ||
        parsedDirectives.hasModelDirective ||
        parsedDirectives.hasQueueDirective;
    if (hasInlineDirective) {
        const stripped = (0, mentions_js_1.stripStructuralPrefixes)(parsedDirectives.cleaned);
        const noMentions = isGroup ? (0, mentions_js_1.stripMentions)(stripped, ctx, cfg, agentId) : stripped;
        if (noMentions.trim().length > 0) {
            const directiveOnlyCheck = (0, directive_handling_parse_js_1.parseInlineDirectives)(noMentions, {
                modelAliases: configuredAliases,
            });
            if (directiveOnlyCheck.cleaned.trim().length > 0) {
                const allowInlineStatus = parsedDirectives.hasStatusDirective && allowTextCommands && command.isAuthorizedSender;
                parsedDirectives = allowInlineStatus
                    ? {
                        ...(0, get_reply_directives_utils_js_1.clearInlineDirectives)(parsedDirectives.cleaned),
                        hasStatusDirective: true,
                    }
                    : (0, get_reply_directives_utils_js_1.clearInlineDirectives)(parsedDirectives.cleaned);
            }
        }
    }
    // Use command.isAuthorizedSender (resolved authorization) instead of raw commandAuthorized
    // to ensure inline directives work when commands.allowFrom grants access (e.g., LINE).
    let directives = command.isAuthorizedSender
        ? parsedDirectives
        : {
            ...parsedDirectives,
            hasThinkDirective: false,
            hasVerboseDirective: false,
            hasFastDirective: false,
            hasReasoningDirective: false,
            hasStatusDirective: false,
            hasModelDirective: false,
            hasQueueDirective: false,
            queueReset: false,
        };
    const existingBody = sessionCtx.BodyStripped ?? sessionCtx.Body ?? "";
    let cleanedBody = (() => {
        if (!existingBody) {
            return parsedDirectives.cleaned;
        }
        if (!sessionCtx.CommandBody && !sessionCtx.RawBody) {
            return (0, directive_handling_parse_js_1.parseInlineDirectives)(existingBody, {
                modelAliases: configuredAliases,
                allowStatusDirective,
            }).cleaned;
        }
        const markerIndex = existingBody.indexOf(mentions_js_1.CURRENT_MESSAGE_MARKER);
        if (markerIndex < 0) {
            return (0, directive_handling_parse_js_1.parseInlineDirectives)(existingBody, {
                modelAliases: configuredAliases,
                allowStatusDirective,
            }).cleaned;
        }
        const head = existingBody.slice(0, markerIndex + mentions_js_1.CURRENT_MESSAGE_MARKER.length);
        const tail = existingBody.slice(markerIndex + mentions_js_1.CURRENT_MESSAGE_MARKER.length);
        const cleanedTail = (0, directive_handling_parse_js_1.parseInlineDirectives)(tail, {
            modelAliases: configuredAliases,
            allowStatusDirective,
        }).cleaned;
        return `${head}${cleanedTail}`;
    })();
    if (allowStatusDirective) {
        cleanedBody = (0, reply_inline_js_1.stripInlineStatus)(cleanedBody).cleaned;
    }
    sessionCtx.BodyForAgent = cleanedBody;
    sessionCtx.Body = cleanedBody;
    sessionCtx.BodyStripped = cleanedBody;
    const messageProviderKey = (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.Provider)
        ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionCtx.Provider)
        : (0, string_coerce_js_1.normalizeOptionalString)(ctx.Provider)
            ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.Provider)
            : "";
    const elevated = (0, reply_elevated_js_1.resolveElevatedPermissions)({
        cfg,
        agentId,
        ctx,
        provider: messageProviderKey,
    });
    const elevatedEnabled = elevated.enabled;
    const elevatedAllowed = elevated.allowed;
    const elevatedFailures = elevated.failures;
    if (directives.hasElevatedDirective && (!elevatedEnabled || !elevatedAllowed)) {
        typing.cleanup();
        const runtimeSandboxed = (0, runtime_status_js_1.resolveSandboxRuntimeStatus)({
            cfg,
            sessionKey: ctx.SessionKey,
        }).sandboxed;
        return {
            kind: "reply",
            reply: {
                text: (0, reply_elevated_js_1.formatElevatedUnavailableMessage)({
                    runtimeSandboxed,
                    failures: elevatedFailures,
                    sessionKey: ctx.SessionKey,
                }),
            },
        };
    }
    const requireMention = await (0, groups_js_1.resolveGroupRequireMention)({
        cfg,
        ctx: sessionCtx,
        groupResolution,
    });
    const defaultActivation = (0, groups_js_1.defaultGroupActivation)(requireMention);
    const resolvedThinkLevel = directives.thinkLevel ?? targetSessionEntry?.thinkingLevel;
    const resolvedFastMode = directives.fastMode ??
        (0, fast_mode_js_1.resolveFastModeState)({
            cfg,
            provider,
            model,
            agentId,
            sessionEntry: targetSessionEntry,
        }).enabled;
    const resolvedVerboseLevel = directives.verboseLevel ??
        targetSessionEntry?.verboseLevel ??
        agentCfg?.verboseDefault;
    let resolvedReasoningLevel = directives.reasoningLevel ??
        targetSessionEntry?.reasoningLevel ??
        agentEntry?.reasoningDefault ??
        "off";
    const resolvedElevatedLevel = elevatedAllowed
        ? (directives.elevatedLevel ??
            targetSessionEntry?.elevatedLevel ??
            agentCfg?.elevatedDefault ??
            "on")
        : "off";
    const resolvedBlockStreaming = opts?.disableBlockStreaming === true
        ? "off"
        : opts?.disableBlockStreaming === false
            ? "on"
            : agentCfg?.blockStreamingDefault === "on"
                ? "on"
                : "off";
    const resolvedBlockStreamingBreak = agentCfg?.blockStreamingBreak === "message_end" ? "message_end" : "text_end";
    const blockStreamingEnabled = resolvedBlockStreaming === "on" && opts?.disableBlockStreaming !== true;
    const blockReplyChunking = blockStreamingEnabled
        ? (0, block_streaming_js_1.resolveBlockStreamingChunking)(cfg, sessionCtx.Provider, sessionCtx.AccountId)
        : undefined;
    const useFastReplyRuntime = (0, get_reply_fast_path_js_1.shouldUseReplyFastTestRuntime)({
        cfg,
        isFastTestEnv: process.env.OPENCLAW_TEST_FAST === "1",
    });
    const modelState = useFastReplyRuntime &&
        !directives.hasModelDirective &&
        !hasResolvedHeartbeatModelOverride &&
        !(0, string_coerce_js_1.normalizeOptionalString)(targetSessionEntry?.modelOverride) &&
        !(0, string_coerce_js_1.normalizeOptionalString)(targetSessionEntry?.providerOverride)
        ? (0, model_selection_js_1.createFastTestModelSelectionState)({
            agentCfg,
            provider,
            model,
        })
        : await (0, model_selection_js_1.createModelSelectionState)({
            cfg,
            agentId,
            agentCfg,
            sessionEntry: targetSessionEntry,
            sessionStore,
            sessionKey,
            parentSessionKey: targetSessionEntry?.parentSessionKey ?? ctx.ParentSessionKey,
            storePath,
            defaultProvider,
            defaultModel,
            provider,
            model,
            hasModelDirective: directives.hasModelDirective,
            hasResolvedHeartbeatModelOverride,
        });
    provider = modelState.provider;
    model = modelState.model;
    const resolvedThinkLevelWithDefault = resolvedThinkLevel ??
        (await modelState.resolveDefaultThinkingLevel()) ??
        agentCfg?.thinkingDefault;
    // When neither directive nor session nor agent set reasoning, default to model capability
    // (e.g. OpenRouter with reasoning: true). Skip model default when thinking is active
    // to avoid redundant Reasoning: output alongside internal thinking blocks.
    const hasAgentReasoningDefault = agentEntry?.reasoningDefault !== undefined && agentEntry?.reasoningDefault !== null;
    const reasoningExplicitlySet = directives.reasoningLevel !== undefined ||
        (targetSessionEntry?.reasoningLevel !== undefined &&
            targetSessionEntry?.reasoningLevel !== null) ||
        hasAgentReasoningDefault;
    const thinkingActive = resolvedThinkLevelWithDefault !== "off";
    if (!reasoningExplicitlySet && resolvedReasoningLevel === "off" && !thinkingActive) {
        resolvedReasoningLevel = await modelState.resolveDefaultReasoningLevel();
    }
    let contextTokens = useFastReplyRuntime
        ? (agentCfg?.contextTokens ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS)
        : (0, model_selection_js_1.resolveContextTokens)({
            cfg,
            agentCfg,
            provider,
            model,
        });
    const initialModelLabel = `${provider}/${model}`;
    const formatModelSwitchEvent = (label, alias) => alias ? `Model switched to ${alias} (${label}).` : `Model switched to ${label}.`;
    const isModelListAlias = directives.hasModelDirective &&
        ["status", "list"].includes((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(directives.rawModelDirective)));
    const effectiveModelDirective = isModelListAlias ? undefined : directives.rawModelDirective;
    const inlineStatusRequested = hasInlineStatus && allowTextCommands && command.isAuthorizedSender;
    const applyResult = await (0, get_reply_directives_apply_js_1.applyInlineDirectiveOverrides)({
        ctx,
        cfg,
        agentId,
        agentDir,
        agentCfg,
        agentEntry,
        sessionEntry: targetSessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        sessionScope,
        isGroup,
        allowTextCommands,
        command,
        directives,
        messageProviderKey,
        elevatedEnabled,
        elevatedAllowed,
        elevatedFailures,
        defaultProvider,
        defaultModel,
        aliasIndex: params.aliasIndex,
        provider,
        model,
        modelState,
        initialModelLabel,
        formatModelSwitchEvent,
        resolvedElevatedLevel,
        defaultActivation: () => defaultActivation,
        contextTokens,
        effectiveModelDirective,
        typing,
    });
    if (applyResult.kind === "reply") {
        return { kind: "reply", reply: applyResult.reply };
    }
    directives = applyResult.directives;
    provider = applyResult.provider;
    model = applyResult.model;
    contextTokens = applyResult.contextTokens;
    const { directiveAck, perMessageQueueMode, perMessageQueueOptions } = applyResult;
    const execOverrides = (0, get_reply_exec_overrides_js_1.resolveReplyExecOverrides)({
        directives,
        sessionEntry: targetSessionEntry,
        agentExecDefaults: agentEntry?.tools?.exec,
    });
    return {
        kind: "continue",
        result: {
            commandSource: commandText,
            command,
            allowTextCommands,
            skillCommands,
            directives,
            cleanedBody,
            messageProviderKey,
            elevatedEnabled,
            elevatedAllowed,
            elevatedFailures,
            defaultActivation,
            resolvedThinkLevel: resolvedThinkLevelWithDefault,
            resolvedFastMode,
            resolvedVerboseLevel,
            resolvedReasoningLevel,
            resolvedElevatedLevel,
            execOverrides,
            blockStreamingEnabled,
            blockReplyChunking,
            resolvedBlockStreamingBreak,
            provider,
            model,
            modelState,
            contextTokens,
            inlineStatusRequested,
            directiveAck,
            perMessageQueueMode,
            perMessageQueueOptions,
        },
    };
}
