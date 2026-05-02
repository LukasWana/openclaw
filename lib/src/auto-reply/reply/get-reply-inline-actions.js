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
exports.handleInlineActions = handleInlineActions;
const content_blocks_js_1 = require("../../agents/content-blocks.js");
const tool_policy_js_1 = require("../../agents/tool-policy.js");
const index_js_1 = require("../../channels/plugins/index.js");
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../../infra/errors.js");
const secure_random_js_1 = require("../../infra/secure-random.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const skill_commands_base_js_1 = require("../skill-commands-base.js");
const abort_cutoff_js_1 = require("./abort-cutoff.js");
const abort_primitives_js_1 = require("./abort-primitives.js");
const directive_handling_directive_only_js_1 = require("./directive-handling.directive-only.js");
const group_id_js_1 = require("./group-id.js");
const mentions_js_1 = require("./mentions.js");
const reply_inline_js_1 = require("./reply-inline.js");
let builtinSlashCommands = null;
function getBuiltinSlashCommands() {
    if (builtinSlashCommands) {
        return builtinSlashCommands;
    }
    builtinSlashCommands = (0, skill_commands_base_js_1.listReservedChatSlashCommandNames)([
        "btw",
        "think",
        "verbose",
        "reasoning",
        "elevated",
        "exec",
        "model",
        "status",
        "queue",
    ]);
    return builtinSlashCommands;
}
function resolveSlashCommandName(commandBodyNormalized) {
    const trimmed = commandBodyNormalized.trim();
    if (!trimmed.startsWith("/")) {
        return null;
    }
    const match = trimmed.match(/^\/([^\s:]+)(?::|\s|$)/);
    const name = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match?.[1]) ?? "";
    return name ? name : null;
}
function expandBundleCommandPromptTemplate(template, args) {
    const normalizedArgs = (0, string_coerce_js_1.normalizeOptionalString)(args) || "";
    const rendered = template.includes("$ARGUMENTS")
        ? template.replaceAll("$ARGUMENTS", normalizedArgs)
        : template;
    if (!normalizedArgs || template.includes("$ARGUMENTS")) {
        return rendered.trim();
    }
    return `${rendered.trim()}\n\nUser input:\n${normalizedArgs}`;
}
function isMentionOnlyResidualText(text, wasMentioned) {
    if (wasMentioned !== true) {
        return false;
    }
    const trimmed = text.trim();
    if (!trimmed) {
        return false;
    }
    return /^(?:<@[!&]?[A-Za-z0-9._:-]+>|<!(?:here|channel|everyone)>|[:,.!?-]|\s)+$/u.test(trimmed);
}
function extractTextFromToolResult(result) {
    if (!result || typeof result !== "object") {
        return null;
    }
    const content = result.content;
    if (typeof content === "string") {
        const trimmed = content.trim();
        return trimmed ? trimmed : null;
    }
    const parts = (0, content_blocks_js_1.collectTextContentBlocks)(content);
    const out = parts.join("");
    const trimmed = out.trim();
    return trimmed ? trimmed : null;
}
async function handleInlineActions(params) {
    const { ctx, sessionCtx, cfg, agentId, agentDir, sessionEntry, previousSessionEntry, sessionStore, sessionKey, storePath, sessionScope, workspaceDir, isGroup, opts, typing, allowTextCommands, inlineStatusRequested, command, directives: initialDirectives, cleanedBody: initialCleanedBody, elevatedEnabled, elevatedAllowed, elevatedFailures, defaultActivation, resolvedThinkLevel, resolvedVerboseLevel, resolvedReasoningLevel, resolvedElevatedLevel, blockReplyChunking, resolvedBlockStreamingBreak, resolveDefaultThinkingLevel, provider, model, contextTokens, directiveAck, abortedLastRun: initialAbortedLastRun, skillFilter, } = params;
    let directives = initialDirectives;
    let cleanedBody = initialCleanedBody;
    const slashCommandName = resolveSlashCommandName(command.commandBodyNormalized);
    const shouldLoadSkillCommands = allowTextCommands &&
        slashCommandName !== null &&
        // `/skill …` needs the full skill command list.
        (slashCommandName === "skill" || !getBuiltinSlashCommands().has(slashCommandName));
    const skillCommands = shouldLoadSkillCommands && params.skillCommands
        ? params.skillCommands
        : shouldLoadSkillCommands
            ? (await Promise.resolve().then(() => __importStar(require("../skill-commands.runtime.js")))).listSkillCommandsForWorkspace({
                workspaceDir,
                cfg,
                agentId,
                skillFilter,
            })
            : [];
    const skillInvocation = allowTextCommands && skillCommands.length > 0
        ? (0, skill_commands_base_js_1.resolveSkillCommandInvocation)({
            commandBodyNormalized: command.commandBodyNormalized,
            skillCommands,
        })
        : null;
    if (skillInvocation) {
        if (!command.isAuthorizedSender) {
            (0, globals_js_1.logVerbose)(`Ignoring /${skillInvocation.command.name} from unauthorized sender: ${command.senderId || "<unknown>"}`);
            typing.cleanup();
            return { kind: "reply", reply: undefined };
        }
        const dispatch = skillInvocation.command.dispatch;
        if (dispatch?.kind === "tool") {
            const rawArgs = (skillInvocation.args ?? "").trim();
            const channel = (0, message_channel_js_1.resolveGatewayMessageChannel)(ctx.Surface) ??
                (0, message_channel_js_1.resolveGatewayMessageChannel)(ctx.Provider) ??
                undefined;
            const { createOpenClawTools } = await Promise.resolve().then(() => __importStar(require("../../agents/openclaw-tools.runtime.js")));
            const tools = createOpenClawTools({
                agentSessionKey: sessionKey,
                agentChannel: channel,
                agentAccountId: ctx.AccountId,
                agentTo: ctx.OriginatingTo ?? ctx.To,
                agentThreadId: ctx.MessageThreadId ?? undefined,
                agentGroupId: (0, group_id_js_1.extractExplicitGroupId)(ctx.From),
                requesterAgentIdOverride: agentId,
                agentDir,
                workspaceDir,
                config: cfg,
                allowGatewaySubagentBinding: true,
                senderIsOwner: command.senderIsOwner,
            });
            const authorizedTools = (0, tool_policy_js_1.applyOwnerOnlyToolPolicy)(tools, command.senderIsOwner);
            const tool = authorizedTools.find((candidate) => candidate.name === dispatch.toolName);
            if (!tool) {
                typing.cleanup();
                return { kind: "reply", reply: { text: `❌ Tool not available: ${dispatch.toolName}` } };
            }
            const toolCallId = `cmd_${(0, secure_random_js_1.generateSecureToken)(8)}`;
            try {
                const toolArgs = {
                    command: rawArgs,
                    commandName: skillInvocation.command.name,
                    skillName: skillInvocation.command.skillName,
                };
                const result = await tool.execute(toolCallId, toolArgs);
                const text = extractTextFromToolResult(result) ?? "✅ Done.";
                typing.cleanup();
                return { kind: "reply", reply: { text } };
            }
            catch (err) {
                const message = (0, errors_js_1.formatErrorMessage)(err);
                typing.cleanup();
                return { kind: "reply", reply: { text: `❌ ${message}` } };
            }
        }
        const rewrittenBody = skillInvocation.command.promptTemplate
            ? expandBundleCommandPromptTemplate(skillInvocation.command.promptTemplate, skillInvocation.args)
            : [
                `Use the "${skillInvocation.command.skillName}" skill for this request.`,
                skillInvocation.args ? `User input:\n${skillInvocation.args}` : null,
            ]
                .filter((entry) => Boolean(entry))
                .join("\n\n");
        ctx.Body = rewrittenBody;
        ctx.BodyForAgent = rewrittenBody;
        sessionCtx.Body = rewrittenBody;
        sessionCtx.BodyForAgent = rewrittenBody;
        sessionCtx.BodyStripped = rewrittenBody;
        cleanedBody = rewrittenBody;
    }
    const sendInlineReply = async (reply) => {
        if (!reply) {
            return;
        }
        if (!opts?.onBlockReply) {
            return;
        }
        await opts.onBlockReply(reply);
    };
    const isStopLikeInbound = (0, abort_primitives_js_1.isAbortRequestText)(command.rawBodyNormalized);
    const targetSessionEntry = sessionStore?.[sessionKey] ?? sessionEntry;
    if (!isStopLikeInbound && targetSessionEntry) {
        const cutoff = (0, abort_cutoff_js_1.readAbortCutoffFromSessionEntry)(targetSessionEntry);
        const incoming = (0, abort_cutoff_js_1.resolveAbortCutoffFromContext)(ctx);
        const shouldSkip = cutoff
            ? (0, abort_cutoff_js_1.shouldSkipMessageByAbortCutoff)({
                cutoffMessageSid: cutoff.messageSid,
                cutoffTimestamp: cutoff.timestamp,
                messageSid: incoming?.messageSid,
                timestamp: incoming?.timestamp,
            })
            : false;
        if (shouldSkip) {
            typing.cleanup();
            return { kind: "reply", reply: undefined };
        }
        if (cutoff) {
            await (await Promise.resolve().then(() => __importStar(require("./abort-cutoff.runtime.js")))).clearAbortCutoffInSessionRuntime({
                sessionEntry: targetSessionEntry,
                sessionStore,
                sessionKey,
                storePath,
            });
        }
    }
    const inlineCommand = allowTextCommands && command.isAuthorizedSender
        ? (0, reply_inline_js_1.extractInlineSimpleCommand)(cleanedBody)
        : null;
    if (inlineCommand) {
        cleanedBody = inlineCommand.cleaned;
        sessionCtx.Body = cleanedBody;
        sessionCtx.BodyForAgent = cleanedBody;
        sessionCtx.BodyStripped = cleanedBody;
    }
    const handleInlineStatus = !(0, directive_handling_directive_only_js_1.isDirectiveOnly)({
        directives,
        cleanedBody: directives.cleaned,
        ctx,
        cfg,
        agentId,
        isGroup,
    }) && inlineStatusRequested;
    let didSendInlineStatus = false;
    if (handleInlineStatus) {
        const { buildStatusReply } = await Promise.resolve().then(() => __importStar(require("./commands.runtime.js")));
        const inlineStatusReply = await buildStatusReply({
            cfg,
            command,
            sessionEntry: targetSessionEntry,
            sessionKey,
            parentSessionKey: targetSessionEntry?.parentSessionKey ?? ctx.ParentSessionKey,
            sessionScope,
            storePath,
            provider,
            model,
            contextTokens,
            resolvedThinkLevel,
            resolvedVerboseLevel: resolvedVerboseLevel ?? "off",
            resolvedReasoningLevel,
            resolvedElevatedLevel,
            resolveDefaultThinkingLevel,
            isGroup,
            defaultGroupActivation: defaultActivation,
            mediaDecisions: ctx.MediaUnderstandingDecisions,
        });
        await sendInlineReply(inlineStatusReply);
        didSendInlineStatus = true;
        directives = { ...directives, hasStatusDirective: false };
    }
    const runCommands = async (commandInput) => {
        const { handleCommands } = await Promise.resolve().then(() => __importStar(require("./commands.runtime.js")));
        return handleCommands({
            // Pass sessionCtx so command handlers can mutate stripped body for same-turn continuation.
            ctx: sessionCtx,
            // Keep original finalized context in sync when command handlers need outer-dispatch side effects.
            rootCtx: ctx,
            cfg,
            command: commandInput,
            agentId,
            agentDir,
            directives,
            elevated: {
                enabled: elevatedEnabled,
                allowed: elevatedAllowed,
                failures: elevatedFailures,
            },
            sessionEntry: targetSessionEntry,
            previousSessionEntry,
            sessionStore,
            sessionKey,
            storePath,
            sessionScope,
            workspaceDir,
            opts,
            defaultGroupActivation: defaultActivation,
            resolvedThinkLevel,
            resolvedVerboseLevel: resolvedVerboseLevel ?? "off",
            resolvedReasoningLevel,
            resolvedElevatedLevel,
            blockReplyChunking,
            resolvedBlockStreamingBreak,
            resolveDefaultThinkingLevel,
            provider,
            model,
            contextTokens,
            isGroup,
            skillCommands,
            typing,
        });
    };
    if (inlineCommand) {
        const inlineCommandContext = {
            ...command,
            rawBodyNormalized: inlineCommand.command,
            commandBodyNormalized: inlineCommand.command,
        };
        const inlineResult = await runCommands(inlineCommandContext);
        if (inlineResult.reply) {
            if (!inlineCommand.cleaned) {
                typing.cleanup();
                return { kind: "reply", reply: inlineResult.reply };
            }
            await sendInlineReply(inlineResult.reply);
        }
    }
    if (directiveAck) {
        await sendInlineReply(directiveAck);
    }
    const isEmptyConfig = Object.keys(cfg).length === 0;
    const skipWhenConfigEmpty = command.channelId
        ? Boolean((0, index_js_1.getChannelPlugin)(command.channelId)?.commands?.skipWhenConfigEmpty)
        : false;
    if (skipWhenConfigEmpty &&
        isEmptyConfig &&
        command.from &&
        command.to &&
        command.from !== command.to) {
        typing.cleanup();
        return { kind: "reply", reply: undefined };
    }
    let abortedLastRun = initialAbortedLastRun;
    if (!sessionEntry && command.abortKey) {
        abortedLastRun = (0, abort_primitives_js_1.getAbortMemory)(command.abortKey) ?? false;
    }
    const shouldRunCommandHandlers = inlineCommand !== null ||
        directiveAck !== undefined ||
        inlineStatusRequested ||
        command.commandBodyNormalized.trim().startsWith("/");
    if (!shouldRunCommandHandlers) {
        return {
            kind: "continue",
            directives,
            abortedLastRun,
        };
    }
    const remainingBodyAfterInlineStatus = (() => {
        const stripped = (0, mentions_js_1.stripStructuralPrefixes)(cleanedBody);
        if (!isGroup) {
            return stripped.trim();
        }
        return (0, mentions_js_1.stripMentions)(stripped, ctx, cfg, agentId).trim();
    })();
    if (didSendInlineStatus &&
        (remainingBodyAfterInlineStatus.length === 0 ||
            isMentionOnlyResidualText(remainingBodyAfterInlineStatus, ctx.WasMentioned))) {
        typing.cleanup();
        return { kind: "reply", reply: undefined };
    }
    const commandResult = await runCommands(command);
    if (!commandResult.shouldContinue) {
        typing.cleanup();
        return { kind: "reply", reply: commandResult.reply };
    }
    return {
        kind: "continue",
        directives,
        abortedLastRun,
    };
}
