"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveMcpLoopbackRuntime = getActiveMcpLoopbackRuntime;
exports.setActiveMcpLoopbackRuntime = setActiveMcpLoopbackRuntime;
exports.clearActiveMcpLoopbackRuntime = clearActiveMcpLoopbackRuntime;
exports.createMcpLoopbackServerConfig = createMcpLoopbackServerConfig;
let activeRuntime;
function getActiveMcpLoopbackRuntime() {
    return activeRuntime ? { ...activeRuntime } : undefined;
}
function setActiveMcpLoopbackRuntime(runtime) {
    activeRuntime = { ...runtime };
}
function clearActiveMcpLoopbackRuntime(token) {
    if (activeRuntime?.token === token) {
        activeRuntime = undefined;
    }
}
function createMcpLoopbackServerConfig(port) {
    return {
        mcpServers: {
            openclaw: {
                type: "http",
                url: `http://127.0.0.1:${port}/mcp`,
                headers: {
                    Authorization: "Bearer ${OPENCLAW_MCP_TOKEN}",
                    "x-session-key": "${OPENCLAW_MCP_SESSION_KEY}",
                    "x-openclaw-agent-id": "${OPENCLAW_MCP_AGENT_ID}",
                    "x-openclaw-account-id": "${OPENCLAW_MCP_ACCOUNT_ID}",
                    "x-openclaw-message-channel": "${OPENCLAW_MCP_MESSAGE_CHANNEL}",
                    "x-openclaw-sender-is-owner": "${OPENCLAW_MCP_SENDER_IS_OWNER}",
                },
            },
        },
    };
}
