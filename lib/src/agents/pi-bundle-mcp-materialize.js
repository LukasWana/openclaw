"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.materializeBundleMcpToolsForRun = materializeBundleMcpToolsForRun;
exports.createBundleMcpToolRuntime = createBundleMcpToolRuntime;
const node_crypto_1 = __importDefault(require("node:crypto"));
const logger_js_1 = require("../logger.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const pi_bundle_mcp_names_js_1 = require("./pi-bundle-mcp-names.js");
const pi_bundle_mcp_runtime_js_1 = require("./pi-bundle-mcp-runtime.js");
function toAgentToolResult(params) {
    const content = Array.isArray(params.result.content)
        ? params.result.content
        : [];
    const normalizedContent = content.length > 0
        ? content
        : params.result.structuredContent !== undefined
            ? [
                {
                    type: "text",
                    text: JSON.stringify(params.result.structuredContent, null, 2),
                },
            ]
            : [
                {
                    type: "text",
                    text: JSON.stringify({
                        status: params.result.isError === true ? "error" : "ok",
                        server: params.serverName,
                        tool: params.toolName,
                    }, null, 2),
                },
            ];
    const details = {
        mcpServer: params.serverName,
        mcpTool: params.toolName,
    };
    if (params.result.structuredContent !== undefined) {
        details.structuredContent = params.result.structuredContent;
    }
    if (params.result.isError === true) {
        details.status = "error";
    }
    return {
        content: normalizedContent,
        details,
    };
}
async function materializeBundleMcpToolsForRun(params) {
    params.runtime.markUsed();
    const catalog = await params.runtime.getCatalog();
    const reservedNames = (0, pi_bundle_mcp_names_js_1.normalizeReservedToolNames)(params.reservedToolNames);
    const tools = [];
    const sortedCatalogTools = [...catalog.tools].toSorted((a, b) => {
        const serverOrder = a.safeServerName.localeCompare(b.safeServerName);
        if (serverOrder !== 0) {
            return serverOrder;
        }
        const toolOrder = a.toolName.localeCompare(b.toolName);
        if (toolOrder !== 0) {
            return toolOrder;
        }
        return a.serverName.localeCompare(b.serverName);
    });
    for (const tool of sortedCatalogTools) {
        const originalName = tool.toolName.trim();
        if (!originalName) {
            continue;
        }
        const safeToolName = (0, pi_bundle_mcp_names_js_1.buildSafeToolName)({
            serverName: tool.safeServerName,
            toolName: originalName,
            reservedNames,
        });
        if (safeToolName !== `${tool.safeServerName}${pi_bundle_mcp_names_js_1.TOOL_NAME_SEPARATOR}${originalName}`) {
            (0, logger_js_1.logWarn)(`bundle-mcp: tool "${tool.toolName}" from server "${tool.serverName}" registered as "${safeToolName}" to keep the tool name provider-safe.`);
        }
        reservedNames.add((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(safeToolName));
        tools.push({
            name: safeToolName,
            label: tool.title ?? tool.toolName,
            description: tool.description || tool.fallbackDescription,
            parameters: tool.inputSchema,
            execute: async (_toolCallId, input) => {
                const result = await params.runtime.callTool(tool.serverName, tool.toolName, input);
                return toAgentToolResult({
                    serverName: tool.serverName,
                    toolName: tool.toolName,
                    result,
                });
            },
        });
    }
    // Sort tools deterministically by name so the tools block in API requests is stable across
    // turns (defensive — listTools() order is usually stable but not guaranteed).
    // Cannot fix name collisions: collision suffixes above are order-dependent.
    tools.sort((a, b) => a.name.localeCompare(b.name));
    return {
        tools,
        dispose: async () => {
            await params.disposeRuntime?.();
        },
    };
}
async function createBundleMcpToolRuntime(params) {
    const runtime = (0, pi_bundle_mcp_runtime_js_1.createSessionMcpRuntime)({
        sessionId: `bundle-mcp:${node_crypto_1.default.randomUUID()}`,
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
    });
    const materialized = await materializeBundleMcpToolsForRun({
        runtime,
        reservedToolNames: params.reservedToolNames,
        disposeRuntime: async () => {
            await runtime.dispose();
        },
    });
    return materialized;
}
