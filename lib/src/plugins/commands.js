"use strict";
/**
 * Plugin Command Registry
 *
 * Manages commands registered by plugins that bypass the LLM agent.
 * These commands are processed before built-in commands and before agent invocation.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.validatePluginCommandDefinition = exports.validateCommandName = exports.registerPluginCommand = exports.listProviderPluginCommandSpecs = exports.getPluginCommandSpecs = exports.clearPluginCommandsForPlugin = exports.clearPluginCommands = void 0;
exports.matchPluginCommand = matchPluginCommand;
exports.executePluginCommand = executePluginCommand;
exports.listPluginCommands = listPluginCommands;
const conversation_binding_context_js_1 = require("../channels/conversation-binding-context.js");
const globals_js_1 = require("../globals.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const command_registration_js_1 = require("./command-registration.js");
Object.defineProperty(exports, "clearPluginCommands", { enumerable: true, get: function () { return command_registration_js_1.clearPluginCommands; } });
Object.defineProperty(exports, "clearPluginCommandsForPlugin", { enumerable: true, get: function () { return command_registration_js_1.clearPluginCommandsForPlugin; } });
Object.defineProperty(exports, "getPluginCommandSpecs", { enumerable: true, get: function () { return command_registration_js_1.getPluginCommandSpecs; } });
Object.defineProperty(exports, "listProviderPluginCommandSpecs", { enumerable: true, get: function () { return command_registration_js_1.listProviderPluginCommandSpecs; } });
Object.defineProperty(exports, "registerPluginCommand", { enumerable: true, get: function () { return command_registration_js_1.registerPluginCommand; } });
Object.defineProperty(exports, "validateCommandName", { enumerable: true, get: function () { return command_registration_js_1.validateCommandName; } });
Object.defineProperty(exports, "validatePluginCommandDefinition", { enumerable: true, get: function () { return command_registration_js_1.validatePluginCommandDefinition; } });
const command_registry_state_js_1 = require("./command-registry-state.js");
const conversation_binding_js_1 = require("./conversation-binding.js");
const runtime_js_1 = require("./runtime.js");
// Maximum allowed length for command arguments (defense in depth)
const MAX_ARGS_LENGTH = 4096;
/**
 * Check if a command body matches a registered plugin command.
 * Returns the command definition and parsed args if matched.
 *
 * Note: If a command has `acceptsArgs: false` and the user provides arguments,
 * the command will not match. This allows the message to fall through to
 * built-in handlers or the agent. Document this behavior to plugin authors.
 */
function matchPluginCommand(commandBody) {
    const trimmed = commandBody.trim();
    if (!trimmed.startsWith("/")) {
        return null;
    }
    // Extract command name and args
    const spaceIndex = trimmed.indexOf(" ");
    const commandName = spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex);
    const args = spaceIndex === -1 ? undefined : trimmed.slice(spaceIndex + 1).trim();
    const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(commandName);
    const alternateKeys = [key];
    if (key.includes("_")) {
        alternateKeys.push(key.replace(/_/g, "-"));
    }
    if (key.includes("-")) {
        alternateKeys.push(key.replace(/-/g, "_"));
    }
    const command = alternateKeys
        .map((candidateKey) => command_registry_state_js_1.pluginCommands.get(candidateKey) ??
        Array.from(command_registry_state_js_1.pluginCommands.values()).find((candidate) => listPluginInvocationNames(candidate).includes(candidateKey)))
        .find(Boolean) ?? null;
    if (!command) {
        return null;
    }
    // If command doesn't accept args but args were provided, don't match
    if (args && !command.acceptsArgs) {
        return null;
    }
    return { command, args: args || undefined };
}
/**
 * Sanitize command arguments to prevent injection attacks.
 * Removes control characters and enforces length limits.
 */
