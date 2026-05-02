"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.startGatewaySidecars = startGatewaySidecars;
exports.startGatewayPostAttachRuntime = startGatewayPostAttachRuntime;
const manager_js_1 = require("../acp/control-plane/manager.js");
const session_identifiers_js_1 = require("../acp/runtime/session-identifiers.js");
const agent_paths_js_1 = require("../agents/agent-paths.js");
const defaults_js_1 = require("../agents/defaults.js");
const selection_js_1 = require("../agents/harness/selection.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const models_config_js_1 = require("../agents/models-config.js");
const model_js_1 = require("../agents/pi-embedded-runner/model.js");
const runtime_js_1 = require("../agents/pi-embedded-runner/runtime.js");
const session_dirs_js_1 = require("../agents/session-dirs.js");
const session_write_lock_js_1 = require("../agents/session-write-lock.js");
const subagent_registry_js_1 = require("../agents/subagent-registry.js");
const model_input_js_1 = require("../config/model-input.js");
const paths_js_1 = require("../config/paths.js");
const gmail_watcher_lifecycle_js_1 = require("../hooks/gmail-watcher-lifecycle.js");
const internal_hooks_js_1 = require("../hooks/internal-hooks.js");
const loader_js_1 = require("../hooks/loader.js");
const env_js_1 = require("../infra/env.js");
const update_startup_js_1 = require("../infra/update-startup.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const services_js_1 = require("../plugins/services.js");
const events_js_1 = require("./events.js");
const server_restart_sentinel_js_1 = require("./server-restart-sentinel.js");
const server_startup_log_js_1 = require("./server-startup-log.js");
const server_startup_memory_js_1 = require("./server-startup-memory.js");
const server_startup_unavailable_methods_js_1 = require("./server-startup-unavailable-methods.js");
const server_tailscale_js_1 = require("./server-tailscale.js");
const SESSION_LOCK_STALE_MS = 30 * 60 * 1000;
async function prewarmConfiguredPrimaryModel(params) {
    const explicitPrimary = (0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg.agents?.defaults?.model)?.trim();
    if (!explicitPrimary) {
        return;
    }
    const { provider, model } = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: params.cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    if ((0, model_selection_js_1.isCliProvider)(provider, params.cfg)) {
        return;
    }
    const runtime = (0, runtime_js_1.resolveEmbeddedAgentRuntime)();
    if (runtime !== "auto" && runtime !== "pi") {
        return;
    }
    if ((0, selection_js_1.selectAgentHarness)({ provider, modelId: model, config: params.cfg }).id !== "pi") {
        return;
    }
    const agentDir = (0, agent_paths_js_1.resolveOpenClawAgentDir)();
    try {
        await (0, models_config_js_1.ensureOpenClawModelsJson)(params.cfg, agentDir);
        const resolved = (0, model_js_1.resolveModel)(provider, model, agentDir, params.cfg, {
            skipProviderRuntimeHooks: true,
        });
        if (!resolved.model) {
            throw new Error(resolved.error ??
                `Unknown model: ${provider}/${model} (startup warmup only checks static model resolution)`);
        }
    }
    catch (err) {
        params.log.warn(`startup model warmup failed for ${provider}/${model}: ${String(err)}`);
    }
}
async function startGatewaySidecars(params) {
    try {
        const stateDir = (0, paths_js_1.resolveStateDir)(process.env);
        const sessionDirs = await (0, session_dirs_js_1.resolveAgentSessionDirs)(stateDir);
        for (const sessionsDir of sessionDirs) {
            await (0, session_write_lock_js_1.cleanStaleLockFiles)({
                sessionsDir,
                staleMs: SESSION_LOCK_STALE_MS,
                removeStale: true,
                log: { warn: (message) => params.log.warn(message) },
            });
        }
    }
    catch (err) {
        params.log.warn(`session lock cleanup failed on startup: ${String(err)}`);
    }
    await (0, gmail_watcher_lifecycle_js_1.startGmailWatcherWithLogs)({
        cfg: params.cfg,
        log: params.logHooks,
    });
    if (params.cfg.hooks?.gmail?.model) {
        const hooksModelRef = (0, model_selection_js_1.resolveHooksGmailModel)({
            cfg: params.cfg,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        });
        if (hooksModelRef) {
            const { provider: resolvedDefaultProvider, model: defaultModel } = (0, model_selection_js_1.resolveConfiguredModelRef)({
                cfg: params.cfg,
                defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
                defaultModel: defaults_js_1.DEFAULT_MODEL,
            });
            const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: params.cfg });
            const status = (0, model_selection_js_1.getModelRefStatus)({
                cfg: params.cfg,
                catalog,
                ref: hooksModelRef,
                defaultProvider: resolvedDefaultProvider,
                defaultModel,
            });
            if (!status.allowed) {
                params.logHooks.warn(`hooks.gmail.model "${status.key}" not in agents.defaults.models allowlist (will use primary instead)`);
            }
            if (!status.inCatalog) {
                params.logHooks.warn(`hooks.gmail.model "${status.key}" not in the model catalog (may fail at runtime)`);
            }
        }
    }
    try {
        (0, internal_hooks_js_1.setInternalHooksEnabled)(params.cfg.hooks?.internal?.enabled !== false);
        const loadedCount = await (0, loader_js_1.loadInternalHooks)(params.cfg, params.defaultWorkspaceDir);
        if (loadedCount > 0) {
            params.logHooks.info(`loaded ${loadedCount} internal hook handler${loadedCount > 1 ? "s" : ""}`);
        }
    }
    catch (err) {
        params.logHooks.error(`failed to load hooks: ${String(err)}`);
    }
    const skipChannels = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_CHANNELS) ||
        (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_PROVIDERS);
    if (!skipChannels) {
        try {
            await prewarmConfiguredPrimaryModel({
                cfg: params.cfg,
                log: params.log,
            });
            await params.startChannels();
        }
        catch (err) {
            params.logChannels.error(`channel startup failed: ${String(err)}`);
        }
    }
    else {
        params.logChannels.info("skipping channel start (OPENCLAW_SKIP_CHANNELS=1 or OPENCLAW_SKIP_PROVIDERS=1)");
    }
    if (params.cfg.hooks?.internal?.enabled !== false) {
        setTimeout(() => {
            const hookEvent = (0, internal_hooks_js_1.createInternalHookEvent)("gateway", "startup", "gateway:startup", {
                cfg: params.cfg,
                deps: params.deps,
                workspaceDir: params.defaultWorkspaceDir,
            });
            void (0, internal_hooks_js_1.triggerInternalHook)(hookEvent);
        }, 250);
    }
    let pluginServices = null;
    try {
        pluginServices = await (0, services_js_1.startPluginServices)({
            registry: params.pluginRegistry,
            config: params.cfg,
            workspaceDir: params.defaultWorkspaceDir,
        });
    }
    catch (err) {
        params.log.warn(`plugin services failed to start: ${String(err)}`);
    }
    if (params.cfg.acp?.enabled) {
        void (0, manager_js_1.getAcpSessionManager)()
            .reconcilePendingSessionIdentities({ cfg: params.cfg })
            .then((result) => {
            if (result.checked === 0) {
                return;
            }
            params.log.warn(`acp startup identity reconcile (renderer=${session_identifiers_js_1.ACP_SESSION_IDENTITY_RENDERER_VERSION}): checked=${result.checked} resolved=${result.resolved} failed=${result.failed}`);
        })
            .catch((err) => {
            params.log.warn(`acp startup identity reconcile failed: ${String(err)}`);
        });
    }
    void (0, server_startup_memory_js_1.startGatewayMemoryBackend)({ cfg: params.cfg, log: params.log }).catch((err) => {
        params.log.warn(`qmd memory startup initialization failed: ${String(err)}`);
    });
    if ((0, server_restart_sentinel_js_1.shouldWakeFromRestartSentinel)()) {
        setTimeout(() => {
            void (0, server_restart_sentinel_js_1.scheduleRestartSentinelWake)({ deps: params.deps });
        }, 750);
    }
    (0, subagent_registry_js_1.scheduleSubagentOrphanRecovery)();
    return { pluginServices };
}
const defaultGatewayPostAttachRuntimeDeps = {
    getGlobalHookRunner: hook_runner_global_js_1.getGlobalHookRunner,
    logGatewayStartup: server_startup_log_js_1.logGatewayStartup,
    scheduleGatewayUpdateCheck: update_startup_js_1.scheduleGatewayUpdateCheck,
    startGatewaySidecars,
    startGatewayTailscaleExposure: server_tailscale_js_1.startGatewayTailscaleExposure,
};
async function startGatewayPostAttachRuntime(params, runtimeDeps = defaultGatewayPostAttachRuntimeDeps) {
    runtimeDeps.logGatewayStartup({
        cfg: params.cfgAtStart,
        bindHost: params.bindHost,
        bindHosts: params.bindHosts,
        port: params.port,
        tlsEnabled: params.tlsEnabled,
        loadedPluginIds: params.pluginRegistry.plugins
            .filter((plugin) => plugin.status === "loaded")
            .map((plugin) => plugin.id),
        log: params.log,
        isNixMode: params.isNixMode,
        startupStartedAt: params.startupStartedAt,
    });
    const stopGatewayUpdateCheck = params.minimalTestGateway
        ? () => { }
        : runtimeDeps.scheduleGatewayUpdateCheck({
            cfg: params.cfgAtStart,
            log: params.log,
            isNixMode: params.isNixMode,
            onUpdateAvailableChange: (updateAvailable) => {
                const payload = { updateAvailable };
                params.broadcast(events_js_1.GATEWAY_EVENT_UPDATE_AVAILABLE, payload, { dropIfSlow: true });
            },
        });
    const tailscaleCleanup = params.minimalTestGateway
        ? null
        : await runtimeDeps.startGatewayTailscaleExposure({
            tailscaleMode: params.tailscaleMode,
            resetOnExit: params.resetOnExit,
            port: params.port,
            controlUiBasePath: params.controlUiBasePath,
            logTailscale: params.logTailscale,
        });
    let pluginServices = null;
    if (!params.minimalTestGateway) {
        params.log.info("starting channels and sidecars...");
        ({ pluginServices } = await runtimeDeps.startGatewaySidecars({
            cfg: params.gatewayPluginConfigAtStart,
            pluginRegistry: params.pluginRegistry,
            defaultWorkspaceDir: params.defaultWorkspaceDir,
            deps: params.deps,
            startChannels: params.startChannels,
            log: params.log,
            logHooks: params.logHooks,
            logChannels: params.logChannels,
        }));
        for (const method of server_startup_unavailable_methods_js_1.STARTUP_UNAVAILABLE_GATEWAY_METHODS) {
            params.unavailableGatewayMethods.delete(method);
        }
    }
    if (!params.minimalTestGateway) {
        const hookRunner = runtimeDeps.getGlobalHookRunner();
        if (hookRunner?.hasHooks("gateway_start")) {
            void hookRunner.runGatewayStart({ port: params.port }, { port: params.port }).catch((err) => {
                params.log.warn(`gateway_start hook failed: ${String(err)}`);
            });
        }
    }
    return { stopGatewayUpdateCheck, tailscaleCleanup, pluginServices };
}
exports.__testing = {
    prewarmConfiguredPrimaryModel,
};
