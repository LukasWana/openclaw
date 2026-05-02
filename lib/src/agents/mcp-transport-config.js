"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMcpTransportConfig = resolveMcpTransportConfig;
const logger_js_1 = require("../logger.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const mcp_http_js_1 = require("./mcp-http.js");
const mcp_stdio_js_1 = require("./mcp-stdio.js");
const DEFAULT_CONNECTION_TIMEOUT_MS = 30000;
function getConnectionTimeoutMs(rawServer) {
    if (rawServer &&
        typeof rawServer === "object" &&
        typeof rawServer.connectionTimeoutMs === "number" &&
        rawServer.connectionTimeoutMs > 0) {
        return rawServer.connectionTimeoutMs;
    }
    return DEFAULT_CONNECTION_TIMEOUT_MS;
}
function getRequestedTransport(rawServer) {
    if (!rawServer ||
        typeof rawServer !== "object" ||
        typeof rawServer.transport !== "string") {
        return "";
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawServer.transport);
}
function resolveHttpTransportConfig(serverName, rawServer, transportType) {
    const launch = (0, mcp_http_js_1.resolveHttpMcpServerLaunchConfig)(rawServer, {
        transportType,
        onDroppedHeader: (key) => {
            (0, logger_js_1.logWarn)(`bundle-mcp: server "${serverName}": header "${key}" has an unsupported value type and was ignored.`);
        },
        onMalformedHeaders: () => {
            (0, logger_js_1.logWarn)(`bundle-mcp: server "${serverName}": "headers" must be a JSON object; the value was ignored.`);
        },
    });
    if (!launch.ok) {
        return null;
    }
    return {
        kind: "http",
        transportType: launch.config.transportType,
        url: launch.config.url,
        headers: launch.config.headers,
        description: (0, mcp_http_js_1.describeHttpMcpServerLaunchConfig)(launch.config),
        connectionTimeoutMs: getConnectionTimeoutMs(rawServer),
    };
}
function resolveMcpTransportConfig(serverName, rawServer) {
    const requestedTransport = getRequestedTransport(rawServer);
    const stdioLaunch = (0, mcp_stdio_js_1.resolveStdioMcpServerLaunchConfig)(rawServer);
    if (stdioLaunch.ok) {
        return {
            kind: "stdio",
            transportType: "stdio",
            command: stdioLaunch.config.command,
            args: stdioLaunch.config.args,
            env: stdioLaunch.config.env,
            cwd: stdioLaunch.config.cwd,
            description: (0, mcp_stdio_js_1.describeStdioMcpServerLaunchConfig)(stdioLaunch.config),
            connectionTimeoutMs: getConnectionTimeoutMs(rawServer),
        };
    }
    if (requestedTransport &&
        requestedTransport !== "sse" &&
        requestedTransport !== "streamable-http") {
        (0, logger_js_1.logWarn)(`bundle-mcp: skipped server "${serverName}" because transport "${requestedTransport}" is not supported.`);
        return null;
    }
    if (requestedTransport === "streamable-http") {
        const httpTransport = resolveHttpTransportConfig(serverName, rawServer, "streamable-http");
        if (httpTransport) {
            return httpTransport;
        }
    }
    const sseTransport = resolveHttpTransportConfig(serverName, rawServer, "sse");
    if (sseTransport) {
        return sseTransport;
    }
    const httpLaunch = (0, mcp_http_js_1.resolveHttpMcpServerLaunchConfig)(rawServer);
    const httpReason = httpLaunch.ok ? "not an HTTP MCP server" : httpLaunch.reason;
    (0, logger_js_1.logWarn)(`bundle-mcp: skipped server "${serverName}" because ${stdioLaunch.reason} and ${httpReason}.`);
    return null;
}
