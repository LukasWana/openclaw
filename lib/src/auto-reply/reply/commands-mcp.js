"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleMcpCommand = void 0;
const mcp_config_js_1 = require("../../config/mcp-config.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const command_gates_js_1 = require("./command-gates.js");
const mcp_commands_js_1 = require("./mcp-commands.js");
function renderJsonBlock(label, value) {
    return `${label}\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
}
const handleMcpCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const mcpCommand = (0, mcp_commands_js_1.parseMcpCommand)(params.command.commandBodyNormalized);
    if (!mcpCommand) {
        return null;
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/mcp");
    if (unauthorized) {
        return unauthorized;
    }
    const allowInternalReadOnlyShow = mcpCommand.action === "show" && (0, message_channel_js_1.isInternalMessageChannel)(params.command.channel);
    const nonOwner = allowInternalReadOnlyShow ? null : (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/mcp");
    if (nonOwner) {
        return nonOwner;
    }
    const disabled = (0, command_gates_js_1.requireCommandFlagEnabled)(params.cfg, {
        label: "/mcp",
        configKey: "mcp",
    });
    if (disabled) {
        return disabled;
    }
    if (mcpCommand.action === "error") {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${mcpCommand.message}` },
        };
    }
    if (mcpCommand.action === "show") {
        const loaded = await (0, mcp_config_js_1.listConfiguredMcpServers)();
        if (!loaded.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${loaded.error}` },
            };
        }
        if (mcpCommand.name) {
            const server = loaded.mcpServers[mcpCommand.name];
            if (!server) {
                return {
                    shouldContinue: false,
                    reply: { text: `🔌 No MCP server named "${mcpCommand.name}" in ${loaded.path}.` },
                };
            }
            return {
                shouldContinue: false,
                reply: {
                    text: renderJsonBlock(`🔌 MCP server "${mcpCommand.name}" (${loaded.path})`, server),
                },
            };
        }
        if (Object.keys(loaded.mcpServers).length === 0) {
            return {
                shouldContinue: false,
                reply: { text: `🔌 No MCP servers configured in ${loaded.path}.` },
            };
        }
        return {
            shouldContinue: false,
            reply: {
                text: renderJsonBlock(`🔌 MCP servers (${loaded.path})`, loaded.mcpServers),
            },
        };
    }
    const missingAdminScope = (0, command_gates_js_1.requireGatewayClientScopeForInternalChannel)(params, {
        label: "/mcp write",
        allowedScopes: ["operator.admin"],
        missingText: "❌ /mcp set|unset requires operator.admin for gateway clients.",
    });
    if (missingAdminScope) {
        return missingAdminScope;
    }
    if (mcpCommand.action === "set") {
        const result = await (0, mcp_config_js_1.setConfiguredMcpServer)({
            name: mcpCommand.name,
            server: mcpCommand.value,
        });
        if (!result.ok) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${result.error}` },
            };
        }
        return {
            shouldContinue: false,
            reply: {
                text: `🔌 MCP server "${mcpCommand.name}" saved to ${result.path}.`,
            },
        };
    }
    const result = await (0, mcp_config_js_1.unsetConfiguredMcpServer)({ name: mcpCommand.name });
    if (!result.ok) {
        return {
            shouldContinue: false,
            reply: { text: `⚠️ ${result.error}` },
        };
    }
    if (!result.removed) {
        return {
            shouldContinue: false,
            reply: { text: `🔌 No MCP server named "${mcpCommand.name}" in ${result.path}.` },
        };
    }
    return {
        shouldContinue: false,
        reply: { text: `🔌 MCP server "${mcpCommand.name}" removed from ${result.path}.` },
    };
};
exports.handleMcpCommand = handleMcpCommand;
