"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createGatewayReloadHandlers = createGatewayReloadHandlers;
exports.startManagedGatewayConfigReloader = startManagedGatewayConfigReloader;
const runs_js_1 = require("../agents/pi-embedded-runner/runs.js");
const dispatcher_registry_js_1 = require("../auto-reply/reply/dispatcher-registry.js");
const agent_limits_js_1 = require("../config/agent-limits.js");
const commands_flags_js_1 = require("../config/commands.flags.js");
const gmail_watcher_lifecycle_js_1 = require("../hooks/gmail-watcher-lifecycle.js");
const gmail_watcher_js_1 = require("../hooks/gmail-watcher.js");
const env_js_1 = require("../infra/env.js");
const target_resolver_js_1 = require("../infra/outbound/target-resolver.js");
const restart_js_1 = require("../infra/restart.js");
const command_queue_js_1 = require("../process/command-queue.js");
const runtime_js_1 = require("../secrets/runtime.js");
const task_registry_maintenance_js_1 = require("../tasks/task-registry.maintenance.js");
const config_reload_js_1 = require("./config-reload.js");
const hooks_js_1 = require("./hooks.js");
const server_cron_js_1 = require("./server-cron.js");
const server_runtime_services_js_1 = require("./server-runtime-services.js");
const server_shared_auth_generation_js_1 = require("./server-shared-auth-generation.js");
const hooks_js_2 = require("./server/hooks.js");
function createGatewayReloadHandlers(params) {
    const applyHotReload = async (plan, nextConfig) => {
        (0, restart_js_1.setGatewaySigusr1RestartPolicy)({ allowExternal: (0, commands_flags_js_1.isRestartEnabled)(nextConfig) });
        const state = params.getState();
        const nextState = { ...state };
        if (plan.reloadHooks) {
            try {
                nextState.hooksConfig = (0, hooks_js_1.resolveHooksConfig)(nextConfig);
            }
            catch (err) {
                params.logHooks.warn(`hooks config reload failed: ${String(err)}`);
            }
        }
        nextState.hookClientIpConfig = (0, hooks_js_2.resolveHookClientIpConfig)(nextConfig);
        if (plan.restartHeartbeat) {
            nextState.heartbeatRunner.updateConfig(nextConfig);
        }
        (0, target_resolver_js_1.resetDirectoryCache)();
        if (plan.restartCron) {
            state.cronState.cron.stop();
            nextState.cronState = (0, server_cron_js_1.buildGatewayCronService)({
                cfg: nextConfig,
                deps: params.deps,
                broadcast: params.broadcast,
            });
            (0, server_runtime_services_js_1.startGatewayCronWithLogging)({
                cron: nextState.cronState.cron,
                logCron: params.logCron,
            });
        }
        if (plan.restartHealthMonitor) {
            state.channelHealthMonitor?.stop();
            nextState.channelHealthMonitor = params.createHealthMonitor(nextConfig);
        }
        if (plan.restartGmailWatcher) {
            await (0, gmail_watcher_js_1.stopGmailWatcher)().catch((err) => {
                params.logHooks.warn(`gmail watcher stop failed during reload: ${String(err)}`);
            });
            await (0, gmail_watcher_lifecycle_js_1.startGmailWatcherWithLogs)({
                cfg: nextConfig,
                log: params.logHooks,
                onSkipped: () => params.logHooks.info("skipping gmail watcher restart (OPENCLAW_SKIP_GMAIL_WATCHER=1)"),
            });
        }
        if (plan.restartChannels.size > 0) {
            if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_CHANNELS) ||
                (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_SKIP_PROVIDERS)) {
                params.logChannels.info("skipping channel reload (OPENCLAW_SKIP_CHANNELS=1 or OPENCLAW_SKIP_PROVIDERS=1)");
            }
            else {
                const restartChannel = async (name) => {
                    params.logChannels.info(`restarting ${name} channel`);
                    await params.stopChannel(name);
                    await params.startChannel(name);
                };
                for (const channel of plan.restartChannels) {
                    await restartChannel(channel);
                }
            }
        }
        (0, command_queue_js_1.setCommandLaneConcurrency)("cron" /* CommandLane.Cron */, nextConfig.cron?.maxConcurrentRuns ?? 1);
        (0, command_queue_js_1.setCommandLaneConcurrency)("main" /* CommandLane.Main */, (0, agent_limits_js_1.resolveAgentMaxConcurrent)(nextConfig));
        (0, command_queue_js_1.setCommandLaneConcurrency)("subagent" /* CommandLane.Subagent */, (0, agent_limits_js_1.resolveSubagentMaxConcurrent)(nextConfig));
        if (plan.hotReasons.length > 0) {
            params.logReload.info(`config hot reload applied (${plan.hotReasons.join(", ")})`);
        }
        else if (plan.noopPaths.length > 0) {
            params.logReload.info(`config change applied (dynamic reads: ${plan.noopPaths.join(", ")})`);
        }
        params.setState(nextState);
    };
    let restartPending = false;
    const requestGatewayRestart = (plan, nextConfig) => {
        (0, restart_js_1.setGatewaySigusr1RestartPolicy)({ allowExternal: (0, commands_flags_js_1.isRestartEnabled)(nextConfig) });
        const reasons = plan.restartReasons.length
            ? plan.restartReasons.join(", ")
            : plan.changedPaths.join(", ");
        if (process.listenerCount("SIGUSR1") === 0) {
            params.logReload.warn("no SIGUSR1 listener found; restart skipped");
            return false;
        }
        const getActiveCounts = () => {
            const queueSize = (0, command_queue_js_1.getTotalQueueSize)();
            const pendingReplies = (0, dispatcher_registry_js_1.getTotalPendingReplies)();
            const embeddedRuns = (0, runs_js_1.getActiveEmbeddedRunCount)();
            const activeTasks = (0, task_registry_maintenance_js_1.getInspectableTaskRegistrySummary)().active;
            return {
                queueSize,
                pendingReplies,
                embeddedRuns,
                activeTasks,
                totalActive: queueSize + pendingReplies + embeddedRuns + activeTasks,
            };
        };
        const formatActiveDetails = (counts) => {
            const details = [];
            if (counts.queueSize > 0) {
                details.push(`${counts.queueSize} operation(s)`);
            }
            if (counts.pendingReplies > 0) {
                details.push(`${counts.pendingReplies} reply(ies)`);
            }
            if (counts.embeddedRuns > 0) {
                details.push(`${counts.embeddedRuns} embedded run(s)`);
            }
            if (counts.activeTasks > 0) {
                details.push(`${counts.activeTasks} task run(s)`);
            }
            return details;
        };
        const active = getActiveCounts();
        if (active.totalActive > 0) {
            // Avoid spinning up duplicate polling loops from repeated config changes.
            if (restartPending) {
                params.logReload.info(`config change requires gateway restart (${reasons}) — already waiting for operations to complete`);
                return true;
            }
            restartPending = true;
            const initialDetails = formatActiveDetails(active);
            params.logReload.warn(`config change requires gateway restart (${reasons}) — deferring until ${initialDetails.join(", ")} complete`);
            (0, restart_js_1.deferGatewayRestartUntilIdle)({
                getPendingCount: () => getActiveCounts().totalActive,
                maxWaitMs: nextConfig.gateway?.reload?.deferralTimeoutMs,
                hooks: {
                    onReady: () => {
                        restartPending = false;
                        params.logReload.info("all operations and replies completed; restarting gateway now");
                    },
                    onTimeout: (_pending, elapsedMs) => {
                        const remaining = formatActiveDetails(getActiveCounts());
                        restartPending = false;
                        params.logReload.warn(`restart timeout after ${elapsedMs}ms with ${remaining.join(", ")} still active; restarting anyway`);
                    },
                    onCheckError: (err) => {
                        restartPending = false;
                        params.logReload.warn(`restart deferral check failed (${String(err)}); restarting gateway now`);
                    },
                },
            });
            return true;
        }
        else {
            // No active operations or pending replies, restart immediately
            params.logReload.warn(`config change requires gateway restart (${reasons})`);
            const emitted = (0, restart_js_1.emitGatewayRestart)();
            if (!emitted) {
                params.logReload.info("gateway restart already scheduled; skipping duplicate signal");
            }
            return true;
        }
    };
    return { applyHotReload, requestGatewayRestart };
}
function startManagedGatewayConfigReloader(params) {
    if (params.minimalTestGateway) {
        return { stop: async () => { } };
    }
    const { applyHotReload, requestGatewayRestart } = createGatewayReloadHandlers({
        deps: params.deps,
        broadcast: params.broadcast,
        getState: params.getState,
        setState: params.setState,
        startChannel: params.startChannel,
        stopChannel: params.stopChannel,
        logHooks: params.logHooks,
        logChannels: params.logChannels,
        logCron: params.logCron,
        logReload: params.logReload,
        createHealthMonitor: (config) => (0, server_runtime_services_js_1.startGatewayChannelHealthMonitor)({
            cfg: config,
            channelManager: params.channelManager,
        }),
    });
    return (0, config_reload_js_1.startGatewayConfigReloader)({
        initialConfig: params.initialConfig,
        initialInternalWriteHash: params.initialInternalWriteHash,
        readSnapshot: params.readSnapshot,
        subscribeToWrites: params.subscribeToWrites,
        onHotReload: async (plan, nextConfig) => {
            const previousSharedGatewaySessionGeneration = params.sharedGatewaySessionGenerationState.current;
            const previousSnapshot = (0, runtime_js_1.getActiveSecretsRuntimeSnapshot)();
            const prepared = await params.activateRuntimeSecrets(nextConfig, {
                reason: "reload",
                activate: true,
            });
            const nextSharedGatewaySessionGeneration = params.resolveSharedGatewaySessionGenerationForConfig(prepared.config);
            params.sharedGatewaySessionGenerationState.current = nextSharedGatewaySessionGeneration;
            const sharedGatewaySessionGenerationChanged = previousSharedGatewaySessionGeneration !== nextSharedGatewaySessionGeneration;
            if (sharedGatewaySessionGenerationChanged) {
                (0, server_shared_auth_generation_js_1.disconnectStaleSharedGatewayAuthClients)({
                    clients: params.clients,
                    expectedGeneration: nextSharedGatewaySessionGeneration,
                });
            }
            try {
                await applyHotReload(plan, prepared.config);
            }
            catch (err) {
                if (previousSnapshot) {
                    (0, runtime_js_1.activateSecretsRuntimeSnapshot)(previousSnapshot);
                }
                else {
                    (0, runtime_js_1.clearSecretsRuntimeSnapshot)();
                }
                params.sharedGatewaySessionGenerationState.current = previousSharedGatewaySessionGeneration;
                if (sharedGatewaySessionGenerationChanged) {
                    (0, server_shared_auth_generation_js_1.disconnectStaleSharedGatewayAuthClients)({
                        clients: params.clients,
                        expectedGeneration: previousSharedGatewaySessionGeneration,
                    });
                }
                throw err;
            }
            (0, server_shared_auth_generation_js_1.setCurrentSharedGatewaySessionGeneration)(params.sharedGatewaySessionGenerationState, nextSharedGatewaySessionGeneration);
        },
        onRestart: async (plan, nextConfig) => {
            const previousRequiredSharedGatewaySessionGeneration = params.sharedGatewaySessionGenerationState.required;
            const previousSharedGatewaySessionGeneration = params.sharedGatewaySessionGenerationState.current;
            try {
                const prepared = await params.activateRuntimeSecrets(nextConfig, {
                    reason: "restart-check",
                    activate: false,
                });
                const nextSharedGatewaySessionGeneration = params.resolveSharedGatewaySessionGenerationForConfig(prepared.config);
                const restartQueued = requestGatewayRestart(plan, nextConfig);
                if (!restartQueued) {
                    if (previousSharedGatewaySessionGeneration !== nextSharedGatewaySessionGeneration) {
                        (0, runtime_js_1.activateSecretsRuntimeSnapshot)(prepared);
                        (0, server_shared_auth_generation_js_1.setCurrentSharedGatewaySessionGeneration)(params.sharedGatewaySessionGenerationState, nextSharedGatewaySessionGeneration);
                        params.sharedGatewaySessionGenerationState.required = null;
                        (0, server_shared_auth_generation_js_1.disconnectStaleSharedGatewayAuthClients)({
                            clients: params.clients,
                            expectedGeneration: nextSharedGatewaySessionGeneration,
                        });
                    }
                    else {
                        params.sharedGatewaySessionGenerationState.required = null;
                    }
                    return;
                }
                if (previousSharedGatewaySessionGeneration !== nextSharedGatewaySessionGeneration) {
                    params.sharedGatewaySessionGenerationState.required = nextSharedGatewaySessionGeneration;
                    (0, server_shared_auth_generation_js_1.disconnectStaleSharedGatewayAuthClients)({
                        clients: params.clients,
                        expectedGeneration: nextSharedGatewaySessionGeneration,
                    });
                }
                else {
                    params.sharedGatewaySessionGenerationState.required = null;
                }
            }
            catch (error) {
                params.sharedGatewaySessionGenerationState.required =
                    previousRequiredSharedGatewaySessionGeneration;
                throw error;
            }
        },
        log: {
            info: (msg) => params.logReload.info(msg),
            warn: (msg) => params.logReload.warn(msg),
            error: (msg) => params.logReload.error(msg),
        },
        watchPath: params.watchPath,
    });
}