function sanitizeArgs(args) {
    if (!args) {
        return undefined;
    }
    // Enforce length limit
    if (args.length > MAX_ARGS_LENGTH) {
        return args.slice(0, MAX_ARGS_LENGTH);
    }
    // Remove control characters (except newlines and tabs which may be intentional)
    let sanitized = "";
    for (const char of args) {
        const code = char.charCodeAt(0);
        const isControl = (code <= 0x1f && code !== 0x09 && code !== 0x0a) || code === 0x7f;
        if (!isControl) {
            sanitized += char;
        }
    }
    return sanitized;
}
function resolveBindingConversationFromCommand(params) {
    const channelPlugin = (0, runtime_js_1.getActivePluginChannelRegistry)()?.channels.find((entry) => entry.plugin.id === params.channel)?.plugin;
    if (!channelPlugin?.bindings?.resolveCommandConversation) {
        return null;
    }
    return (0, conversation_binding_context_js_1.resolveConversationBindingContext)({
        cfg: params.config ?? {},
        channel: params.channel,
        accountId: params.accountId,
        threadId: params.messageThreadId,
        threadParentId: params.threadParentId,
        senderId: params.senderId,
        originatingTo: params.from,
        commandTo: params.to,
        fallbackTo: params.to ?? params.from,
    });
}
/**
 * Execute a plugin command handler.
 *
 * Note: Plugin authors should still validate and sanitize ctx.args for their
 * specific use case. This function provides basic defense-in-depth sanitization.
 */
async function executePluginCommand(params) {
    const { command, args, senderId, channel, isAuthorizedSender, commandBody, config } = params;
    // Check authorization
    const requireAuth = command.requireAuth !== false; // Default to true
    if (requireAuth && !isAuthorizedSender) {
        (0, globals_js_1.logVerbose)(`Plugin command /${command.name} blocked: unauthorized sender ${senderId || "<unknown>"}`);
        return { text: "⚠️ This command requires authorization." };
    }
    // Sanitize args before passing to handler
    const sanitizedArgs = sanitizeArgs(args);
    const bindingConversation = resolveBindingConversationFromCommand({
        config,
        channel,
        senderId,
        from: params.from,
        to: params.to,
        accountId: params.accountId,
        messageThreadId: params.messageThreadId,
        threadParentId: params.threadParentId,
    });
    const effectiveAccountId = bindingConversation?.accountId ?? params.accountId;
    const ctx = {
        senderId,
        channel,
        channelId: params.channelId,
        isAuthorizedSender,
        gatewayClientScopes: params.gatewayClientScopes,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        sessionFile: params.sessionFile,
        args: sanitizedArgs,
        commandBody,
        config,
        from: params.from,
        to: params.to,
        accountId: effectiveAccountId,
        messageThreadId: params.messageThreadId,
        threadParentId: params.threadParentId,
        requestConversationBinding: async (bindingParams) => {
            if (!command.pluginRoot || !bindingConversation) {
                return {
                    status: "error",
                    message: "This command cannot bind the current conversation.",
                };
            }
            return (0, conversation_binding_js_1.requestPluginConversationBinding)({
                pluginId: command.pluginId,
                pluginName: command.pluginName,
                pluginRoot: command.pluginRoot,
                requestedBySenderId: senderId,
                conversation: bindingConversation,
                binding: bindingParams,
            });
        },
        detachConversationBinding: async () => {
            if (!command.pluginRoot || !bindingConversation) {
                return { removed: false };
            }
            return (0, conversation_binding_js_1.detachPluginConversationBinding)({
                pluginRoot: command.pluginRoot,
                conversation: bindingConversation,
            });
        },
        getCurrentConversationBinding: async () => {
            if (!command.pluginRoot || !bindingConversation) {
                return null;
            }
            return (0, conversation_binding_js_1.getCurrentPluginConversationBinding)({
                pluginRoot: command.pluginRoot,
                conversation: bindingConversation,
            });
        },
    };
    // Lock registry during execution to prevent concurrent modifications
    (0, command_registry_state_js_1.setPluginCommandRegistryLocked)(true);
    try {
        const result = await command.handler(ctx);
        (0, globals_js_1.logVerbose)(`Plugin command /${command.name} executed successfully for ${senderId || "unknown"}`);
        return result;
    }
    catch (err) {
        const error = err;
        (0, globals_js_1.logVerbose)(`Plugin command /${command.name} error: ${error.message}`);
        // Don't leak internal error details - return a safe generic message
        return { text: "⚠️ Command failed. Please try again later." };
    }
    finally {
        (0, command_registry_state_js_1.setPluginCommandRegistryLocked)(false);
    }
}
/**
 * List all registered plugin commands.
 * Used for /help and /commands output.
 */
function listPluginCommands() {
    return Array.from(command_registry_state_js_1.pluginCommands.values()).map((cmd) => ({
        name: cmd.name,
        description: cmd.description,
        pluginId: cmd.pluginId,
        acceptsArgs: cmd.acceptsArgs ?? false,
    }));
}
function listPluginInvocationNames(command) {
    return (0, command_registration_js_1.listPluginInvocationKeys)(command);
}
exports.__testing = {
    resolveBindingConversationFromCommand,
};
