"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayRuntimeState = createGatewayRuntimeState;
const ws_1 = require("ws");
const a2ui_js_1 = require("../canvas-host/a2ui.js");
const server_js_1 = require("../canvas-host/server.js");
const runtime_js_1 = require("../plugins/runtime.js");
const net_js_1 = require("./net.js");
const server_broadcast_js_1 = require("./server-broadcast.js");
const server_chat_js_1 = require("./server-chat.js");
const server_constants_js_1 = require("./server-constants.js");
const server_http_js_1 = require("./server-http.js");
const hooks_js_1 = require("./server/hooks.js");
const http_listen_js_1 = require("./server/http-listen.js");
const plugins_http_js_1 = require("./server/plugins-http.js");
const preauth_connection_budget_js_1 = require("./server/preauth-connection-budget.js");
async function createGatewayRuntimeState(params) {
    (0, runtime_js_1.pinActivePluginHttpRouteRegistry)(params.pluginRegistry);
    if (params.pinChannelRegistry !== false) {
        (0, runtime_js_1.pinActivePluginChannelRegistry)(params.pluginRegistry);
    }
    else {
        (0, runtime_js_1.releasePinnedPluginChannelRegistry)();
    }
    try {
        let canvasHost = null;
        if (params.canvasHostEnabled) {
            try {
                const handler = await (0, server_js_1.createCanvasHostHandler)({
                    runtime: params.canvasRuntime,
                    rootDir: params.cfg.canvasHost?.root,
                    basePath: a2ui_js_1.CANVAS_HOST_PATH,
                    allowInTests: params.allowCanvasHostInTests,
                    liveReload: params.cfg.canvasHost?.liveReload,
                });
                if (handler.rootDir) {
                    canvasHost = handler;
                    params.logCanvas.info(`canvas host mounted at http://${params.bindHost}:${params.port}${a2ui_js_1.CANVAS_HOST_PATH}/ (root ${handler.rootDir})`);
                }
            }
            catch (err) {
                params.logCanvas.warn(`canvas host failed to start: ${String(err)}`);
            }
        }
        const clients = new Set();
        const { broadcast, broadcastToConnIds } = (0, server_broadcast_js_1.createGatewayBroadcaster)({ clients });
        const handleHooksRequest = (0, hooks_js_1.createGatewayHooksRequestHandler)({
            deps: params.deps,
            getHooksConfig: params.hooksConfig,
            getClientIpConfig: params.getHookClientIpConfig,
            bindHost: params.bindHost,
            port: params.port,
            logHooks: params.logHooks,
        });
        const handlePluginRequest = (0, plugins_http_js_1.createGatewayPluginRequestHandler)({
            registry: params.pluginRegistry,
            log: params.logPlugins,
        });
        const shouldEnforcePluginGatewayAuth = (pathContext) => {
            return (0, plugins_http_js_1.shouldEnforceGatewayAuthForPluginPath)((0, runtime_js_1.resolveActivePluginHttpRouteRegistry)(params.pluginRegistry), pathContext);
        };
        const bindHosts = await (0, net_js_1.resolveGatewayListenHosts)(params.bindHost);
        if (!(0, net_js_1.isLoopbackHost)(params.bindHost)) {
            params.log.warn("⚠️  Gateway is binding to a non-loopback address. " +
                "Ensure authentication is configured before exposing to public networks.");
        }
        if (params.cfg.gateway?.controlUi?.dangerouslyAllowHostHeaderOriginFallback === true) {
            params.log.warn("⚠️  gateway.controlUi.dangerouslyAllowHostHeaderOriginFallback=true is enabled. " +
                "Host-header origin fallback weakens origin checks and should only be used as break-glass.");
        }
        const httpServers = [];
        const httpBindHosts = [];
        for (const host of bindHosts) {
            const httpServer = (0, server_http_js_1.createGatewayHttpServer)({
                canvasHost,
                clients,
                controlUiEnabled: params.controlUiEnabled,
                controlUiBasePath: params.controlUiBasePath,
                controlUiRoot: params.controlUiRoot,
                openAiChatCompletionsEnabled: params.openAiChatCompletionsEnabled,
                openAiChatCompletionsConfig: params.openAiChatCompletionsConfig,
                openResponsesEnabled: params.openResponsesEnabled,
                openResponsesConfig: params.openResponsesConfig,
                strictTransportSecurityHeader: params.strictTransportSecurityHeader,
                handleHooksRequest,
                handlePluginRequest,
                shouldEnforcePluginGatewayAuth,
                resolvedAuth: params.resolvedAuth,
                getResolvedAuth: params.getResolvedAuth,
                rateLimiter: params.rateLimiter,
                getReadiness: params.getReadiness,
                tlsOptions: params.gatewayTls?.enabled ? params.gatewayTls.tlsOptions : undefined,
            });
            try {
                await (0, http_listen_js_1.listenGatewayHttpServer)({
                    httpServer,
                    bindHost: host,
                    port: params.port,
                });
                httpServers.push(httpServer);
                httpBindHosts.push(host);
            }
            catch (err) {
                if (host === bindHosts[0]) {
                    throw err;
                }
                params.log.warn(`gateway: failed to bind loopback alias ${host}:${params.port} (${String(err)})`);
            }
        }
        const httpServer = httpServers[0];
        if (!httpServer) {
            throw new Error("Gateway HTTP server failed to start");
        }
        const wss = new ws_1.WebSocketServer({
            noServer: true,
            maxPayload: server_constants_js_1.MAX_PREAUTH_PAYLOAD_BYTES,
        });
        const preauthConnectionBudget = (0, preauth_connection_budget_js_1.createPreauthConnectionBudget)();
        for (const server of httpServers) {
            (0, server_http_js_1.attachGatewayUpgradeHandler)({
                httpServer: server,
                wss,
                canvasHost,
                clients,
                preauthConnectionBudget,
                resolvedAuth: params.resolvedAuth,
                getResolvedAuth: params.getResolvedAuth,
                rateLimiter: params.rateLimiter,
            });
        }
        const agentRunSeq = new Map();
        const dedupe = new Map();
        const chatRunState = (0, server_chat_js_1.createChatRunState)();
        const chatRunRegistry = chatRunState.registry;
        const chatRunBuffers = chatRunState.buffers;
        const chatDeltaSentAt = chatRunState.deltaSentAt;
        const chatDeltaLastBroadcastLen = chatRunState.deltaLastBroadcastLen;
        const addChatRun = chatRunRegistry.add;
        const removeChatRun = chatRunRegistry.remove;
        const chatAbortControllers = new Map();
        const toolEventRecipients = (0, server_chat_js_1.createToolEventRecipientRegistry)();
        return {
            canvasHost,
            releasePluginRouteRegistry: () => {
                // Releases both pinned HTTP-route and channel registries set at startup.
                (0, runtime_js_1.releasePinnedPluginHttpRouteRegistry)(params.pluginRegistry);
                // Release unconditionally (no registry arg): the channel pin may have
                // been re-pinned to a deferred-reload registry that differs from the
                // original params.pluginRegistry, so an identity-guarded release would
                // be a no-op and leak the pin across in-process restarts.
                (0, runtime_js_1.releasePinnedPluginChannelRegistry)();
            },
            httpServer,
            httpServers,
            httpBindHosts,
            wss,
            preauthConnectionBudget,
            clients,
            broadcast,
            broadcastToConnIds,
            agentRunSeq,
            dedupe,
            chatRunState,
            chatRunBuffers,
            chatDeltaSentAt,
            chatDeltaLastBroadcastLen,
            addChatRun,
            removeChatRun,
            chatAbortControllers,
            toolEventRecipients,
        };
    }
    catch (err) {
        (0, runtime_js_1.releasePinnedPluginHttpRouteRegistry)(params.pluginRegistry);
        (0, runtime_js_1.releasePinnedPluginChannelRegistry)();
        throw err;
    }
}
