"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__resetModelCatalogCacheForTest = void 0;
exports.startGatewayServer = startGatewayServer;
const runs_js_1 = require("../agents/pi-embedded-runner/runs.js");
const dispatcher_registry_js_1 = require("../auto-reply/reply/dispatcher-registry.js");
const index_js_1 = require("../channels/plugins/index.js");
const deps_js_1 = require("../cli/deps.js");
const commands_flags_js_1 = require("../config/commands.flags.js");
const config_js_1 = require("../config/config.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const sessions_js_1 = require("../config/sessions.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const diagnostic_events_js_1 = require("../infra/diagnostic-events.js");
const env_js_1 = require("../infra/env.js");
const path_env_js_1 = require("../infra/path-env.js");
const restart_js_1 = require("../infra/restart.js");
const system_events_js_1 = require("../infra/system-events.js");
const diagnostic_js_1 = require("../logging/diagnostic.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const index_js_2 = require("../plugins/runtime/index.js");
const command_queue_js_1 = require("../process/command-queue.js");
const runtime_js_1 = require("../secrets/runtime.js");
const task_registry_maintenance_js_1 = require("../tasks/task-registry.maintenance.js");
const setup_js_1 = require("../wizard/setup.js");
const auth_rate_limit_js_1 = require("./auth-rate-limit.js");
const auth_js_1 = require("./auth.js");
const mcp_http_js_1 = require("./mcp-http.js");
const server_aux_handlers_js_1 = require("./server-aux-handlers.js");
const server_channels_js_1 = require("./server-channels.js");
const server_close_js_1 = require("./server-close.js");
const server_control_ui_root_js_1 = require("./server-control-ui-root.js");
const server_cron_js_1 = require("./server-cron.js");
const server_lanes_js_1 = require("./server-lanes.js");
const server_live_state_js_1 = require("./server-live-state.js");
const server_methods_list_js_1 = require("./server-methods-list.js");
const server_methods_js_1 = require("./server-methods.js");
const server_model_catalog_js_1 = require("./server-model-catalog.js");
const server_node_session_runtime_js_1 = require("./server-node-session-runtime.js");
const server_plugin_bootstrap_js_1 = require("./server-plugin-bootstrap.js");
const server_plugins_js_1 = require("./server-plugins.js");
const server_reload_handlers_js_1 = require("./server-reload-handlers.js");
const server_request_context_js_1 = require("./server-request-context.js");
const server_runtime_config_js_1 = require("./server-runtime-config.js");
const server_runtime_services_js_1 = require("./server-runtime-services.js");
const server_runtime_state_js_1 = require("./server-runtime-state.js");
const server_runtime_subscriptions_js_1 = require("./server-runtime-subscriptions.js");
const server_session_key_js_1 = require("./server-session-key.js");
const server_shared_auth_generation_js_1 = require("./server-shared-auth-generation.js");
const server_startup_config_js_1 = require("./server-startup-config.js");
const server_startup_plugins_js_1 = require("./server-startup-plugins.js");
const server_startup_unavailable_methods_js_1 = require("./server-startup-unavailable-methods.js");
const server_startup_js_1 = require("./server-startup.js");
const server_wizard_sessions_js_1 = require("./server-wizard-sessions.js");
const server_ws_runtime_js_1 = require("./server-ws-runtime.js");
const health_state_js_1 = require("./server/health-state.js");
const hooks_js_1 = require("./server/hooks.js");
const readiness_js_1 = require("./server/readiness.js");
const tls_js_1 = require("./server/tls.js");
const ws_shared_generation_js_1 = require("./server/ws-shared-generation.js");
const startup_control_ui_origins_js_1 = require("./startup-control-ui-origins.js");
var server_model_catalog_js_2 = require("./server-model-catalog.js");
Object.defineProperty(exports, "__resetModelCatalogCacheForTest", { enumerable: true, get: function () { return server_model_catalog_js_2.__resetModelCatalogCacheForTest; } });
(0, path_env_js_1.ensureOpenClawCliOnPath)();
const MAX_MEDIA_TTL_HOURS = 24 * 7;
function resolveMediaCleanupTtlMs(ttlHoursRaw) {
    const ttlHours = Math.min(Math.max(ttlHoursRaw, 1), MAX_MEDIA_TTL_HOURS);
    const ttlMs = ttlHours * 60 * 60000;
    if (!Number.isFinite(ttlMs) || !Number.isSafeInteger(ttlMs)) {
        throw new Error(`Invalid media.ttlHours: ${String(ttlHoursRaw)}`);
    }
    return ttlMs;
}
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway");
const logCanvas = log.child("canvas");
const logDiscovery = log.child("discovery");
const logTailscale = log.child("tailscale");
const logChannels = log.child("channels");
let cachedChannelRuntime = null;
function getChannelRuntime() {
    cachedChannelRuntime ?? (cachedChannelRuntime = (0, index_js_2.createPluginRuntime)().channel);
    return cachedChannelRuntime;
}
const logHealth = log.child("health");
const logCron = log.child("cron");
const logReload = log.child("reload");
const logHooks = log.child("hooks");
const logPlugins = log.child("plugins");
const logWsControl = log.child("ws");
const logSecrets = log.child("secrets");
const gatewayRuntime = (0, subsystem_js_1.runtimeForLogger)(log);
const canvasRuntime = (0, subsystem_js_1.runtimeForLogger)(logCanvas);
function createGatewayAuthRateLimiters(rateLimitConfig) {
    const rateLimiter = rateLimitConfig ? (0, auth_rate_limit_js_1.createAuthRateLimiter)(rateLimitConfig) : undefined;
    // Browser-origin WS auth attempts always use loopback-non-exempt throttling.
    const browserRateLimiter = (0, auth_rate_limit_js_1.createAuthRateLimiter)({
        ...rateLimitConfig,
        exemptLoopback: false,
    });
    return { rateLimiter, browserRateLimiter };
}
async function startGatewayServer(port = 18789, opts = {}) {
    const minimalTestGateway = process.env.VITEST === "1" && process.env.OPENCLAW_TEST_MINIMAL_GATEWAY === "1";
    // Ensure all default port derivations (browser/canvas) see the actual runtime port.
    process.env.OPENCLAW_GATEWAY_PORT = String(port);
    (0, env_js_1.logAcceptedEnvOption)({
        key: "OPENCLAW_RAW_STREAM",
        description: "raw stream logging enabled",
    });
    (0, env_js_1.logAcceptedEnvOption)({
        key: "OPENCLAW_RAW_STREAM_PATH",
        description: "raw stream log path override",
    });
    const configSnapshot = await (0, server_startup_config_js_1.loadGatewayStartupConfigSnapshot)({
        minimalTestGateway,
        log,
    });
    const emitSecretsStateEvent = (code, message, cfg) => {
        (0, system_events_js_1.enqueueSystemEvent)(`[${code}] ${message}`, {
            sessionKey: (0, sessions_js_1.resolveMainSessionKey)(cfg),
            contextKey: code,
        });
    };
    const activateRuntimeSecrets = (0, server_startup_config_js_1.createRuntimeSecretsActivator)({
        logSecrets,
        emitStateEvent: emitSecretsStateEvent,
    });
    let cfgAtStart;
    let startupInternalWriteHash = null;
    const startupRuntimeConfig = (0, config_js_1.applyConfigOverrides)(configSnapshot.config);
    const authBootstrap = await (0, server_startup_config_js_1.prepareGatewayStartupConfig)({
        configSnapshot,
        authOverride: opts.auth,
        tailscaleOverride: opts.tailscale,
        activateRuntimeSecrets,
    });
    cfgAtStart = authBootstrap.cfg;
    if (authBootstrap.generatedToken) {
        if (authBootstrap.persistedGeneratedToken) {
            log.info("Gateway auth token was missing. Generated a new token and saved it to config (gateway.auth.token).");
        }
        else {
            log.warn("Gateway auth token was missing. Generated a runtime token for this startup without changing config; restart will generate a different token. Persist one with `openclaw config set gateway.auth.mode token` and `openclaw config set gateway.auth.token <token>`.");
        }
    }
    const diagnosticsEnabled = (0, diagnostic_events_js_1.isDiagnosticsEnabled)(cfgAtStart);
    if (diagnosticsEnabled) {
        (0, diagnostic_js_1.startDiagnosticHeartbeat)(undefined, { getConfig: config_js_1.getRuntimeConfig });
    }
    (0, restart_js_1.setGatewaySigusr1RestartPolicy)({ allowExternal: (0, commands_flags_js_1.isRestartEnabled)(cfgAtStart) });
    (0, restart_js_1.setPreRestartDeferralCheck)(() => (0, command_queue_js_1.getTotalQueueSize)() +
        (0, dispatcher_registry_js_1.getTotalPendingReplies)() +
        (0, runs_js_1.getActiveEmbeddedRunCount)() +
        (0, task_registry_maintenance_js_1.getInspectableTaskRegistrySummary)().active);
    // Unconditional startup migration: seed gateway.controlUi.allowedOrigins for existing
    // non-loopback installs that upgraded to v2026.2.26+ without required origins.
    const controlUiSeed = minimalTestGateway
        ? { config: cfgAtStart, persistedAllowedOriginsSeed: false }
        : await (0, startup_control_ui_origins_js_1.maybeSeedControlUiAllowedOriginsAtStartup)({
            config: cfgAtStart,
            writeConfig: config_js_1.writeConfigFile,
            log,
        });
    cfgAtStart = controlUiSeed.config;
    // Always capture the final config hash after all startup writes (plugin
    // auto-enable, auth token generation, control-UI origin seeding) so the
    // config reloader can recognize its own startup writes and suppress the
    // spurious hot-reload that would otherwise trigger a SIGUSR1 restart loop.
    // Previously the hash was only captured when auth or control-UI persisted
    // changes, missing the plugin auto-enable write performed earlier inside
    // loadGatewayStartupConfigSnapshot().  See #67436.
    {
        const startupSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
        startupInternalWriteHash = startupSnapshot.hash ?? null;
    }
    const pluginBootstrap = await (0, server_startup_plugins_js_1.prepareGatewayPluginBootstrap)({
        cfgAtStart,
        startupRuntimeConfig,
        minimalTestGateway,
        log,
    });
    const { gatewayPluginConfigAtStart, defaultWorkspaceDir, deferredConfiguredChannelPluginIds, startupPluginIds, baseMethods, } = pluginBootstrap;
    let { pluginRegistry, baseGatewayMethods } = pluginBootstrap;
    const channelLogs = Object.fromEntries((0, index_js_1.listChannelPlugins)().map((plugin) => [plugin.id, logChannels.child(plugin.id)]));
    const channelRuntimeEnvs = Object.fromEntries(Object.entries(channelLogs).map(([id, logger]) => [id, (0, subsystem_js_1.runtimeForLogger)(logger)]));
    const listActiveGatewayMethods = (nextBaseGatewayMethods) => Array.from(new Set([
        ...nextBaseGatewayMethods,
        ...(0, index_js_1.listChannelPlugins)().flatMap((plugin) => plugin.gatewayMethods ?? []),
    ]));
    const runtimeConfig = await (0, server_runtime_config_js_1.resolveGatewayRuntimeConfig)({
        cfg: cfgAtStart,
        port,
        bind: opts.bind,
        host: opts.host,
        controlUiEnabled: opts.controlUiEnabled,
        openAiChatCompletionsEnabled: opts.openAiChatCompletionsEnabled,
        openResponsesEnabled: opts.openResponsesEnabled,
        auth: opts.auth,
        tailscale: opts.tailscale,
    });
    const { bindHost, controlUiEnabled, openAiChatCompletionsEnabled, openAiChatCompletionsConfig, openResponsesEnabled, openResponsesConfig, strictTransportSecurityHeader, controlUiBasePath, controlUiRoot: controlUiRootOverride, resolvedAuth, tailscaleConfig, tailscaleMode, } = runtimeConfig;
    const getResolvedAuth = () => (0, auth_js_1.resolveGatewayAuth)({
        authConfig: (0, runtime_js_1.getActiveSecretsRuntimeSnapshot)()?.config.gateway?.auth ?? (0, config_js_1.getRuntimeConfig)().gateway?.auth,
        authOverride: opts.auth,
        env: process.env,
        tailscaleMode,
    });
    const resolveSharedGatewaySessionGenerationForConfig = (config) => (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)((0, auth_js_1.resolveGatewayAuth)({
        authConfig: config.gateway?.auth,
        authOverride: opts.auth,
        env: process.env,
        tailscaleMode,
    }));
    const resolveCurrentSharedGatewaySessionGeneration = () => (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)(getResolvedAuth());
    const resolveSharedGatewaySessionGenerationForRuntimeSnapshot = () => (0, ws_shared_generation_js_1.resolveSharedGatewaySessionGeneration)((0, auth_js_1.resolveGatewayAuth)({
        authConfig: (0, config_js_1.getRuntimeConfig)().gateway?.auth,
        authOverride: opts.auth,
        env: process.env,
        tailscaleMode,
    }));
    const sharedGatewaySessionGenerationState = {
        current: resolveCurrentSharedGatewaySessionGeneration(),
        required: null,
    };
    const initialHooksConfig = runtimeConfig.hooksConfig;
    const initialHookClientIpConfig = (0, hooks_js_1.resolveHookClientIpConfig)(cfgAtStart);
    const canvasHostEnabled = runtimeConfig.canvasHostEnabled;
    // Create auth rate limiters used by connect/auth flows.
    const rateLimitConfig = cfgAtStart.gateway?.auth?.rateLimit;
    const { rateLimiter: authRateLimiter, browserRateLimiter: browserAuthRateLimiter } = createGatewayAuthRateLimiters(rateLimitConfig);
    const controlUiRootState = await (0, server_control_ui_root_js_1.resolveGatewayControlUiRootState)({
        controlUiRootOverride,
        controlUiEnabled,
        gatewayRuntime,
        log,
    });
    const wizardRunner = opts.wizardRunner ?? setup_js_1.runSetupWizard;
    const { wizardSessions, findRunningWizard, purgeWizardSession } = (0, server_wizard_sessions_js_1.createWizardSessionTracker)();
    const deps = (0, deps_js_1.createDefaultDeps)();
    let runtimeState = null;
    let canvasHostServer = null;
    const gatewayTls = await (0, tls_js_1.loadGatewayTlsRuntime)(cfgAtStart.gateway?.tls, log.child("tls"));
    if (cfgAtStart.gateway?.tls?.enabled && !gatewayTls.enabled) {
        throw new Error(gatewayTls.error ?? "gateway tls: failed to enable");
    }
    const serverStartedAt = Date.now();
    const channelManager = (0, server_channels_js_1.createChannelManager)({
        loadConfig: () => (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: (0, config_js_1.loadConfig)(),
            env: process.env,
        }).config,
        channelLogs,
        channelRuntimeEnvs,
        resolveChannelRuntime: getChannelRuntime,
    });
    const getReadiness = (0, readiness_js_1.createReadinessChecker)({
        channelManager,
        startedAt: serverStartedAt,
    });
    log.info("starting HTTP server...");
    const { canvasHost, releasePluginRouteRegistry, httpServer, httpServers, httpBindHosts, wss, preauthConnectionBudget, clients, broadcast, broadcastToConnIds, agentRunSeq, dedupe, chatRunState, chatRunBuffers, chatDeltaSentAt, chatDeltaLastBroadcastLen, addChatRun, removeChatRun, chatAbortControllers, toolEventRecipients, } = await (0, server_runtime_state_js_1.createGatewayRuntimeState)({
        cfg: cfgAtStart,
        bindHost,
        port,
        controlUiEnabled,
        controlUiBasePath,
        controlUiRoot: controlUiRootState,
        openAiChatCompletionsEnabled,
        openAiChatCompletionsConfig,
        openResponsesEnabled,
        openResponsesConfig,
        strictTransportSecurityHeader,
        resolvedAuth,
        rateLimiter: authRateLimiter,
        gatewayTls,
        getResolvedAuth,
        hooksConfig: () => runtimeState?.hooksConfig ?? initialHooksConfig,
        getHookClientIpConfig: () => runtimeState?.hookClientIpConfig ?? initialHookClientIpConfig,
        pluginRegistry,
        pinChannelRegistry: !minimalTestGateway,
        deps,
        canvasRuntime,
        canvasHostEnabled,
        allowCanvasHostInTests: opts.allowCanvasHostInTests,
        logCanvas,
        log,
        logHooks,
        logPlugins,
        getReadiness,
    });
    const { nodeRegistry, nodePresenceTimers, sessionEventSubscribers, sessionMessageSubscribers, nodeSendToSession, nodeSendToAllSubscribed, nodeSubscribe, nodeUnsubscribe, nodeUnsubscribeAll, broadcastVoiceWakeChanged, hasMobileNodeConnected, } = (0, server_node_session_runtime_js_1.createGatewayNodeSessionRuntime)({ broadcast });
    (0, server_lanes_js_1.applyGatewayLaneConcurrency)(cfgAtStart);
    runtimeState = (0, server_live_state_js_1.createGatewayServerLiveState)({
        hooksConfig: initialHooksConfig,
        hookClientIpConfig: initialHookClientIpConfig,
        cronState: (0, server_cron_js_1.buildGatewayCronService)({
            cfg: cfgAtStart,
            deps,
            broadcast,
        }),
        gatewayMethods: listActiveGatewayMethods(baseGatewayMethods),
    });
    deps.cron = runtimeState.cronState.cron;
    const runClosePrelude = async () => await (0, server_close_js_1.runGatewayClosePrelude)({
        ...(diagnosticsEnabled ? { stopDiagnostics: diagnostic_js_1.stopDiagnosticHeartbeat } : {}),
        clearSkillsRefreshTimer: () => {
            if (!runtimeState?.skillsRefreshTimer) {
                return;
            }
            clearTimeout(runtimeState.skillsRefreshTimer);
            runtimeState.skillsRefreshTimer = null;
        },
        skillsChangeUnsub: runtimeState.skillsChangeUnsub,
        ...(authRateLimiter ? { disposeAuthRateLimiter: () => authRateLimiter.dispose() } : {}),
        disposeBrowserAuthRateLimiter: () => browserAuthRateLimiter.dispose(),
        stopModelPricingRefresh: runtimeState.stopModelPricingRefresh,
        stopChannelHealthMonitor: () => runtimeState?.channelHealthMonitor?.stop(),
        clearSecretsRuntimeSnapshot: runtime_js_1.clearSecretsRuntimeSnapshot,
        closeMcpServer: async () => await (0, mcp_http_js_1.closeMcpLoopbackServer)(),
    });
    const closeOnStartupFailure = async () => {
        await runClosePrelude();
        await (0, server_close_js_1.createGatewayCloseHandler)({
            bonjourStop: runtimeState.bonjourStop,
            tailscaleCleanup: runtimeState.tailscaleCleanup,
            canvasHost,
            canvasHostServer,
            releasePluginRouteRegistry,
            stopChannel,
            pluginServices: runtimeState.pluginServices,
            cron: runtimeState.cronState.cron,
            heartbeatRunner: runtimeState.heartbeatRunner,
            updateCheckStop: runtimeState.stopGatewayUpdateCheck,
            stopTaskRegistryMaintenance: task_registry_maintenance_js_1.stopTaskRegistryMaintenance,
            nodePresenceTimers,
            broadcast,
            tickInterval: runtimeState.tickInterval,
            healthInterval: runtimeState.healthInterval,
            dedupeCleanup: runtimeState.dedupeCleanup,
            mediaCleanup: runtimeState.mediaCleanup,
            agentUnsub: runtimeState.agentUnsub,
            heartbeatUnsub: runtimeState.heartbeatUnsub,
            transcriptUnsub: runtimeState.transcriptUnsub,
            lifecycleUnsub: runtimeState.lifecycleUnsub,
            chatRunState,
            clients,
            configReloader: runtimeState.configReloader,
            wss,
            httpServer,
            httpServers,
        })({ reason: "gateway startup failed" });
    };
    const { getRuntimeSnapshot, startChannels, startChannel, stopChannel, markChannelLoggedOut } = channelManager;
    try {
        const earlyRuntime = await (0, server_startup_js_1.startGatewayEarlyRuntime)({
            minimalTestGateway,
            cfgAtStart,
            port,
            gatewayTls,
            tailscaleMode,
            log,
            logDiscovery,
            nodeRegistry,
            broadcast,
            nodeSendToAllSubscribed,
            getPresenceVersion: health_state_js_1.getPresenceVersion,
            getHealthVersion: health_state_js_1.getHealthVersion,
            refreshGatewayHealthSnapshot: health_state_js_1.refreshGatewayHealthSnapshot,
            logHealth,
            dedupe,
            chatAbortControllers,
            chatRunState,
            chatRunBuffers,
            chatDeltaSentAt,
            chatDeltaLastBroadcastLen,
            removeChatRun,
            agentRunSeq,
            nodeSendToSession,
            ...(typeof cfgAtStart.media?.ttlHours === "number"
                ? { mediaCleanupTtlMs: resolveMediaCleanupTtlMs(cfgAtStart.media.ttlHours) }
                : {}),
            skillsRefreshDelayMs: runtimeState.skillsRefreshDelayMs,
            getSkillsRefreshTimer: () => runtimeState.skillsRefreshTimer,
            setSkillsRefreshTimer: (timer) => {
                runtimeState.skillsRefreshTimer = timer;
            },
            loadConfig: config_js_1.loadConfig,
        });
        runtimeState.bonjourStop = earlyRuntime.bonjourStop;
        runtimeState.skillsChangeUnsub = earlyRuntime.skillsChangeUnsub;
        if (earlyRuntime.maintenance) {
            runtimeState.tickInterval = earlyRuntime.maintenance.tickInterval;
            runtimeState.healthInterval = earlyRuntime.maintenance.healthInterval;
            runtimeState.dedupeCleanup = earlyRuntime.maintenance.dedupeCleanup;
            runtimeState.mediaCleanup = earlyRuntime.maintenance.mediaCleanup;
        }
        Object.assign(runtimeState, (0, server_runtime_subscriptions_js_1.startGatewayEventSubscriptions)({
            minimalTestGateway,
            broadcast,
            broadcastToConnIds,
            nodeSendToSession,
            agentRunSeq,
            chatRunState,
            resolveSessionKeyForRun: server_session_key_js_1.resolveSessionKeyForRun,
            clearAgentRunContext: agent_events_js_1.clearAgentRunContext,
            toolEventRecipients,
            sessionEventSubscribers,
            sessionMessageSubscribers,
            chatAbortControllers,
        }));
        Object.assign(runtimeState, (0, server_runtime_services_js_1.startGatewayRuntimeServices)({
            minimalTestGateway,
            cfgAtStart,
            channelManager,
            log,
        }));
        const { execApprovalManager, pluginApprovalManager, extraHandlers } = (0, server_aux_handlers_js_1.createGatewayAuxHandlers)({
            log,
            activateRuntimeSecrets,
            sharedGatewaySessionGenerationState,
            resolveSharedGatewaySessionGenerationForConfig,
            clients,
        });
        const canvasHostServerPort = canvasHostServer?.port;
        const unavailableGatewayMethods = new Set(minimalTestGateway ? [] : server_startup_unavailable_methods_js_1.STARTUP_UNAVAILABLE_GATEWAY_METHODS);
        const gatewayRequestContext = (0, server_request_context_js_1.createGatewayRequestContext)({
            deps,
            runtimeState,
            execApprovalManager,
            pluginApprovalManager,
            loadGatewayModelCatalog: server_model_catalog_js_1.loadGatewayModelCatalog,
            getHealthCache: health_state_js_1.getHealthCache,
            refreshHealthSnapshot: health_state_js_1.refreshGatewayHealthSnapshot,
            logHealth,
            logGateway: log,
            incrementPresenceVersion: health_state_js_1.incrementPresenceVersion,
            getHealthVersion: health_state_js_1.getHealthVersion,
            broadcast,
            broadcastToConnIds,
            nodeSendToSession,
            nodeSendToAllSubscribed,
            nodeSubscribe,
            nodeUnsubscribe,
            nodeUnsubscribeAll,
            hasConnectedMobileNode: hasMobileNodeConnected,
            clients,
            enforceSharedGatewayAuthGenerationForConfigWrite: (nextConfig) => {
                (0, server_shared_auth_generation_js_1.enforceSharedGatewaySessionGenerationForConfigWrite)({
                    state: sharedGatewaySessionGenerationState,
                    nextConfig,
                    resolveRuntimeSnapshotGeneration: resolveSharedGatewaySessionGenerationForRuntimeSnapshot,
                    clients,
                });
            },
            nodeRegistry,
            agentRunSeq,
            chatAbortControllers,
            chatAbortedRuns: chatRunState.abortedRuns,
            chatRunBuffers: chatRunState.buffers,
            chatDeltaSentAt: chatRunState.deltaSentAt,
            chatDeltaLastBroadcastLen: chatRunState.deltaLastBroadcastLen,
            addChatRun,
            removeChatRun,
            subscribeSessionEvents: sessionEventSubscribers.subscribe,
            unsubscribeSessionEvents: sessionEventSubscribers.unsubscribe,
            subscribeSessionMessageEvents: sessionMessageSubscribers.subscribe,
            unsubscribeSessionMessageEvents: sessionMessageSubscribers.unsubscribe,
            unsubscribeAllSessionEvents: (connId) => {
                sessionEventSubscribers.unsubscribe(connId);
                sessionMessageSubscribers.unsubscribeAll(connId);
            },
            getSessionEventSubscriberConnIds: sessionEventSubscribers.getAll,
            registerToolEventRecipient: toolEventRecipients.add,
            dedupe,
            wizardSessions,
            findRunningWizard,
            purgeWizardSession,
            getRuntimeSnapshot,
            startChannel,
            stopChannel,
            markChannelLoggedOut,
            wizardRunner,
            broadcastVoiceWakeChanged,
            unavailableGatewayMethods,
        });
        (0, server_plugins_js_1.setFallbackGatewayContextResolver)(() => gatewayRequestContext);
        if (!minimalTestGateway) {
            if (deferredConfiguredChannelPluginIds.length > 0) {
                ({ pluginRegistry, gatewayMethods: baseGatewayMethods } = (0, server_plugin_bootstrap_js_1.reloadDeferredGatewayPlugins)({
                    cfg: gatewayPluginConfigAtStart,
                    workspaceDir: defaultWorkspaceDir,
                    log,
                    coreGatewayHandlers: server_methods_js_1.coreGatewayHandlers,
                    baseMethods,
                    pluginIds: startupPluginIds,
                    logDiagnostics: false,
                }));
                runtimeState.gatewayMethods = listActiveGatewayMethods(baseGatewayMethods);
            }
        }
        (0, server_ws_runtime_js_1.attachGatewayWsHandlers)({
            wss,
            clients,
            preauthConnectionBudget,
            port,
            gatewayHost: bindHost ?? undefined,
            canvasHostEnabled: Boolean(canvasHost),
            canvasHostServerPort,
            resolvedAuth,
            getResolvedAuth,
            getRequiredSharedGatewaySessionGeneration: () => (0, server_shared_auth_generation_js_1.getRequiredSharedGatewaySessionGeneration)(sharedGatewaySessionGenerationState),
            rateLimiter: authRateLimiter,
            browserRateLimiter: browserAuthRateLimiter,
            gatewayMethods: runtimeState.gatewayMethods,
            events: server_methods_list_js_1.GATEWAY_EVENTS,
            logGateway: log,
            logHealth,
            logWsControl,
            extraHandlers: { ...pluginRegistry.gatewayHandlers, ...extraHandlers },
            broadcast,
            context: gatewayRequestContext,
        });
        ({
            stopGatewayUpdateCheck: runtimeState.stopGatewayUpdateCheck,
            tailscaleCleanup: runtimeState.tailscaleCleanup,
            pluginServices: runtimeState.pluginServices,
        } = await (0, server_startup_js_1.startGatewayPostAttachRuntime)({
            minimalTestGateway,
            cfgAtStart,
            bindHost,
            bindHosts: httpBindHosts,
            port,
            tlsEnabled: gatewayTls.enabled,
            log,
            isNixMode: config_js_1.isNixMode,
            startupStartedAt: opts.startupStartedAt,
            broadcast,
            tailscaleMode,
            resetOnExit: tailscaleConfig.resetOnExit ?? false,
            controlUiBasePath,
            logTailscale,
            gatewayPluginConfigAtStart,
            pluginRegistry,
            defaultWorkspaceDir,
            deps,
            startChannels,
            logHooks,
            logChannels,
            unavailableGatewayMethods,
        }));
        // Keep scheduled work inert until post-attach sidecars finish.
        const activated = (0, server_runtime_services_js_1.activateGatewayScheduledServices)({
            minimalTestGateway,
            cfgAtStart,
            cron: runtimeState.cronState.cron,
            logCron,
            log,
        });
        runtimeState.heartbeatRunner = activated.heartbeatRunner;
        runtimeState.configReloader = (0, server_reload_handlers_js_1.startManagedGatewayConfigReloader)({
            minimalTestGateway,
            initialConfig: cfgAtStart,
            initialInternalWriteHash: startupInternalWriteHash,
            watchPath: configSnapshot.path,
            readSnapshot: config_js_1.readConfigFileSnapshot,
            subscribeToWrites: config_js_1.registerConfigWriteListener,
            deps,
            broadcast,
            getState: () => ({
                hooksConfig: runtimeState.hooksConfig,
                hookClientIpConfig: runtimeState.hookClientIpConfig,
                heartbeatRunner: runtimeState.heartbeatRunner,
                cronState: runtimeState.cronState,
                channelHealthMonitor: runtimeState.channelHealthMonitor,
            }),
            setState: (nextState) => {
                runtimeState.hooksConfig = nextState.hooksConfig;
                runtimeState.hookClientIpConfig = nextState.hookClientIpConfig;
                runtimeState.heartbeatRunner = nextState.heartbeatRunner;
                runtimeState.cronState = nextState.cronState;
                deps.cron = runtimeState.cronState.cron;
                runtimeState.channelHealthMonitor = nextState.channelHealthMonitor;
            },
            startChannel,
            stopChannel,
            logHooks,
            logChannels,
            logCron,
            logReload,
            channelManager,
            activateRuntimeSecrets,
            resolveSharedGatewaySessionGenerationForConfig,
            sharedGatewaySessionGenerationState,
            clients,
        });
    }
    catch (err) {
        await closeOnStartupFailure();
        throw err;
    }
    const close = (0, server_close_js_1.createGatewayCloseHandler)({
        bonjourStop: runtimeState.bonjourStop,
        tailscaleCleanup: runtimeState.tailscaleCleanup,
        canvasHost,
        canvasHostServer,
        releasePluginRouteRegistry,
        stopChannel,
        pluginServices: runtimeState.pluginServices,
        cron: runtimeState.cronState.cron,
        heartbeatRunner: runtimeState.heartbeatRunner,
        updateCheckStop: runtimeState.stopGatewayUpdateCheck,
        stopTaskRegistryMaintenance: task_registry_maintenance_js_1.stopTaskRegistryMaintenance,
        nodePresenceTimers,
        broadcast,
        tickInterval: runtimeState.tickInterval,
        healthInterval: runtimeState.healthInterval,
        dedupeCleanup: runtimeState.dedupeCleanup,
        mediaCleanup: runtimeState.mediaCleanup,
        agentUnsub: runtimeState.agentUnsub,
        heartbeatUnsub: runtimeState.heartbeatUnsub,
        transcriptUnsub: runtimeState.transcriptUnsub,
        lifecycleUnsub: runtimeState.lifecycleUnsub,
        chatRunState,
        clients,
        configReloader: runtimeState.configReloader,
        wss,
        httpServer,
        httpServers,
    });
    return {
        close: async (opts) => {
            // Run gateway_stop plugin hook before shutdown
            await (0, hook_runner_global_js_1.runGlobalGatewayStopSafely)({
                event: { reason: opts?.reason ?? "gateway stopping" },
                ctx: { port },
                onError: (err) => log.warn(`gateway_stop hook failed: ${String(err)}`),
            });
            await runClosePrelude();
            await close(opts);
        },
    };
}
