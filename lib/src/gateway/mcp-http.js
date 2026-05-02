"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveMcpLoopbackRuntime = exports.createMcpLoopbackServerConfig = void 0;
exports.startMcpLoopbackServer = startMcpLoopbackServer;
exports.ensureMcpLoopbackServer = ensureMcpLoopbackServer;
exports.closeMcpLoopbackServer = closeMcpLoopbackServer;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_http_1 = require("node:http");
const config_js_1 = require("../config/config.js");
const errors_js_1 = require("../infra/errors.js");
const logger_js_1 = require("../logger.js");
const mcp_http_handlers_js_1 = require("./mcp-http.handlers.js");
const mcp_http_loopback_runtime_js_1 = require("./mcp-http.loopback-runtime.js");
const mcp_http_protocol_js_1 = require("./mcp-http.protocol.js");
const mcp_http_request_js_1 = require("./mcp-http.request.js");
const mcp_http_runtime_js_1 = require("./mcp-http.runtime.js");
var mcp_http_loopback_runtime_js_2 = require("./mcp-http.loopback-runtime.js");
Object.defineProperty(exports, "createMcpLoopbackServerConfig", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_2.createMcpLoopbackServerConfig; } });
Object.defineProperty(exports, "getActiveMcpLoopbackRuntime", { enumerable: true, get: function () { return mcp_http_loopback_runtime_js_2.getActiveMcpLoopbackRuntime; } });
let activeMcpLoopbackServer;
let activeMcpLoopbackServerPromise = null;
async function startMcpLoopbackServer(port = 0) {
    const token = node_crypto_1.default.randomBytes(32).toString("hex");
    const toolCache = new mcp_http_runtime_js_1.McpLoopbackToolCache();
    const httpServer = (0, node_http_1.createServer)((req, res) => {
        if (!(0, mcp_http_request_js_1.validateMcpLoopbackRequest)({ req, res, token })) {
            return;
        }
        void (async () => {
            try {
                const body = await (0, mcp_http_request_js_1.readMcpHttpBody)(req);
                const parsed = JSON.parse(body);
                const cfg = (0, config_js_1.loadConfig)();
                const requestContext = (0, mcp_http_request_js_1.resolveMcpRequestContext)(req, cfg);
                const scopedTools = toolCache.resolve({
                    cfg,
                    sessionKey: requestContext.sessionKey,
                    messageProvider: requestContext.messageProvider,
                    accountId: requestContext.accountId,
                    senderIsOwner: requestContext.senderIsOwner,
                });
                const messages = Array.isArray(parsed) ? parsed : [parsed];
                const responses = [];
                for (const message of messages) {
                    const response = await (0, mcp_http_handlers_js_1.handleMcpJsonRpc)({
                        message,
                        tools: scopedTools.tools,
                        toolSchema: scopedTools.toolSchema,
                    });
                    if (response !== null) {
                        responses.push(response);
                    }
                }
                if (responses.length === 0) {
                    res.writeHead(202);
                    res.end();
                    return;
                }
                const payload = Array.isArray(parsed)
                    ? JSON.stringify(responses)
                    : JSON.stringify(responses[0]);
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(payload);
            }
            catch (error) {
                (0, logger_js_1.logWarn)(`mcp loopback: request handling failed: ${(0, errors_js_1.formatErrorMessage)(error)}`);
                if (!res.headersSent) {
                    res.writeHead(400, { "Content-Type": "application/json" });
                    res.end(JSON.stringify((0, mcp_http_protocol_js_1.jsonRpcError)(null, -32700, "Parse error")));
                }
            }
        })();
    });
    await new Promise((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, "127.0.0.1", () => {
            httpServer.removeListener("error", reject);
            resolve();
        });
    });
    const address = httpServer.address();
    if (!address || typeof address === "string") {
        throw new Error("mcp loopback did not bind to a TCP port");
    }
    (0, mcp_http_loopback_runtime_js_1.setActiveMcpLoopbackRuntime)({ port: address.port, token });
    (0, logger_js_1.logDebug)(`mcp loopback listening on 127.0.0.1:${address.port}`);
    const server = {
        port: address.port,
        close: () => new Promise((resolve, reject) => {
            httpServer.close((error) => {
                if (!error) {
                    (0, mcp_http_loopback_runtime_js_1.clearActiveMcpLoopbackRuntime)(token);
                    if (activeMcpLoopbackServer === server) {
                        activeMcpLoopbackServer = undefined;
                    }
                }
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        }),
    };
    return server;
}
async function ensureMcpLoopbackServer(port = 0) {
    if (activeMcpLoopbackServer) {
        return activeMcpLoopbackServer;
    }
    if (!activeMcpLoopbackServerPromise) {
        activeMcpLoopbackServerPromise = startMcpLoopbackServer(port)
            .then((server) => {
            activeMcpLoopbackServer = server;
            return server;
        })
            .finally(() => {
            activeMcpLoopbackServerPromise = null;
        });
    }
    return activeMcpLoopbackServerPromise;
}
async function closeMcpLoopbackServer() {
    const server = activeMcpLoopbackServer ??
        (activeMcpLoopbackServerPromise ? await activeMcpLoopbackServerPromise : undefined);
    if (!server) {
        return;
    }
    activeMcpLoopbackServer = undefined;
    await server.close();
}
