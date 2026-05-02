"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleExportSessionCommand = exports.handleStatusCommand = exports.handleToolsCommand = exports.handleCommandsListCommand = exports.handleHelpCommand = exports.handleWhoamiCommand = exports.handleContextCommand = void 0;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const tools_effective_inventory_js_1 = require("../../agents/tools-effective-inventory.js");
const index_js_1 = require("../../channels/plugins/index.js");
const globals_js_1 = require("../../globals.js");
const skill_commands_js_1 = require("../skill-commands.js");
const status_js_1 = require("../status.js");
const agent_runner_utils_js_1 = require("./agent-runner-utils.js");
const channel_context_js_1 = require("./channel-context.js");
const commands_export_session_js_1 = require("./commands-export-session.js");
const commands_status_js_1 = require("./commands-status.js");
const group_id_js_1 = require("./group-id.js");
const reply_threading_js_1 = require("./reply-threading.js");
var commands_context_command_js_1 = require("./commands-context-command.js");
Object.defineProperty(exports, "handleContextCommand", { enumerable: true, get: function () { return commands_context_command_js_1.handleContextCommand; } });
var commands_whoami_js_1 = require("./commands-whoami.js");
Object.defineProperty(exports, "handleWhoamiCommand", { enumerable: true, get: function () { return commands_whoami_js_1.handleWhoamiCommand; } });
const handleHelpCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    if (params.command.commandBodyNormalized !== "/help") {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /help from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    return {
        shouldContinue: false,
        reply: { text: (0, status_js_1.buildHelpMessage)(params.cfg) },
    };
};
exports.handleHelpCommand = handleHelpCommand;
const handleCommandsListCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    if (params.command.commandBodyNormalized !== "/commands") {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /commands from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const agentId = params.sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
        : params.agentId;
    const skillCommands = params.skillCommands ??
        (0, skill_commands_js_1.listSkillCommandsForAgents)({
            cfg: params.cfg,
            agentIds: agentId ? [agentId] : undefined,
        });
    const surface = params.ctx.Surface;
    const commandPlugin = surface ? (0, index_js_1.getChannelPlugin)(surface) : null;
    const paginated = (0, status_js_1.buildCommandsMessagePaginated)(params.cfg, skillCommands, {
        page: 1,
        surface,
    });
    const channelData = commandPlugin?.commands?.buildCommandsListChannelData?.({
        currentPage: paginated.currentPage,
        totalPages: paginated.totalPages,
        agentId,
    });
    if (channelData) {
        return {
            shouldContinue: false,
            reply: {
                text: paginated.text,
                channelData,
            },
        };
    }
    return {
        shouldContinue: false,
        reply: { text: (0, status_js_1.buildCommandsMessage)(params.cfg, skillCommands, { surface }) },
    };
};
exports.handleCommandsListCommand = handleCommandsListCommand;
const handleToolsCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    let verbose = false;
    if (normalized === "/tools" || normalized === "/tools compact") {
        verbose = false;
    }
    else if (normalized === "/tools verbose") {
        verbose = true;
    }
    else if (normalized.startsWith("/tools ")) {
        return { shouldContinue: false, reply: { text: "Usage: /tools [compact|verbose]" } };
    }
    else {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /tools from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    try {
        const effectiveAccountId = (0, channel_context_js_1.resolveChannelAccountId)({
            cfg: params.cfg,
            ctx: params.ctx,
            command: params.command,
        });
        const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
        const sessionBound = Boolean(params.sessionKey);
        const agentId = sessionBound
            ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: params.sessionKey, config: params.cfg })
            : params.agentId;
        const threadingContext = (0, agent_runner_utils_js_1.buildThreadingToolContext)({
            sessionCtx: params.ctx,
            config: params.cfg,
            hasRepliedRef: undefined,
        });
        const result = (0, tools_effective_inventory_js_1.resolveEffectiveToolInventory)({
            cfg: params.cfg,
            agentId,
            sessionKey: params.sessionKey,
            workspaceDir: params.workspaceDir,
            agentDir: sessionBound ? undefined : params.agentDir,
            modelProvider: params.provider,
            modelId: params.model,
            messageProvider: params.command.channel,
            senderIsOwner: params.command.senderIsOwner,
            senderId: params.command.senderId,
            senderName: params.ctx.SenderName,
            senderUsername: params.ctx.SenderUsername,
            senderE164: params.ctx.SenderE164,
            accountId: effectiveAccountId,
            currentChannelId: threadingContext.currentChannelId,
            currentThreadTs: typeof params.ctx.MessageThreadId === "string" ||
                typeof params.ctx.MessageThreadId === "number"
                ? String(params.ctx.MessageThreadId)
                : undefined,
            currentMessageId: threadingContext.currentMessageId,
            groupId: targetSessionEntry?.groupId ?? (0, group_id_js_1.extractExplicitGroupId)(params.ctx.From),
            groupChannel: targetSessionEntry?.groupChannel ?? params.ctx.GroupChannel ?? params.ctx.GroupSubject,
            groupSpace: targetSessionEntry?.space ?? params.ctx.GroupSpace,
            replyToMode: (0, reply_threading_js_1.resolveReplyToMode)(params.cfg, params.ctx.OriginatingChannel ?? params.ctx.Provider, effectiveAccountId, params.ctx.ChatType),
        });
        return {
            shouldContinue: false,
            reply: { text: (0, status_js_1.buildToolsMessage)(result, { verbose }) },
        };
    }
    catch (err) {
        const message = String(err);
        const text = message.includes("missing scope:")
            ? "You do not have permission to view available tools."
            : "Couldn't load available tools right now. Try again in a moment.";
        return {
            shouldContinue: false,
            reply: { text },
        };
    }
};
exports.handleToolsCommand = handleToolsCommand;
const handleStatusCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const statusRequested = params.directives.hasStatusDirective || params.command.commandBodyNormalized === "/status";
    if (!statusRequested) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /status from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    const reply = await (0, commands_status_js_1.buildStatusReply)({
        cfg: params.cfg,
        command: params.command,
        sessionEntry: targetSessionEntry,
        sessionKey: params.sessionKey,
        parentSessionKey: targetSessionEntry?.parentSessionKey ?? params.ctx.ParentSessionKey,
        sessionScope: params.sessionScope,
        storePath: params.storePath,
        provider: params.provider,
        model: params.model,
        contextTokens: params.contextTokens,
        resolvedThinkLevel: params.resolvedThinkLevel,
        resolvedVerboseLevel: params.resolvedVerboseLevel,
        resolvedReasoningLevel: params.resolvedReasoningLevel,
        resolvedElevatedLevel: params.resolvedElevatedLevel,
        resolveDefaultThinkingLevel: params.resolveDefaultThinkingLevel,
        isGroup: params.isGroup,
        defaultGroupActivation: params.defaultGroupActivation,
        mediaDecisions: params.ctx.MediaUnderstandingDecisions,
    });
    return { shouldContinue: false, reply };
};
exports.handleStatusCommand = handleStatusCommand;
const handleExportSessionCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const normalized = params.command.commandBodyNormalized;
    if (normalized !== "/export-session" &&
        !normalized.startsWith("/export-session ") &&
        normalized !== "/export" &&
        !normalized.startsWith("/export ")) {
        return null;
    }
    if (!params.command.isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Ignoring /export-session from unauthorized sender: ${params.command.senderId || "<unknown>"}`);
        return { shouldContinue: false };
    }
    return { shouldContinue: false, reply: await (0, commands_export_session_js_1.buildExportSessionReply)(params) };
};
exports.handleExportSessionCommand = handleExportSessionCommand;
