"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatHealthChannelLines = void 0;
exports.getHealthSnapshot = getHealthSnapshot;
exports.healthCommand = healthCommand;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const read_only_account_inspect_js_1 = require("../channels/read-only-account-inspect.js");
const progress_js_1 = require("../cli/progress.js");
const paths_js_1 = require("../config/sessions/paths.js");
const call_js_1 = require("../gateway/call.js");
const globals_js_1 = require("../globals.js");
const env_js_1 = require("../infra/env.js");
const errors_js_1 = require("../infra/errors.js");
const heartbeat_summary_js_1 = require("../infra/heartbeat-summary.js");
const bindings_js_1 = require("../routing/bindings.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const health_style_js_1 = require("../terminal/health-style.js");
const theme_js_1 = require("../terminal/theme.js");
const health_format_js_1 = require("./health-format.js");
const status_gateway_connection_js_1 = require("./status.gateway-connection.js");
var health_format_js_2 = require("./health-format.js");
Object.defineProperty(exports, "formatHealthChannelLines", { enumerable: true, get: function () { return health_format_js_2.formatHealthChannelLines; } });
const DEFAULT_TIMEOUT_MS = 10000;
const debugHealth = (...args) => {
    if ((0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_DEBUG_HEALTH)) {
        console.warn("[health:debug]", ...args);
    }
};
const formatDurationParts = (ms) => {
    if (!Number.isFinite(ms)) {
        return "unknown";
    }
    if (ms < 1000) {
        return `${Math.max(0, Math.round(ms))}ms`;
    }
    const units = [
        { label: "w", size: 7 * 24 * 60 * 60 * 1000 },
        { label: "d", size: 24 * 60 * 60 * 1000 },
        { label: "h", size: 60 * 60 * 1000 },
        { label: "m", size: 60 * 1000 },
        { label: "s", size: 1000 },
    ];
    let remaining = Math.max(0, Math.floor(ms));
    const parts = [];
    for (const unit of units) {
        const value = Math.floor(remaining / unit.size);
        if (value > 0) {
            parts.push(`${value}${unit.label}`);
            remaining -= value * unit.size;
        }
    }
    if (parts.length === 0) {
        return "0s";
    }
    return parts.join(" ");
};
const resolveHeartbeatSummary = (cfg, agentId) => (0, heartbeat_summary_js_1.resolveHeartbeatSummaryForAgent)(cfg, agentId);
const resolveAgentOrder = (cfg) => {
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const entries = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
    const seen = new Set();
    const ordered = [];
    for (const entry of entries) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        if (typeof entry.id !== "string" || !entry.id.trim()) {
            continue;
        }
        const id = (0, session_key_js_1.normalizeAgentId)(entry.id);
        if (!id || seen.has(id)) {
            continue;
        }
        seen.add(id);
        ordered.push({ id, name: typeof entry.name === "string" ? entry.name : undefined });
    }
    if (!seen.has(defaultAgentId)) {
        ordered.unshift({ id: defaultAgentId });
    }
    if (ordered.length === 0) {
        ordered.push({ id: defaultAgentId });
    }
    return { defaultAgentId, ordered };
};
const buildSessionSummary = async (storePath) => {
    const { loadSessionStore } = await Promise.resolve().then(() => __importStar(require("../config/sessions/store.js")));
    const store = loadSessionStore(storePath);
    const sessions = Object.entries(store)
        .filter(([key]) => key !== "global" && key !== "unknown")
        .map(([key, entry]) => ({ key, updatedAt: entry?.updatedAt ?? 0 }))
        .toSorted((a, b) => b.updatedAt - a.updatedAt);
    const recent = sessions.slice(0, 5).map((s) => ({
        key: s.key,
        updatedAt: s.updatedAt || null,
        age: s.updatedAt ? Date.now() - s.updatedAt : null,
    }));
    return {
        path: storePath,
        count: sessions.length,
        recent,
    };
};
async function inspectHealthAccount(plugin, cfg, accountId) {
    return (plugin.config.inspectAccount?.(cfg, accountId) ??
        (await (0, read_only_account_inspect_js_1.inspectReadOnlyChannelAccount)({
            channelId: plugin.id,
            cfg,
            accountId,
        })));
}
function readBooleanField(value, key) {
    const record = (0, record_coerce_js_1.asNullableRecord)(value);
    if (!record) {
        return undefined;
    }
    return typeof record[key] === "boolean" ? record[key] : undefined;
}
async function resolveHealthAccountContext(params) {
    const diagnostics = [];
    let account;
    try {
        account = params.plugin.config.resolveAccount(params.cfg, params.accountId);
    }
    catch (error) {
        diagnostics.push(`${params.plugin.id}:${params.accountId}: failed to resolve account (${(0, errors_js_1.formatErrorMessage)(error)}).`);
        account = await inspectHealthAccount(params.plugin, params.cfg, params.accountId);
    }
    if (!account) {
        return {
            account: {},
            enabled: false,
            configured: false,
            diagnostics,
        };
    }
    const enabledFallback = readBooleanField(account, "enabled") ?? true;
    let enabled = enabledFallback;
    if (params.plugin.config.isEnabled) {
        try {
            enabled = params.plugin.config.isEnabled(account, params.cfg);
        }
        catch (error) {
            enabled = enabledFallback;
            diagnostics.push(`${params.plugin.id}:${params.accountId}: failed to evaluate enabled state (${(0, errors_js_1.formatErrorMessage)(error)}).`);
        }
    }
    const configuredFallback = readBooleanField(account, "configured") ?? true;
    let configured = configuredFallback;
    if (params.plugin.config.isConfigured) {
        try {
            configured = await params.plugin.config.isConfigured(account, params.cfg);
        }
        catch (error) {
            configured = configuredFallback;
            diagnostics.push(`${params.plugin.id}:${params.accountId}: failed to evaluate configured state (${(0, errors_js_1.formatErrorMessage)(error)}).`);
        }
    }
    return { account, enabled, configured, diagnostics };
}
async function getHealthSnapshot(params) {
    const timeoutMs = params?.timeoutMs;
    const { loadConfig } = await Promise.resolve().then(() => __importStar(require("../config/config.js")));
    const cfg = loadConfig();
    const { defaultAgentId, ordered } = resolveAgentOrder(cfg);
    const channelBindings = (0, bindings_js_1.buildChannelAccountBindings)(cfg);
    const sessionCache = new Map();
    const agents = [];
    for (const entry of ordered) {
        const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId: entry.id });
        const sessions = sessionCache.get(storePath) ?? (await buildSessionSummary(storePath));
        sessionCache.set(storePath, sessions);
        agents.push({
            agentId: entry.id,
            name: entry.name,
            isDefault: entry.id === defaultAgentId,
            heartbeat: resolveHeartbeatSummary(cfg, entry.id),
            sessions,
        });
    }
    const defaultAgent = agents.find((agent) => agent.isDefault) ?? agents[0];
    const heartbeatSeconds = defaultAgent?.heartbeat.everyMs
        ? Math.round(defaultAgent.heartbeat.everyMs / 1000)
        : 0;
    const sessions = defaultAgent?.sessions ??
        (await buildSessionSummary((0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId: defaultAgentId })));
    const start = Date.now();
    const cappedTimeout = timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : Math.max(50, timeoutMs);
    const doProbe = params?.probe !== false;
    const channels = {};
    const channelOrder = (0, index_js_1.listChannelPlugins)().map((plugin) => plugin.id);
    const channelLabels = {};
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        channelLabels[plugin.id] = plugin.meta.label ?? plugin.id;
        const accountIds = plugin.config.listAccountIds(cfg);
        const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
            plugin,
            cfg,
            accountIds,
        });
        const boundAccounts = channelBindings.get(plugin.id)?.get(defaultAgentId) ?? [];
        const preferredAccountId = (0, bindings_js_1.resolvePreferredAccountId)({
            accountIds,
            defaultAccountId,
            boundAccounts,
        });
        const boundAccountIdsAll = Array.from(new Set(Array.from(channelBindings.get(plugin.id)?.values() ?? []).flatMap((ids) => ids)));
        const accountIdsToProbe = Array.from(new Set([preferredAccountId, defaultAccountId, ...accountIds, ...boundAccountIdsAll].filter((value) => value && value.trim())));
        debugHealth("channel", {
            id: plugin.id,
            accountIds,
            defaultAccountId,
            boundAccounts,
            preferredAccountId,
            accountIdsToProbe,
        });
        const accountSummaries = {};
        for (const accountId of accountIdsToProbe) {
            const { account, enabled, configured, diagnostics } = await resolveHealthAccountContext({
                plugin,
                cfg,
                accountId,
            });
            if (diagnostics.length > 0) {
                debugHealth("account.diagnostics", { channel: plugin.id, accountId, diagnostics });
            }
            let probe;
            let lastProbeAt = null;
            if (enabled && configured && doProbe && plugin.status?.probeAccount) {
                try {
                    probe = await plugin.status.probeAccount({
                        account,
                        timeoutMs: cappedTimeout,
                        cfg,
                    });
                    lastProbeAt = Date.now();
                }
                catch (err) {
                    probe = { ok: false, error: (0, errors_js_1.formatErrorMessage)(err) };
                    lastProbeAt = Date.now();
                }
            }
            const probeRecord = probe && typeof probe === "object" ? probe : null;
            const bot = probeRecord && typeof probeRecord.bot === "object"
                ? probeRecord.bot
                : null;
            if (bot?.username) {
                debugHealth("probe.bot", { channel: plugin.id, accountId, username: bot.username });
            }
            const snapshot = {
                accountId,
                enabled,
                configured,
            };
            if (probe !== undefined) {
                snapshot.probe = probe;
            }
            if (lastProbeAt) {
                snapshot.lastProbeAt = lastProbeAt;
            }
            const summary = plugin.status?.buildChannelSummary
                ? await plugin.status.buildChannelSummary({
                    account,
                    cfg,
                    defaultAccountId: accountId,
                    snapshot,
                })
                : undefined;
            const record = summary && typeof summary === "object"
                ? summary
                : {
                    accountId,
                    configured,
                    probe,
                    lastProbeAt,
                };
            if (record.configured === undefined) {
                record.configured = configured;
            }
            if (record.lastProbeAt === undefined && lastProbeAt) {
                record.lastProbeAt = lastProbeAt;
            }
            record.accountId = accountId;
            accountSummaries[accountId] = record;
        }
        const defaultSummary = accountSummaries[preferredAccountId] ??
            accountSummaries[defaultAccountId] ??
            accountSummaries[accountIdsToProbe[0] ?? preferredAccountId];
        const fallbackSummary = defaultSummary ?? accountSummaries[Object.keys(accountSummaries)[0]];
        if (fallbackSummary) {
            channels[plugin.id] = {
                ...fallbackSummary,
                accounts: accountSummaries,
            };
        }
    }
    const summary = {
        ok: true,
        ts: Date.now(),
        durationMs: Date.now() - start,
        channels,
        channelOrder,
        channelLabels,
        heartbeatSeconds,
        defaultAgentId,
        agents,
        sessions: {
            path: sessions.path,
            count: sessions.count,
            recent: sessions.recent,
        },
    };
    return summary;
}
async function healthCommand(opts, runtime) {
    const cfg = opts.config ?? (await readBestEffortHealthConfig());
    // Always query the running gateway; do not open a direct Baileys socket here.
    const summary = await (0, progress_js_1.withProgress)({
        label: "Checking gateway health…",
        indeterminate: true,
        enabled: opts.json !== true,
    }, async () => await (0, call_js_1.callGateway)({
        method: "health",
        params: opts.verbose ? { probe: true } : undefined,
        timeoutMs: opts.timeoutMs,
        config: cfg,
    }));
    // Gateway reachability defines success; channel issues are reported but not fatal here.
    const fatal = false;
    if (opts.json) {
        (0, runtime_js_1.writeRuntimeJson)(runtime, summary);
    }
    else {
        const debugEnabled = (0, env_js_1.isTruthyEnvValue)(process.env.OPENCLAW_DEBUG_HEALTH);
        const rich = (0, theme_js_1.isRich)();
        if (opts.verbose) {
            const details = (0, call_js_1.buildGatewayConnectionDetails)({ config: cfg });
            (0, status_gateway_connection_js_1.logGatewayConnectionDetails)({
                runtime,
                info: globals_js_1.info,
                message: details.message,
            });
        }
        const localAgents = resolveAgentOrder(cfg);
        const defaultAgentId = summary.defaultAgentId ?? localAgents.defaultAgentId;
        const agents = Array.isArray(summary.agents) ? summary.agents : [];
        const fallbackAgents = [];
        for (const entry of localAgents.ordered) {
            const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId: entry.id });
            fallbackAgents.push({
                agentId: entry.id,
                name: entry.name,
                isDefault: entry.id === localAgents.defaultAgentId,
                heartbeat: resolveHeartbeatSummary(cfg, entry.id),
                sessions: await buildSessionSummary(storePath),
            });
        }
        const resolvedAgents = agents.length > 0 ? agents : fallbackAgents;
        const displayAgents = opts.verbose
            ? resolvedAgents
            : resolvedAgents.filter((agent) => agent.agentId === defaultAgentId);
        const channelBindings = (0, bindings_js_1.buildChannelAccountBindings)(cfg);
        if (debugEnabled) {
            runtime.log((0, globals_js_1.info)("[debug] local channel accounts"));
            for (const plugin of (0, index_js_1.listChannelPlugins)()) {
                const accountIds = plugin.config.listAccountIds(cfg);
                const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
                    plugin,
                    cfg,
                    accountIds,
                });
                runtime.log(`  ${plugin.id}: accounts=${accountIds.join(", ") || "(none)"} default=${defaultAccountId}`);
                for (const accountId of accountIds) {
                    const { account, configured, diagnostics } = await resolveHealthAccountContext({
                        plugin,
                        cfg,
                        accountId,
                    });
                    const record = (0, record_coerce_js_1.asNullableRecord)(account);
                    const tokenSource = record && typeof record.tokenSource === "string" ? record.tokenSource : undefined;
                    runtime.log(`    - ${accountId}: configured=${configured}${tokenSource ? ` tokenSource=${tokenSource}` : ""}`);
                    for (const diagnostic of diagnostics) {
                        runtime.log(`      ! ${diagnostic}`);
                    }
                }
            }
            runtime.log((0, globals_js_1.info)("[debug] bindings map"));
            for (const [channelId, byAgent] of channelBindings.entries()) {
                const entries = Array.from(byAgent.entries()).map(([agentId, ids]) => `${agentId}=[${ids.join(", ")}]`);
                runtime.log(`  ${channelId}: ${entries.join(" ")}`);
            }
            runtime.log((0, globals_js_1.info)("[debug] gateway channel probes"));
            for (const [channelId, channelSummary] of Object.entries(summary.channels ?? {})) {
                const accounts = channelSummary.accounts ?? {};
                const probes = Object.entries(accounts).map(([accountId, accountSummary]) => {
                    const probe = (0, record_coerce_js_1.asNullableRecord)(accountSummary.probe);
                    const bot = probe ? (0, record_coerce_js_1.asNullableRecord)(probe.bot) : null;
                    const username = bot && typeof bot.username === "string" ? bot.username : null;
                    return `${accountId}=${username ?? "(no bot)"}`;
                });
                runtime.log(`  ${channelId}: ${probes.join(", ") || "(none)"}`);
            }
        }
        const channelAccountFallbacks = Object.fromEntries((0, index_js_1.listChannelPlugins)().map((plugin) => {
            const accountIds = plugin.config.listAccountIds(cfg);
            const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
                plugin,
                cfg,
                accountIds,
            });
            const preferred = (0, bindings_js_1.resolvePreferredAccountId)({
                accountIds,
                defaultAccountId,
                boundAccounts: channelBindings.get(plugin.id)?.get(defaultAgentId) ?? [],
            });
            return [plugin.id, [preferred]];
        }));
        const accountIdsByChannel = (() => {
            const entries = displayAgents.length > 0 ? displayAgents : resolvedAgents;
            const byChannel = {};
            for (const [channelId, byAgent] of channelBindings.entries()) {
                const accountIds = [];
                for (const agent of entries) {
                    const ids = byAgent.get(agent.agentId) ?? [];
                    for (const id of ids) {
                        if (!accountIds.includes(id)) {
                            accountIds.push(id);
                        }
                    }
                }
                if (accountIds.length > 0) {
                    byChannel[channelId] = accountIds;
                }
            }
            for (const [channelId, fallbackIds] of Object.entries(channelAccountFallbacks)) {
                if (!byChannel[channelId] || byChannel[channelId].length === 0) {
                    byChannel[channelId] = fallbackIds;
                }
            }
            return byChannel;
        })();
        const channelLines = Object.keys(accountIdsByChannel).length > 0
            ? (0, health_format_js_1.formatHealthChannelLines)(summary, {
                accountMode: opts.verbose ? "all" : "default",
                accountIdsByChannel,
            })
            : (0, health_format_js_1.formatHealthChannelLines)(summary, {
                accountMode: opts.verbose ? "all" : "default",
            });
        for (const line of channelLines) {
            runtime.log((0, health_style_js_1.styleHealthChannelLine)(line, rich));
        }
        for (const plugin of (0, index_js_1.listChannelPlugins)()) {
            const channelSummary = summary.channels?.[plugin.id];
            if (!channelSummary || channelSummary.linked !== true) {
                continue;
            }
            if (!plugin.status?.logSelfId) {
                continue;
            }
            const boundAccounts = channelBindings.get(plugin.id)?.get(defaultAgentId) ?? [];
            const accountIds = plugin.config.listAccountIds(cfg);
            const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
                plugin,
                cfg,
                accountIds,
            });
            const accountId = (0, bindings_js_1.resolvePreferredAccountId)({
                accountIds,
                defaultAccountId,
                boundAccounts,
            });
            const accountContext = await resolveHealthAccountContext({
                plugin,
                cfg,
                accountId,
            });
            if (!accountContext.enabled || !accountContext.configured) {
                continue;
            }
            if (accountContext.diagnostics.length > 0) {
                continue;
            }
            try {
                plugin.status.logSelfId({
                    account: accountContext.account,
                    cfg,
                    runtime,
                    includeChannelPrefix: true,
                });
            }
            catch (error) {
                debugHealth("logSelfId.failed", {
                    channel: plugin.id,
                    accountId,
                    error: (0, errors_js_1.formatErrorMessage)(error),
                });
            }
        }
        if (resolvedAgents.length > 0) {
            const agentLabels = resolvedAgents.map((agent) => agent.isDefault ? `${agent.agentId} (default)` : agent.agentId);
            runtime.log((0, globals_js_1.info)(`Agents: ${agentLabels.join(", ")}`));
        }
        const heartbeatParts = displayAgents
            .map((agent) => {
            const everyMs = agent.heartbeat?.everyMs;
            const label = everyMs ? formatDurationParts(everyMs) : "disabled";
            return `${label} (${agent.agentId})`;
        })
            .filter(Boolean);
        if (heartbeatParts.length > 0) {
            runtime.log((0, globals_js_1.info)(`Heartbeat interval: ${heartbeatParts.join(", ")}`));
        }
        if (displayAgents.length === 0) {
            runtime.log((0, globals_js_1.info)(`Session store: ${summary.sessions.path} (${summary.sessions.count} entries)`));
            if (summary.sessions.recent.length > 0) {
                for (const r of summary.sessions.recent) {
                    runtime.log(`- ${r.key} (${r.updatedAt ? `${Math.round((Date.now() - r.updatedAt) / 60000)}m ago` : "no activity"})`);
                }
            }
        }
        else {
            for (const agent of displayAgents) {
                runtime.log((0, globals_js_1.info)(`Session store (${agent.agentId}): ${agent.sessions.path} (${agent.sessions.count} entries)`));
                if (agent.sessions.recent.length > 0) {
                    for (const r of agent.sessions.recent) {
                        runtime.log(`- ${r.key} (${r.updatedAt ? `${Math.round((Date.now() - r.updatedAt) / 60000)}m ago` : "no activity"})`);
                    }
                }
            }
        }
    }
    if (fatal) {
        runtime.exit(1);
    }
}
async function readBestEffortHealthConfig() {
    const { readBestEffortConfig } = await Promise.resolve().then(() => __importStar(require("../config/config.js")));
    return await readBestEffortConfig();
}
