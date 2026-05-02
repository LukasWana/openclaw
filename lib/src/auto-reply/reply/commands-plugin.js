"use strict";
/**
 * Plugin Command Handler
 *
 * Handles commands registered by plugins, bypassing the LLM agent.
 * This handler is called before built-in command handlers.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.handlePluginCommand = void 0;
const commands_js_1 = require("../../plugins/commands.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
/**
 * Handle plugin-registered commands.
 * Returns a result if a plugin command was matched and executed,
 * or null to continue to the next handler.
 */
const handlePluginCommand = async (params, allowTextCommands) => {
    const { command, cfg } = params;
    const targetSessionEntry = params.sessionStore?.[params.sessionKey] ?? params.sessionEntry;
    if (!allowTextCommands) {
        return null;
    }
    // Try to match a plugin command
    const match = (0, commands_js_1.matchPluginCommand)(command.commandBodyNormalized);
    if (!match) {
        return null;
    }
    // Execute the plugin command (always returns a result)
    const result = await (0, commands_js_1.executePluginCommand)({
        command: match.command,
        args: match.args,
        senderId: command.senderId,
        channel: command.channel,
        channelId: command.channelId,
        isAuthorizedSender: command.isAuthorizedSender,
        gatewayClientScopes: params.ctx.GatewayClientScopes,
        sessionKey: params.sessionKey,
        sessionId: targetSessionEntry?.sessionId,
        sessionFile: targetSessionEntry?.sessionFile,
        commandBody: command.commandBodyNormalized,
        config: cfg,
        from: command.from,
        to: command.to,
        accountId: params.ctx.AccountId ?? undefined,
        messageThreadId: typeof params.ctx.MessageThreadId === "string" ||
            typeof params.ctx.MessageThreadId === "number"
            ? params.ctx.MessageThreadId
            : undefined,
        threadParentId: (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.ThreadParentId),
    });
    return {
        shouldContinue: false,
        reply: result,
    };
};
exports.handlePluginCommand = handlePluginCommand;
