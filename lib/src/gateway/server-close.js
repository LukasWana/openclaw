"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGatewayClosePrelude = runGatewayClosePrelude;
exports.createGatewayCloseHandler = createGatewayCloseHandler;
const registry_js_1 = require("../agents/harness/registry.js");
const index_js_1 = require("../channels/plugins/index.js");
const gmail_watcher_js_1 = require("../hooks/gmail-watcher.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const shutdownLog = (0, subsystem_js_1.createSubsystemLogger)("gateway/shutdown");
const WEBSOCKET_CLOSE_GRACE_MS = 1000;
const WEBSOCKET_CLOSE_FORCE_CONTINUE_MS = 250;
const HTTP_CLOSE_GRACE_MS = 1000;
const HTTP_CLOSE_FORCE_WAIT_MS = 5000;
function createTimeoutRace(timeoutMs, onTimeout) {
    let timer = null;
    timer = setTimeout(() => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
        resolve(onTimeout());
    }, timeoutMs);
    timer.unref?.();
    let resolve;
    const promise = new Promise((innerResolve) => {
        resolve = innerResolve;
    });
    return {
        promise,
        clear() {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
        },
    };
}
async function runGatewayClosePrelude(params) {
    params.stopDiagnostics?.();
    params.clearSkillsRefreshTimer?.();
    params.skillsChangeUnsub?.();
    params.disposeAuthRateLimiter?.();
    params.disposeBrowserAuthRateLimiter();
    params.stopModelPricingRefresh?.();
    params.stopChannelHealthMonitor?.();
    params.clearSecretsRuntimeSnapshot?.();
    await params.closeMcpServer?.().catch(() => { });
}
function createGatewayCloseHandler(params) {
    return async (opts) => {
        try {
            const reasonRaw = (0, string_coerce_js_1.normalizeOptionalString)(opts?.reason) ?? "";
            const reason = reasonRaw || "gateway stopping";
            const restartExpectedMs = typeof opts?.restartExpectedMs === "number" && Number.isFinite(opts.restartExpectedMs)
                ? Math.max(0, Math.floor(opts.restartExpectedMs))
                : null;
            if (params.bonjourStop) {
                try {
                    await params.bonjourStop();
                }
                catch {
                    /* ignore */
                }
            }
            if (params.tailscaleCleanup) {
                await params.tailscaleCleanup();
            }
            if (params.canvasHost) {
                try {
                    await params.canvasHost.close();
                }
                catch {
                    /* ignore */
                }
            }
            if (params.canvasHostServer) {
                try {
                    await params.canvasHostServer.close();
                }
                catch {
                    /* ignore */
                }
            }
            for (const plugin of (0, index_js_1.listChannelPlugins)()) {
                await params.stopChannel(plugin.id);
            }
            await (0, registry_js_1.disposeRegisteredAgentHarnesses)();
            if (params.pluginServices) {
                await params.pluginServices.stop().catch(() => { });
            }
            await (0, gmail_watcher_js_1.stopGmailWatcher)();
            params.cron.stop();
            params.heartbeatRunner.stop();
            try {
                params.stopTaskRegistryMaintenance?.();
            }
            catch {
                /* ignore */
            }
            try {
                params.updateCheckStop?.();
            }
            catch {
                /* ignore */
            }
            for (const timer of params.nodePresenceTimers.values()) {
                clearInterval(timer);
            }
            params.nodePresenceTimers.clear();
            params.broadcast("shutdown", {
                reason,
                restartExpectedMs,
            });
            clearInterval(params.tickInterval);
            clearInterval(params.healthInterval);
            clearInterval(params.dedupeCleanup);
            if (params.mediaCleanup) {
                clearInterval(params.mediaCleanup);
            }
            if (params.agentUnsub) {
                try {
                    params.agentUnsub();
                }
                catch {
                    /* ignore */
                }
            }
            if (params.heartbeatUnsub) {
                try {
                    params.heartbeatUnsub();
                }
                catch {
                    /* ignore */
                }
            }
            if (params.transcriptUnsub) {
                try {
                    params.transcriptUnsub();
                }
                catch {
                    /* ignore */
                }
            }
            if (params.lifecycleUnsub) {
                try {
                    params.lifecycleUnsub();
                }
                catch {
                    /* ignore */
                }
            }
            params.chatRunState.clear();
            for (const c of params.clients) {
                try {
                    c.socket.close(1012, "service restart");
                }
                catch {
                    /* ignore */
                }
            }
            params.clients.clear();
            await params.configReloader.stop().catch(() => { });
            const wsClients = params.wss.clients ?? new Set();
            const closePromise = new Promise((resolve) => params.wss.close(() => resolve()));
            const websocketGraceTimeout = createTimeoutRace(WEBSOCKET_CLOSE_GRACE_MS, () => false);
            const closedWithinGrace = await Promise.race([
                closePromise.then(() => true),
                websocketGraceTimeout.promise,
            ]);
            websocketGraceTimeout.clear();
            if (!closedWithinGrace) {
                shutdownLog.warn(`websocket server close exceeded ${WEBSOCKET_CLOSE_GRACE_MS}ms; forcing shutdown continuation with ${wsClients.size} tracked client(s)`);
                for (const client of wsClients) {
                    try {
                        client.terminate();
                    }
                    catch {
                        /* ignore */
                    }
                }
                const websocketForceTimeout = createTimeoutRace(WEBSOCKET_CLOSE_FORCE_CONTINUE_MS, () => {
                    shutdownLog.warn(`websocket server close still pending after ${WEBSOCKET_CLOSE_FORCE_CONTINUE_MS}ms force window; continuing shutdown`);
                });
                await Promise.race([closePromise, websocketForceTimeout.promise]);
                websocketForceTimeout.clear();
            }
            const servers = params.httpServers && params.httpServers.length > 0
                ? params.httpServers
                : [params.httpServer];
            for (const server of servers) {
                const httpServer = server;
                if (typeof httpServer.closeIdleConnections === "function") {
                    httpServer.closeIdleConnections();
                }
                const closePromise = new Promise((resolve, reject) => httpServer.close((err) => (err ? reject(err) : resolve())));
                const httpGraceTimeout = createTimeoutRace(HTTP_CLOSE_GRACE_MS, () => false);
                const closedWithinGrace = await Promise.race([
                    closePromise.then(() => true),
                    httpGraceTimeout.promise,
                ]);
                httpGraceTimeout.clear();
                if (!closedWithinGrace) {
                    shutdownLog.warn(`http server close exceeded ${HTTP_CLOSE_GRACE_MS}ms; forcing connection shutdown and waiting for close`);
                    httpServer.closeAllConnections?.();
                    const httpForceTimeout = createTimeoutRace(HTTP_CLOSE_FORCE_WAIT_MS, () => false);
                    const closedAfterForce = await Promise.race([
                        closePromise.then(() => true),
                        httpForceTimeout.promise,
                    ]);
                    httpForceTimeout.clear();
                    if (!closedAfterForce) {
                        throw new Error(`http server close still pending after forced connection shutdown (${HTTP_CLOSE_FORCE_WAIT_MS}ms)`);
                    }
                }
            }
        }
        finally {
            try {
                params.releasePluginRouteRegistry?.();
            }
            catch {
                /* ignore */
            }
        }
    };
}
