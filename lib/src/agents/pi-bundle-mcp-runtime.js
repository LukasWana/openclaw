"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.createSessionMcpRuntime = createSessionMcpRuntime;
exports.getSessionMcpRuntimeManager = getSessionMcpRuntimeManager;
exports.getOrCreateSessionMcpRuntime = getOrCreateSessionMcpRuntime;
exports.disposeSessionMcpRuntime = disposeSessionMcpRuntime;
exports.disposeAllSessionMcpRuntimes = disposeAllSessionMcpRuntimes;
const node_crypto_1 = __importDefault(require("node:crypto"));
const index_js_1 = require("@modelcontextprotocol/sdk/client/index.js");
const logger_js_1 = require("../logger.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const redact_sensitive_url_js_1 = require("../shared/net/redact-sensitive-url.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const embedded_pi_mcp_js_1 = require("./embedded-pi-mcp.js");
const mcp_config_shared_js_1 = require("./mcp-config-shared.js");
const mcp_transport_js_1 = require("./mcp-transport.js");
const pi_bundle_mcp_names_js_1 = require("./pi-bundle-mcp-names.js");
const SESSION_MCP_RUNTIME_MANAGER_KEY = Symbol.for("openclaw.sessionMcpRuntimeManager");
function connectWithTimeout(client, transport, timeoutMs) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`MCP server connection timed out after ${timeoutMs}ms`)), timeoutMs);
        client.connect(transport).then((value) => {
            clearTimeout(timer);
            resolve(value);
        }, (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
}
function redactErrorUrls(error) {
    return (0, redact_sensitive_url_js_1.redactSensitiveUrlLikeString)(String(error));
}
async function listAllTools(client) {
    const tools = [];
    let cursor;
    do {
        const page = await client.listTools(cursor ? { cursor } : undefined);
        tools.push(...page.tools);
        cursor = page.nextCursor;
    } while (cursor);
    return tools;
}
async function disposeSession(session) {
    session.detachStderr?.();
    if (session.transportType === "streamable-http") {
        await session.transport.terminateSession().catch(() => { });
    }
    await session.client.close().catch(() => { });
    await session.transport.close().catch(() => { });
}
function createCatalogFingerprint(servers) {
    return node_crypto_1.default.createHash("sha1").update(JSON.stringify(servers)).digest("hex");
}
function loadSessionMcpConfig(params) {
    const loaded = (0, embedded_pi_mcp_js_1.loadEmbeddedPiMcpConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
    });
    if (params.logDiagnostics !== false) {
        for (const diagnostic of loaded.diagnostics) {
            (0, logger_js_1.logWarn)(`bundle-mcp: ${diagnostic.pluginId}: ${diagnostic.message}`);
        }
    }
    return {
        loaded,
        fingerprint: createCatalogFingerprint(loaded.mcpServers),
    };
}
function createDisposedError(sessionId) {
    return new Error(`bundle-mcp runtime disposed for session ${sessionId}`);
}
function createSessionMcpRuntime(params) {
    const { loaded, fingerprint: configFingerprint } = loadSessionMcpConfig({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
        logDiagnostics: true,
    });
    const createdAt = Date.now();
    let lastUsedAt = createdAt;
    let disposed = false;
    let catalog = null;
    let catalogInFlight;
    const sessions = new Map();
    const failIfDisposed = () => {
        if (disposed) {
            throw createDisposedError(params.sessionId);
        }
    };
    const getCatalog = async () => {
        failIfDisposed();
        if (catalog) {
            return catalog;
        }
        if (catalogInFlight) {
            return catalogInFlight;
        }
        catalogInFlight = (async () => {
            if (Object.keys(loaded.mcpServers).length === 0) {
                return {
                    version: 1,
                    generatedAt: Date.now(),
                    servers: {},
                    tools: [],
                };
            }
            const servers = {};
            const tools = [];
            const usedServerNames = new Set();
            try {
                for (const [serverName, rawServer] of Object.entries(loaded.mcpServers)) {
                    failIfDisposed();
                    const resolved = (0, mcp_transport_js_1.resolveMcpTransport)(serverName, rawServer);
                    if (!resolved) {
                        continue;
                    }
                    const safeServerName = (0, pi_bundle_mcp_names_js_1.sanitizeServerName)(serverName, usedServerNames);
                    if (safeServerName !== serverName) {
                        (0, logger_js_1.logWarn)(`bundle-mcp: server key "${serverName}" registered as "${safeServerName}" for provider-safe tool names.`);
                    }
                    const client = new index_js_1.Client({
                        name: "openclaw-bundle-mcp",
                        version: "0.0.0",
                    }, {});
                    const session = {
                        serverName,
                        client,
                        transport: resolved.transport,
                        transportType: resolved.transportType,
                        detachStderr: resolved.detachStderr,
                    };
                    sessions.set(serverName, session);
                    try {
                        failIfDisposed();
                        await connectWithTimeout(client, resolved.transport, resolved.connectionTimeoutMs);
                        failIfDisposed();
                        const listedTools = await listAllTools(client);
                        failIfDisposed();
                        servers[serverName] = {
                            serverName,
                            launchSummary: resolved.description,
                            toolCount: listedTools.length,
                        };
                        for (const tool of listedTools) {
                            const toolName = tool.name.trim();
                            if (!toolName) {
                                continue;
                            }
                            tools.push({
                                serverName,
                                safeServerName,
                                toolName,
                                title: tool.title,
                                description: (0, string_coerce_js_1.normalizeOptionalString)(tool.description),
                                inputSchema: tool.inputSchema,
                                fallbackDescription: `Provided by bundle MCP server "${serverName}" (${resolved.description}).`,
                            });
                        }
                    }
                    catch (error) {
                        if (!disposed) {
                            (0, logger_js_1.logWarn)(`bundle-mcp: failed to start server "${serverName}" (${resolved.description}): ${redactErrorUrls(error)}`);
                        }
                        await disposeSession(session);
                        sessions.delete(serverName);
                        failIfDisposed();
                    }
                }
                failIfDisposed();
                return {
                    version: 1,
                    generatedAt: Date.now(),
                    servers,
                    tools,
                };
            }
            catch (error) {
                await Promise.allSettled(Array.from(sessions.values(), (session) => disposeSession(session)));
                sessions.clear();
                throw error;
            }
        })();
        try {
            const nextCatalog = await catalogInFlight;
            failIfDisposed();
            catalog = nextCatalog;
            return nextCatalog;
        }
        finally {
            catalogInFlight = undefined;
        }
    };
    return {
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        workspaceDir: params.workspaceDir,
        configFingerprint,
        createdAt,
        get lastUsedAt() {
            return lastUsedAt;
        },
        getCatalog,
        markUsed() {
            lastUsedAt = Date.now();
        },
        async callTool(serverName, toolName, input) {
            failIfDisposed();
            await getCatalog();
            const session = sessions.get(serverName);
            if (!session) {
                throw new Error(`bundle-mcp server "${serverName}" is not connected`);
            }
            return (await session.client.callTool({
                name: toolName,
                arguments: (0, mcp_config_shared_js_1.isMcpConfigRecord)(input) ? input : {},
            }));
        },
        async dispose() {
            if (disposed) {
                return;
            }
            disposed = true;
            catalog = null;
            catalogInFlight = undefined;
            const sessionsToClose = Array.from(sessions.values());
            sessions.clear();
            await Promise.allSettled(sessionsToClose.map((session) => disposeSession(session)));
        },
    };
}
function createSessionMcpRuntimeManager() {
    const runtimesBySessionId = new Map();
    const sessionIdBySessionKey = new Map();
    const createInFlight = new Map();
    return {
        async getOrCreate(params) {
            if (params.sessionKey) {
                sessionIdBySessionKey.set(params.sessionKey, params.sessionId);
            }
            const { fingerprint: nextFingerprint } = loadSessionMcpConfig({
                workspaceDir: params.workspaceDir,
                cfg: params.cfg,
                logDiagnostics: false,
            });
            const existing = runtimesBySessionId.get(params.sessionId);
            if (existing) {
                if (existing.workspaceDir !== params.workspaceDir ||
                    existing.configFingerprint !== nextFingerprint) {
                    runtimesBySessionId.delete(params.sessionId);
                    await existing.dispose();
                }
                else {
                    existing.markUsed();
                    return existing;
                }
            }
            const inFlight = createInFlight.get(params.sessionId);
            if (inFlight) {
                if (inFlight.workspaceDir === params.workspaceDir &&
                    inFlight.configFingerprint === nextFingerprint) {
                    return inFlight.promise;
                }
                createInFlight.delete(params.sessionId);
                const staleRuntime = await inFlight.promise.catch(() => undefined);
                runtimesBySessionId.delete(params.sessionId);
                await staleRuntime?.dispose();
            }
            const created = Promise.resolve(createSessionMcpRuntime({
                sessionId: params.sessionId,
                sessionKey: params.sessionKey,
                workspaceDir: params.workspaceDir,
                cfg: params.cfg,
            })).then((runtime) => {
                runtime.markUsed();
                runtimesBySessionId.set(params.sessionId, runtime);
                return runtime;
            });
            createInFlight.set(params.sessionId, {
                promise: created,
                workspaceDir: params.workspaceDir,
                configFingerprint: nextFingerprint,
            });
            try {
                return await created;
            }
            finally {
                createInFlight.delete(params.sessionId);
            }
        },
        bindSessionKey(sessionKey, sessionId) {
            sessionIdBySessionKey.set(sessionKey, sessionId);
        },
        resolveSessionId(sessionKey) {
            return sessionIdBySessionKey.get(sessionKey);
        },
        async disposeSession(sessionId) {
            const inFlight = createInFlight.get(sessionId);
            createInFlight.delete(sessionId);
            let runtime = runtimesBySessionId.get(sessionId);
            if (!runtime && inFlight) {
                runtime = await inFlight.promise.catch(() => undefined);
            }
            runtimesBySessionId.delete(sessionId);
            if (!runtime) {
                for (const [sessionKey, mappedSessionId] of sessionIdBySessionKey.entries()) {
                    if (mappedSessionId === sessionId) {
                        sessionIdBySessionKey.delete(sessionKey);
                    }
                }
                return;
            }
            for (const [sessionKey, mappedSessionId] of sessionIdBySessionKey.entries()) {
                if (mappedSessionId === sessionId) {
                    sessionIdBySessionKey.delete(sessionKey);
                }
            }
            await runtime.dispose();
        },
        async disposeAll() {
            const inFlightRuntimes = Array.from(createInFlight.values());
            createInFlight.clear();
            const runtimes = Array.from(runtimesBySessionId.values());
            runtimesBySessionId.clear();
            sessionIdBySessionKey.clear();
            const lateRuntimes = await Promise.all(inFlightRuntimes.map(async ({ promise }) => await promise.catch(() => undefined)));
            const allRuntimes = new Set(runtimes);
            for (const runtime of lateRuntimes) {
                if (runtime) {
                    allRuntimes.add(runtime);
                }
            }
            await Promise.allSettled(Array.from(allRuntimes, (runtime) => runtime.dispose()));
        },
        listSessionIds() {
            return Array.from(runtimesBySessionId.keys());
        },
    };
}
function getSessionMcpRuntimeManager() {
    return (0, global_singleton_js_1.resolveGlobalSingleton)(SESSION_MCP_RUNTIME_MANAGER_KEY, createSessionMcpRuntimeManager);
}
async function getOrCreateSessionMcpRuntime(params) {
    return await getSessionMcpRuntimeManager().getOrCreate(params);
}
async function disposeSessionMcpRuntime(sessionId) {
    await getSessionMcpRuntimeManager().disposeSession(sessionId);
}
async function disposeAllSessionMcpRuntimes() {
    await getSessionMcpRuntimeManager().disposeAll();
}
exports.__testing = {
    async resetSessionMcpRuntimeManager() {
        await disposeAllSessionMcpRuntimes();
    },
    getCachedSessionIds() {
        return getSessionMcpRuntimeManager().listSessionIds();
    },
};
