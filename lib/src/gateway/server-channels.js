"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createChannelManager = createChannelManager;
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const approval_handler_bootstrap_js_1 = require("../infra/approval-handler-bootstrap.js");
const backoff_js_1 = require("../infra/backoff.js");
const channel_runtime_context_js_1 = require("../infra/channel-runtime-context.js");
const errors_js_1 = require("../infra/errors.js");
const target_resolver_js_1 = require("../infra/outbound/target-resolver.js");
const account_lookup_js_1 = require("../routing/account-lookup.js");
const session_key_js_1 = require("../routing/session-key.js");
const CHANNEL_RESTART_POLICY = {
    initialMs: 5000,
    maxMs: 5 * 60000,
    factor: 2,
    jitter: 0.1,
};
const MAX_RESTART_ATTEMPTS = 10;
const CHANNEL_STOP_ABORT_TIMEOUT_MS = 5000;
function createRuntimeStore() {
    return {
        aborts: new Map(),
        starting: new Map(),
        tasks: new Map(),
        runtimes: new Map(),
    };
}
function isAccountEnabled(account) {
    if (!account || typeof account !== "object") {
        return true;
    }
    const enabled = account.enabled;
    return enabled !== false;
}
function resolveDefaultRuntime(channelId) {
    const plugin = (0, index_js_1.getChannelPlugin)(channelId);
    return plugin?.status?.defaultRuntime ?? { accountId: session_key_js_1.DEFAULT_ACCOUNT_ID };
}
function cloneDefaultRuntime(channelId, accountId) {
    return { ...resolveDefaultRuntime(channelId), accountId };
}
async function waitForChannelStopGracefully(task, timeoutMs) {
    if (!task) {
        return true;
    }
    return await new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(false);
            }
        }, timeoutMs);
        timer.unref?.();
        const resolveSettled = () => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            resolve(true);
        };
        void task.then(resolveSettled, resolveSettled);
    });
}
function applyDescribedAccountFields(next, described) {
    if (!described) {
        next.configured ?? (next.configured = true);
        return next;
    }
    if (typeof described.configured === "boolean") {
        next.configured = described.configured;
    }
    else {
        next.configured ?? (next.configured = true);
    }
    if (described.mode !== undefined) {
        next.mode = described.mode;
    }
    return next;
}
// Channel docking: lifecycle hooks (`plugin.gateway`) flow through this manager.
function createChannelManager(opts) {
    const { loadConfig, channelLogs, channelRuntimeEnvs, channelRuntime, resolveChannelRuntime } = opts;
    const channelStores = new Map();
    // Tracks restart attempts per channel:account. Reset on successful start.
    const restartAttempts = new Map();
    // Tracks accounts that were manually stopped so we don't auto-restart them.
    const manuallyStopped = new Set();
    const restartKey = (channelId, accountId) => `${channelId}:${accountId}`;
    const resolveAccountHealthMonitorOverride = (channelConfig, accountId) => {
        if (!channelConfig?.accounts) {
            return undefined;
        }
        const direct = (0, account_lookup_js_1.resolveAccountEntry)(channelConfig.accounts, accountId);
        if (typeof direct?.healthMonitor?.enabled === "boolean") {
            return direct.healthMonitor.enabled;
        }
        const normalizedAccountId = (0, session_key_js_1.normalizeOptionalAccountId)(accountId);
        if (!normalizedAccountId) {
            return undefined;
        }
        const match = (0, account_lookup_js_1.resolveNormalizedAccountEntry)(channelConfig.accounts, normalizedAccountId, session_key_js_1.normalizeAccountId);
        if (typeof match?.healthMonitor?.enabled !== "boolean") {
            return undefined;
        }
        return match.healthMonitor.enabled;
    };
    const isHealthMonitorEnabled = (channelId, accountId) => {
        const cfg = loadConfig();
        const channelConfig = cfg.channels?.[channelId];
        const accountOverride = resolveAccountHealthMonitorOverride(channelConfig, accountId);
        const channelOverride = channelConfig?.healthMonitor?.enabled;
        if (typeof accountOverride === "boolean") {
            return accountOverride;
        }
        if (typeof channelOverride === "boolean") {
            return channelOverride;
        }
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        if (!plugin) {
            return true;
        }
        try {
            // Probe only: health-monitor config is read directly from raw channel config above.
            // This call exists solely to fail closed if resolver-side config loading is broken.
            plugin.config.resolveAccount(cfg, accountId);
        }
        catch (err) {
            channelLogs[channelId].warn?.(`[${channelId}:${accountId}] health-monitor: failed to resolve account; skipping monitor (${(0, errors_js_1.formatErrorMessage)(err)})`);
            return false;
        }
        return true;
    };
    const getStore = (channelId) => {
        const existing = channelStores.get(channelId);
        if (existing) {
            return existing;
        }
        const next = createRuntimeStore();
        channelStores.set(channelId, next);
        return next;
    };
    const getRuntime = (channelId, accountId) => {
        const store = getStore(channelId);
        return store.runtimes.get(accountId) ?? cloneDefaultRuntime(channelId, accountId);
    };
    const setRuntime = (channelId, accountId, patch) => {
        const store = getStore(channelId);
        const current = getRuntime(channelId, accountId);
        const next = { ...current, ...patch, accountId };
        store.runtimes.set(accountId, next);
        return next;
    };
    const getChannelRuntime = () => {
        return channelRuntime ?? resolveChannelRuntime?.();
    };
    const startChannelInternal = async (channelId, accountId, opts = {}) => {
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        const startAccount = plugin?.gateway?.startAccount;
        if (!startAccount) {
            return;
        }
        const { preserveRestartAttempts = false, preserveManualStop = false } = opts;
        const cfg = loadConfig();
        (0, target_resolver_js_1.resetDirectoryCache)({ channel: channelId, accountId });
        const store = getStore(channelId);
        const accountIds = accountId ? [accountId] : plugin.config.listAccountIds(cfg);
        if (accountIds.length === 0) {
            return;
        }
        await Promise.all(accountIds.map(async (id) => {
            if (store.tasks.has(id)) {
                return;
            }
            const existingStart = store.starting.get(id);
            if (existingStart) {
                await existingStart;
                return;
            }
            let resolveStart;
            const startGate = new Promise((resolve) => {
                resolveStart = resolve;
            });
            store.starting.set(id, startGate);
            // Reserve the account before the first await so overlapping start calls
            // cannot race into duplicate provider boots for the same account.
            const abort = new AbortController();
            store.aborts.set(id, abort);
            let handedOffTask = false;
            const log = channelLogs[channelId];
            let scopedChannelRuntime = null;
            let channelRuntimeForTask;
            let stopApprovalBootstrap = async () => { };
            const stopTaskScopedApprovalRuntime = async () => {
                const scopedRuntime = scopedChannelRuntime;
                scopedChannelRuntime = null;
                const stopBootstrap = stopApprovalBootstrap;
                stopApprovalBootstrap = async () => { };
                scopedRuntime?.dispose();
                await stopBootstrap();
            };
            const cleanupTaskScopedApprovalRuntime = async (label) => {
                try {
                    await stopTaskScopedApprovalRuntime();
                }
                catch (error) {
                    log.error?.(`[${id}] ${label}: ${(0, errors_js_1.formatErrorMessage)(error)}`);
                }
            };
            try {
                scopedChannelRuntime = (0, channel_runtime_context_js_1.createTaskScopedChannelRuntime)({
                    channelRuntime: getChannelRuntime(),
                });
                channelRuntimeForTask = scopedChannelRuntime.channelRuntime;
                const account = plugin.config.resolveAccount(cfg, id);
                const enabled = plugin.config.isEnabled
                    ? plugin.config.isEnabled(account, cfg)
                    : isAccountEnabled(account);
                if (!enabled) {
                    setRuntime(channelId, id, {
                        accountId: id,
                        enabled: false,
                        configured: true,
                        running: false,
                        restartPending: false,
                        lastError: plugin.config.disabledReason?.(account, cfg) ?? "disabled",
                    });
                    return;
                }
                let configured = true;
                if (plugin.config.isConfigured) {
                    configured = await plugin.config.isConfigured(account, cfg);
                }
                if (!configured) {
                    setRuntime(channelId, id, {
                        accountId: id,
                        enabled: true,
                        configured: false,
                        running: false,
                        restartPending: false,
                        lastError: plugin.config.unconfiguredReason?.(account, cfg) ?? "not configured",
                    });
                    return;
                }
                const rKey = restartKey(channelId, id);
                if (!preserveManualStop) {
                    manuallyStopped.delete(rKey);
                }
                if (abort.signal.aborted || manuallyStopped.has(rKey)) {
                    setRuntime(channelId, id, {
                        accountId: id,
                        running: false,
                        restartPending: false,
                        lastStopAt: Date.now(),
                    });
                    return;
                }
                if (!preserveRestartAttempts) {
                    restartAttempts.delete(rKey);
                }
                stopApprovalBootstrap = await (0, approval_handler_bootstrap_js_1.startChannelApprovalHandlerBootstrap)({
                    plugin,
                    cfg,
                    accountId: id,
                    channelRuntime: channelRuntimeForTask,
                    logger: log,
                });
                setRuntime(channelId, id, {
                    accountId: id,
                    enabled: true,
                    configured: true,
                    running: true,
                    restartPending: false,
                    lastStartAt: Date.now(),
                    lastError: null,
                    reconnectAttempts: preserveRestartAttempts ? (restartAttempts.get(rKey) ?? 0) : 0,
                });
                const task = Promise.resolve().then(() => startAccount({
                    cfg,
                    accountId: id,
                    account,
                    runtime: channelRuntimeEnvs[channelId],
                    abortSignal: abort.signal,
                    log,
                    getStatus: () => getRuntime(channelId, id),
                    setStatus: (next) => setRuntime(channelId, id, next),
                    ...(channelRuntimeForTask ? { channelRuntime: channelRuntimeForTask } : {}),
                }));
                const trackedPromise = task
                    .catch((err) => {
                    const message = (0, errors_js_1.formatErrorMessage)(err);
                    setRuntime(channelId, id, { accountId: id, lastError: message });
                    log.error?.(`[${id}] channel exited: ${message}`);
                })
                    .finally(async () => {
                    await cleanupTaskScopedApprovalRuntime("channel cleanup failed");
                    setRuntime(channelId, id, {
                        accountId: id,
                        running: false,
                        lastStopAt: Date.now(),
                    });
                })
                    .then(async () => {
                    if (manuallyStopped.has(rKey)) {
                        return;
                    }
                    const attempt = (restartAttempts.get(rKey) ?? 0) + 1;
                    restartAttempts.set(rKey, attempt);
                    if (attempt > MAX_RESTART_ATTEMPTS) {
                        setRuntime(channelId, id, {
                            accountId: id,
                            restartPending: false,
                            reconnectAttempts: attempt,
                        });
                        log.error?.(`[${id}] giving up after ${MAX_RESTART_ATTEMPTS} restart attempts`);
                        return;
                    }
                    const delayMs = (0, backoff_js_1.computeBackoff)(CHANNEL_RESTART_POLICY, attempt);
                    log.info?.(`[${id}] auto-restart attempt ${attempt}/${MAX_RESTART_ATTEMPTS} in ${Math.round(delayMs / 1000)}s`);
                    setRuntime(channelId, id, {
                        accountId: id,
                        restartPending: true,
                        reconnectAttempts: attempt,
                    });
                    try {
                        await (0, backoff_js_1.sleepWithAbort)(delayMs, abort.signal);
                        if (manuallyStopped.has(rKey)) {
                            return;
                        }
                        if (store.tasks.get(id) === trackedPromise) {
                            store.tasks.delete(id);
                        }
                        if (store.aborts.get(id) === abort) {
                            store.aborts.delete(id);
                        }
                        await startChannelInternal(channelId, id, {
                            preserveRestartAttempts: true,
                            preserveManualStop: true,
                        });
                    }
                    catch {
                        // abort or startup failure — next crash will retry
                    }
                })
                    .finally(() => {
                    if (store.tasks.get(id) === trackedPromise) {
                        store.tasks.delete(id);
                    }
                    if (store.aborts.get(id) === abort) {
                        store.aborts.delete(id);
                    }
                });
                handedOffTask = true;
                store.tasks.set(id, trackedPromise);
            }
            catch (error) {
                if (!handedOffTask) {
                    setRuntime(channelId, id, {
                        accountId: id,
                        running: false,
                        restartPending: false,
                        lastError: (0, errors_js_1.formatErrorMessage)(error),
                    });
                }
                throw error;
            }
            finally {
                resolveStart?.();
                if (store.starting.get(id) === startGate) {
                    store.starting.delete(id);
                }
                if (!handedOffTask) {
                    await cleanupTaskScopedApprovalRuntime("channel startup cleanup failed");
                }
                if (!handedOffTask && store.aborts.get(id) === abort) {
                    store.aborts.delete(id);
                }
            }
        }));
    };
    const startChannel = async (channelId, accountId) => {
        await startChannelInternal(channelId, accountId);
    };
    const stopChannel = async (channelId, accountId) => {
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        const store = getStore(channelId);
        // Fast path: nothing running and no explicit plugin shutdown hook to run.
        if (!plugin?.gateway?.stopAccount && store.aborts.size === 0 && store.tasks.size === 0) {
            return;
        }
        const cfg = loadConfig();
        const knownIds = new Set([
            ...store.aborts.keys(),
            ...store.starting.keys(),
            ...store.tasks.keys(),
            ...(plugin ? plugin.config.listAccountIds(cfg) : []),
        ]);
        if (accountId) {
            knownIds.clear();
            knownIds.add(accountId);
        }
        await Promise.all(Array.from(knownIds.values()).map(async (id) => {
            const abort = store.aborts.get(id);
            const task = store.tasks.get(id);
            if (!abort && !task && !plugin?.gateway?.stopAccount) {
                return;
            }
            manuallyStopped.add(restartKey(channelId, id));
            abort?.abort();
            const log = channelLogs[channelId];
            if (plugin?.gateway?.stopAccount) {
                const account = plugin.config.resolveAccount(cfg, id);
                await plugin.gateway.stopAccount({
                    cfg,
                    accountId: id,
                    account,
                    runtime: channelRuntimeEnvs[channelId],
                    abortSignal: abort?.signal ?? new AbortController().signal,
                    log: channelLogs[channelId],
                    getStatus: () => getRuntime(channelId, id),
                    setStatus: (next) => setRuntime(channelId, id, next),
                });
            }
            const stoppedCleanly = await waitForChannelStopGracefully(task, CHANNEL_STOP_ABORT_TIMEOUT_MS);
            if (!stoppedCleanly) {
                log.warn?.(`[${id}] channel stop exceeded ${CHANNEL_STOP_ABORT_TIMEOUT_MS}ms after abort; continuing shutdown`);
                setRuntime(channelId, id, {
                    accountId: id,
                    running: true,
                    restartPending: false,
                    lastError: `channel stop timed out after ${CHANNEL_STOP_ABORT_TIMEOUT_MS}ms`,
                });
                return;
            }
            store.aborts.delete(id);
            store.tasks.delete(id);
            setRuntime(channelId, id, {
                accountId: id,
                running: false,
                restartPending: false,
                lastStopAt: Date.now(),
            });
        }));
    };
    const startChannels = async () => {
        for (const plugin of (0, index_js_1.listChannelPlugins)()) {
            try {
                await startChannel(plugin.id);
            }
            catch (err) {
                channelLogs[plugin.id]?.error?.(`[${plugin.id}] channel startup failed: ${(0, errors_js_1.formatErrorMessage)(err)}`);
            }
        }
    };
    const markChannelLoggedOut = (channelId, cleared, accountId) => {
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        if (!plugin) {
            return;
        }
        const cfg = loadConfig();
        const resolvedId = accountId ??
            (0, helpers_js_1.resolveChannelDefaultAccountId)({
                plugin,
                cfg,
            });
        const current = getRuntime(channelId, resolvedId);
        const next = {
            accountId: resolvedId,
            running: false,
            restartPending: false,
            lastError: cleared ? "logged out" : current.lastError,
        };
        if (typeof current.connected === "boolean") {
            next.connected = false;
        }
        setRuntime(channelId, resolvedId, next);
    };
    const getRuntimeSnapshot = () => {
        const cfg = loadConfig();
        const channels = {};
        const channelAccounts = {};
        for (const plugin of (0, index_js_1.listChannelPlugins)()) {
            const store = getStore(plugin.id);
            const accountIds = plugin.config.listAccountIds(cfg);
            const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
                plugin,
                cfg,
                accountIds,
            });
            const accounts = {};
            for (const id of accountIds) {
                const account = plugin.config.resolveAccount(cfg, id);
                const enabled = plugin.config.isEnabled
                    ? plugin.config.isEnabled(account, cfg)
                    : isAccountEnabled(account);
                const described = plugin.config.describeAccount?.(account, cfg);
                const current = store.runtimes.get(id) ?? cloneDefaultRuntime(plugin.id, id);
                const next = { ...current, accountId: id };
                next.enabled = enabled;
                applyDescribedAccountFields(next, described);
                const configured = described?.configured;
                if (!next.running) {
                    if (!enabled) {
                        next.lastError ?? (next.lastError = plugin.config.disabledReason?.(account, cfg) ?? "disabled");
                    }
                    else if (configured === false) {
                        next.lastError ?? (next.lastError = plugin.config.unconfiguredReason?.(account, cfg) ?? "not configured");
                    }
                }
                accounts[id] = next;
            }
            const defaultAccount = accounts[defaultAccountId] ?? cloneDefaultRuntime(plugin.id, defaultAccountId);
            channels[plugin.id] = defaultAccount;
            channelAccounts[plugin.id] = accounts;
        }
        return { channels, channelAccounts };
    };
    const isManuallyStopped_ = (channelId, accountId) => {
        return manuallyStopped.has(restartKey(channelId, accountId));
    };
    const resetRestartAttempts_ = (channelId, accountId) => {
        restartAttempts.delete(restartKey(channelId, accountId));
    };
    return {
        getRuntimeSnapshot,
        startChannels,
        startChannel,
        stopChannel,
        markChannelLoggedOut,
        isManuallyStopped: isManuallyStopped_,
        resetRestartAttempts: resetRestartAttempts_,
        isHealthMonitorEnabled,
    };
}
