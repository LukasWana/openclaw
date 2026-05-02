"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenClawChannelBridge = void 0;
exports.createOpenClawChannelMcpServer = createOpenClawChannelMcpServer;
exports.serveOpenClawChannelMcp = serveOpenClawChannelMcp;
const mcp_js_1 = require("@modelcontextprotocol/sdk/server/mcp.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const config_js_1 = require("../config/config.js");
const version_js_1 = require("../version.js");
const channel_bridge_js_1 = require("./channel-bridge.js");
const channel_shared_js_1 = require("./channel-shared.js");
const channel_tools_js_1 = require("./channel-tools.js");
var channel_bridge_js_2 = require("./channel-bridge.js");
Object.defineProperty(exports, "OpenClawChannelBridge", { enumerable: true, get: function () { return channel_bridge_js_2.OpenClawChannelBridge; } });
async function createOpenClawChannelMcpServer(opts = {}) {
    const cfg = opts.config ?? (0, config_js_1.loadConfig)();
    const claudeChannelMode = opts.claudeChannelMode ?? "auto";
    const capabilities = (0, channel_tools_js_1.getChannelMcpCapabilities)(claudeChannelMode);
    const server = new mcp_js_1.McpServer({ name: "openclaw", version: version_js_1.VERSION }, capabilities ? { capabilities } : undefined);
    const bridge = new channel_bridge_js_1.OpenClawChannelBridge(cfg, {
        gatewayUrl: opts.gatewayUrl,
        gatewayToken: opts.gatewayToken,
        gatewayPassword: opts.gatewayPassword,
        claudeChannelMode,
        verbose: opts.verbose ?? false,
    });
    bridge.setServer(server);
    server.server.setNotificationHandler(channel_shared_js_1.ClaudePermissionRequestSchema, async ({ params }) => {
        await bridge.handleClaudePermissionRequest({
            requestId: params.request_id,
            toolName: params.tool_name,
            description: params.description,
            inputPreview: params.input_preview,
        });
    });
    (0, channel_tools_js_1.registerChannelMcpTools)(server, bridge);
    return {
        server,
        bridge,
        start: async () => {
            await bridge.start();
        },
        close: async () => {
            await bridge.close();
            await server.close();
        },
    };
}
async function serveOpenClawChannelMcp(opts = {}) {
    const { server, start, close } = await createOpenClawChannelMcpServer(opts);
    const transport = new stdio_js_1.StdioServerTransport();
    let shuttingDown = false;
    let resolveClosed;
    const closed = new Promise((resolve) => {
        resolveClosed = resolve;
    });
    const shutdown = () => {
        if (shuttingDown) {
            return;
        }
        shuttingDown = true;
        process.stdin.off("end", shutdown);
        process.stdin.off("close", shutdown);
        process.off("SIGINT", shutdown);
        process.off("SIGTERM", shutdown);
        transport["onclose"] = undefined;
        close().then(resolveClosed, resolveClosed);
    };
    transport["onclose"] = shutdown;
    process.stdin.once("end", shutdown);
    process.stdin.once("close", shutdown);
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
    try {
        await server.connect(transport);
        await start();
        await closed;
    }
    finally {
        shutdown();
        await closed;
    }
}
