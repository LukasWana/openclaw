"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMcpCli = registerMcpCli;
const config_value_js_1 = require("../auto-reply/reply/config-value.js");
const mcp_config_js_1 = require("../config/mcp-config.js");
const channel_server_js_1 = require("../mcp/channel-server.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const gateway_secret_options_js_1 = require("./gateway-secret-options.js");
function fail(message) {
    runtime_js_1.defaultRuntime.error(message);
    runtime_js_1.defaultRuntime.exit(1);
    throw new Error(message);
}
function printJson(value) {
    runtime_js_1.defaultRuntime.writeJson(value);
}
function registerMcpCli(program) {
    const mcp = program.command("mcp").description("Manage OpenClaw MCP config and channel bridge");
    mcp
        .command("serve")
        .description("Expose OpenClaw channels over MCP stdio")
        .option("--url <url>", "Gateway WebSocket URL (defaults to gateway.remote.url when configured)")
        .option("--token <token>", "Gateway token (if required)")
        .option("--token-file <path>", "Read gateway token from file")
        .option("--password <password>", "Gateway password (if required)")
        .option("--password-file <path>", "Read gateway password from file")
        .option("--claude-channel-mode <mode>", "Claude channel notification mode: auto, on, or off", "auto")
        .option("-v, --verbose", "Verbose logging to stderr", false)
        .action(async (opts) => {
        try {
            const { gatewayToken, gatewayPassword } = (0, gateway_secret_options_js_1.resolveGatewayAuthOptions)(opts);
            const claudeChannelMode = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.claudeChannelMode) ?? "auto");
            if (claudeChannelMode !== "auto" &&
                claudeChannelMode !== "on" &&
                claudeChannelMode !== "off") {
                throw new Error("Invalid --claude-channel-mode value. Use auto, on, or off.");
            }
            await (0, channel_server_js_1.serveOpenClawChannelMcp)({
                gatewayUrl: opts.url,
                gatewayToken,
                gatewayPassword,
                claudeChannelMode,
                verbose: Boolean(opts.verbose),
            });
        }
        catch (err) {
            runtime_js_1.defaultRuntime.error(String(err));
            runtime_js_1.defaultRuntime.exit(1);
        }
    });
    mcp
        .command("list")
        .description("List configured MCP servers")
        .option("--json", "Print JSON")
        .action(async (opts) => {
        const loaded = await (0, mcp_config_js_1.listConfiguredMcpServers)();
        if (!loaded.ok) {
            fail(loaded.error);
        }
        if (opts.json) {
            printJson(loaded.mcpServers);
            return;
        }
        const names = Object.keys(loaded.mcpServers).toSorted();
        if (names.length === 0) {
            runtime_js_1.defaultRuntime.log(`No MCP servers configured in ${loaded.path}.`);
            return;
        }
        runtime_js_1.defaultRuntime.log(`MCP servers (${loaded.path}):`);
        for (const name of names) {
            runtime_js_1.defaultRuntime.log(`- ${name}`);
        }
    });
    mcp
        .command("show")
        .description("Show one configured MCP server or the full MCP config")
        .argument("[name]", "MCP server name")
        .option("--json", "Print JSON")
        .action(async (name, opts) => {
        const loaded = await (0, mcp_config_js_1.listConfiguredMcpServers)();
        if (!loaded.ok) {
            fail(loaded.error);
        }
        const value = name ? loaded.mcpServers[name] : loaded.mcpServers;
        if (name && !value) {
            fail(`No MCP server named "${name}" in ${loaded.path}.`);
        }
        if (opts.json) {
            printJson(value ?? {});
            return;
        }
        if (name) {
            runtime_js_1.defaultRuntime.log(`MCP server "${name}" (${loaded.path}):`);
        }
        else {
            runtime_js_1.defaultRuntime.log(`MCP servers (${loaded.path}):`);
        }
        printJson(value ?? {});
    });
    mcp
        .command("set")
        .description("Set one configured MCP server from a JSON object")
        .argument("<name>", "MCP server name")
        .argument("<value>", 'JSON object, for example {"command":"uvx","args":["context7-mcp"]}')
        .action(async (name, rawValue) => {
        const parsed = (0, config_value_js_1.parseConfigValue)(rawValue);
        if (parsed.error) {
            fail(parsed.error);
        }
        const result = await (0, mcp_config_js_1.setConfiguredMcpServer)({ name, server: parsed.value });
        if (!result.ok) {
            fail(result.error);
        }
        runtime_js_1.defaultRuntime.log(`Saved MCP server "${name}" to ${result.path}.`);
    });
    mcp
        .command("unset")
        .description("Remove one configured MCP server")
        .argument("<name>", "MCP server name")
        .action(async (name) => {
        const result = await (0, mcp_config_js_1.unsetConfiguredMcpServer)({ name });
        if (!result.ok) {
            fail(result.error);
        }
        if (!result.removed) {
            fail(`No MCP server named "${name}" in ${result.path}.`);
        }
        runtime_js_1.defaultRuntime.log(`Removed MCP server "${name}" from ${result.path}.`);
    });
}
