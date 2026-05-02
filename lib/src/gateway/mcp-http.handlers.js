"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleMcpJsonRpc = handleMcpJsonRpc;
const node_crypto_1 = __importDefault(require("node:crypto"));
const errors_js_1 = require("../infra/errors.js");
const mcp_http_protocol_js_1 = require("./mcp-http.protocol.js");
function normalizeToolCallContent(result) {
    const content = result?.content;
    if (Array.isArray(content)) {
        return content.map((block) => ({
            type: (block.type ?? "text"),
            text: block.text ?? (typeof block === "string" ? block : JSON.stringify(block)),
        }));
    }
    return [
        {
            type: "text",
            text: typeof result === "string" ? result : JSON.stringify(result),
        },
    ];
}
async function handleMcpJsonRpc(params) {
    const { id, method, params: methodParams } = params.message;
    switch (method) {
        case "initialize": {
            const clientVersion = methodParams?.protocolVersion ?? "";
            const negotiated = mcp_http_protocol_js_1.MCP_LOOPBACK_SUPPORTED_PROTOCOL_VERSIONS.find((version) => version === clientVersion) ??
                mcp_http_protocol_js_1.MCP_LOOPBACK_SUPPORTED_PROTOCOL_VERSIONS[0];
            return (0, mcp_http_protocol_js_1.jsonRpcResult)(id, {
                protocolVersion: negotiated,
                capabilities: { tools: {} },
                serverInfo: {
                    name: mcp_http_protocol_js_1.MCP_LOOPBACK_SERVER_NAME,
                    version: mcp_http_protocol_js_1.MCP_LOOPBACK_SERVER_VERSION,
                },
            });
        }
        case "notifications/initialized":
        case "notifications/cancelled":
            return null;
        case "tools/list":
            return (0, mcp_http_protocol_js_1.jsonRpcResult)(id, { tools: params.toolSchema });
        case "tools/call": {
            const toolName = methodParams?.name;
            const toolArgs = (methodParams?.arguments ?? {});
            const tool = params.tools.find((candidate) => candidate.name === toolName);
            if (!tool) {
                return (0, mcp_http_protocol_js_1.jsonRpcResult)(id, {
                    content: [{ type: "text", text: `Tool not available: ${toolName}` }],
                    isError: true,
                });
            }
            const toolCallId = `mcp-${node_crypto_1.default.randomUUID()}`;
            try {
                const result = await tool.execute(toolCallId, toolArgs);
                return (0, mcp_http_protocol_js_1.jsonRpcResult)(id, {
                    content: normalizeToolCallContent(result),
                    isError: false,
                });
            }
            catch (error) {
                const message = (0, errors_js_1.formatErrorMessage)(error);
                return (0, mcp_http_protocol_js_1.jsonRpcResult)(id, {
                    content: [{ type: "text", text: message || "tool execution failed" }],
                    isError: true,
                });
            }
        }
        default:
            return (0, mcp_http_protocol_js_1.jsonRpcError)(id, -32601, `Method not found: ${method}`);
    }
}
