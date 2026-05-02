"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMcpTransport = resolveMcpTransport;
const sse_js_1 = require("@modelcontextprotocol/sdk/client/sse.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/client/stdio.js");
const streamableHttp_js_1 = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
const undici_runtime_js_1 = require("../infra/net/undici-runtime.js");
const logger_js_1 = require("../logger.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const mcp_transport_config_js_1 = require("./mcp-transport-config.js");
function attachStderrLogging(serverName, transport) {
    const stderr = transport.stderr;
    if (!stderr || typeof stderr.on !== "function") {
        return undefined;
    }
    const onData = (chunk) => {
        const message = (0, string_coerce_js_1.normalizeOptionalString)(typeof chunk === "string" ? chunk : String(chunk)) ?? "";
        if (!message) {
            return;
        }
        for (const line of message.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed) {
                (0, logger_js_1.logDebug)(`bundle-mcp:${serverName}: ${trimmed}`);
            }
        }
    };
    stderr.on("data", onData);
    return () => {
        if (typeof stderr.off === "function") {
            stderr.off("data", onData);
        }
        else if (typeof stderr.removeListener === "function") {
            stderr.removeListener("data", onData);
        }
    };
}
const fetchWithUndici = async (url, init) => (await (0, undici_runtime_js_1.loadUndiciRuntimeDeps)().fetch(url, init));
function buildSseEventSourceFetch(headers) {
    return (url, init) => {
        const sdkHeaders = {};
        if (init?.headers) {
            if (init.headers instanceof Headers) {
                init.headers.forEach((value, key) => {
                    sdkHeaders[key] = value;
                });
            }
            else {
                Object.assign(sdkHeaders, init.headers);
            }
        }
        return fetchWithUndici(url, {
            ...init,
            headers: { ...sdkHeaders, ...headers },
        });
    };
}
function resolveMcpTransport(serverName, rawServer) {
    const resolved = (0, mcp_transport_config_js_1.resolveMcpTransportConfig)(serverName, rawServer);
    if (!resolved) {
        return null;
    }
    if (resolved.kind === "stdio") {
        const transport = new stdio_js_1.StdioClientTransport({
            command: resolved.command,
            args: resolved.args,
            env: resolved.env,
            cwd: resolved.cwd,
            stderr: "pipe",
        });
        return {
            transport,
            description: resolved.description,
            transportType: "stdio",
            connectionTimeoutMs: resolved.connectionTimeoutMs,
            detachStderr: attachStderrLogging(serverName, transport),
        };
    }
    if (resolved.transportType === "streamable-http") {
        return {
            transport: new streamableHttp_js_1.StreamableHTTPClientTransport(new URL(resolved.url), {
                requestInit: resolved.headers ? { headers: resolved.headers } : undefined,
            }),
            description: resolved.description,
            transportType: "streamable-http",
            connectionTimeoutMs: resolved.connectionTimeoutMs,
        };
    }
    const headers = {
        ...resolved.headers,
    };
    const hasHeaders = Object.keys(headers).length > 0;
    return {
        transport: new sse_js_1.SSEClientTransport(new URL(resolved.url), {
            requestInit: hasHeaders ? { headers } : undefined,
            fetch: fetchWithUndici,
            eventSourceInit: { fetch: buildSseEventSourceFetch(headers) },
        }),
        description: resolved.description,
        transportType: "sse",
        connectionTimeoutMs: resolved.connectionTimeoutMs,
    };
}
