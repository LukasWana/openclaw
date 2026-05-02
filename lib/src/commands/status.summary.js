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
exports.redactSensitiveStatusSummary = redactSensitiveStatusSummary;
exports.getStatusSummary = getStatusSummary;
const defaults_js_1 = require("../agents/defaults.js");
const config_presence_js_1 = require("../channels/config-presence.js");
const main_session_js_1 = require("../config/sessions/main-session.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_read_js_1 = require("../config/sessions/store-read.js");
const types_js_1 = require("../config/sessions/types.js");
const agent_list_js_1 = require("../gateway/agent-list.js");
const heartbeat_summary_js_1 = require("../infra/heartbeat-summary.js");
const system_events_js_1 = require("../infra/system-events.js");
const session_key_js_1 = require("../routing/session-key.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const version_js_1 = require("../version.js");
let channelSummaryModulePromise;
let linkChannelModulePromise;
let configIoModulePromise;
let taskRegistryMaintenanceModulePromise;
function loadChannelSummaryModule() {
    channelSummaryModulePromise ?? (channelSummaryModulePromise = Promise.resolve().then(() => __importStar(require("../infra/channel-summary.js"))));
    return channelSummaryModulePromise;
}
function loadLinkChannelModule() {
    linkChannelModulePromise ?? (linkChannelModulePromise = Promise.resolve().then(() => __importStar(require("./status.link-channel.js"))));
    return linkChannelModulePromise;
}
const loadStatusSummaryRuntimeModule = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./status.summary.runtime.js"))), ({ statusSummaryRuntime }) => statusSummaryRuntime);
function loadConfigIoModule() {
    configIoModulePromise ?? (configIoModulePromise = Promise.resolve().then(() => __importStar(require("../config/io.js"))));
    return configIoModulePromise;
}
function loadTaskRegistryMaintenanceModule() {
    taskRegistryMaintenanceModulePromise ?? (taskRegistryMaintenanceModulePromise = Promise.resolve().then(() => __importStar(require("../tasks/task-registry.maintenance.js"))));
    return taskRegistryMaintenanceModulePromise;
}
const buildFlags = (entry) => {
    if (!entry) {
        return [];
    }
    const flags = [];
    const think = entry?.thinkingLevel;
    if (typeof think === "string" && think.length > 0) {
        flags.push(`think:${think}`);
    }
    const verbose = entry?.verboseLevel;
    if (typeof verbose === "string" && verbose.length > 0) {
        flags.push(`verbose:${verbose}`);
    }
    if (typeof entry?.fastMode === "boolean") {
        flags.push(entry.fastMode ? "fast" : "fast:off");
    }
    const reasoning = entry?.reasoningLevel;
    if (typeof reasoning === "string" && reasoning.length > 0) {
        flags.push(`reasoning:${reasoning}`);
    }
    const elevated = entry?.elevatedLevel;
    if (typeof elevated === "string" && elevated.length > 0) {
        flags.push(`elevated:${elevated}`);
    }
    if (entry?.systemSent) {
        flags.push("system");
    }
    if (entry?.abortedLastRun) {
        flags.push("aborted");
    }
    const sessionId = entry?.sessionId;
    if (typeof sessionId === "string" && sessionId.length > 0) {
        flags.push(`id:${sessionId}`);
    }
    return flags;
};
function redactSensitiveStatusSummary(summary) {
    return {
        ...summary,
        sessions: {
            ...summary.sessions,
            paths: [],
            defaults: {
                model: null,
                contextTokens: null,
            },
            recent: [],
            byAgent: summary.sessions.byAgent.map((entry) => ({
                ...entry,
                path: "[redacted]",
                recent: [],
            })),
        },
    };
}
async function getStatusSummary(options = {}) {
    const { includeSensitive = true } = options;
    const { classifySessionKey, resolveConfiguredStatusModelRef, resolveContextTokensForModel, resolveSessionModelRef, } = await loadStatusSummaryRuntimeModule();
    const cfg = options.config ?? (await loadConfigIoModule()).loadConfig();
    const needsChannelPlugins = (0, config_presence_js_1.hasPotentialConfiguredChannels)(cfg);
    const linkContext = needsChannelPlugins
        ? await loadLinkChannelModule().then(({ resolveLinkChannelContext }) => resolveLinkChannelContext(cfg))
        : null;
    const agentList = (0, agent_list_js_1.listGatewayAgentsBasic)(cfg);
    const heartbeatAgents = agentList.agents.map((agent) => {
        const summary = (0, heartbeat_summary_js_1.resolveHeartbeatSummaryForAgent)(cfg, agent.id);
        return {
            agentId: agent.id,
            enabled: summary.enabled,
            every: summary.every,
            everyMs: summary.everyMs,
        };
    });
    const channelSummary = needsChannelPlugins
        ? await loadChannelSummaryModule().then(({ buildChannelSummary }) => buildChannelSummary(cfg, {
            colorize: true,
            includeAllowFrom: true,
            sourceConfig: options.sourceConfig,
        }))
        : [];
    const mainSessionKey = (0, main_session_js_1.resolveMainSessionKey)(cfg);
    const queuedSystemEvents = (0, system_events_js_1.peekSystemEvents)(mainSessionKey);
    const taskMaintenanceModule = await loadTaskRegistryMaintenanceModule();
    const tasks = taskMaintenanceModule.getInspectableTaskRegistrySummary();
    const taskAudit = taskMaintenanceModule.getInspectableTaskAuditSummary();
    const resolved = resolveConfiguredStatusModelRef({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const configModel = resolved.model ?? defaults_js_1.DEFAULT_MODEL;
    const configContextTokens = resolveContextTokensForModel({
        cfg,
        provider: resolved.provider ?? defaults_js_1.DEFAULT_PROVIDER,
        model: configModel,
        contextTokensOverride: cfg.agents?.defaults?.contextTokens,
        fallbackContextTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
        // Keep `status`/`status --json` startup read-only. These summary lookups
        // should not kick off background provider discovery or plugin scans.
        allowAsyncLoad: false,
    }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS;
    const now = Date.now();
    const storeCache = new Map();
    const loadStore = (storePath) => {
        const cached = storeCache.get(storePath);
        if (cached) {
            return cached;
        }
        const store = (0, store_read_js_1.readSessionStoreReadOnly)(storePath);
        storeCache.set(storePath, store);
        return store;
    };
    const buildSessionRows = (store, opts = {}) => Object.entries(store)
        .filter(([key]) => key !== "global" && key !== "unknown")
        .map(([key, entry]) => {
        const updatedAt = entry?.updatedAt ?? null;
        const age = updatedAt ? now - updatedAt : null;
        const resolvedModel = resolveSessionModelRef(cfg, entry, opts.agentIdOverride);
        const model = resolvedModel.model ?? configModel ?? null;
        const contextTokens = resolveContextTokensForModel({
            cfg,
            provider: resolvedModel.provider,
            model,
            contextTokensOverride: entry?.contextTokens,
            fallbackContextTokens: configContextTokens ?? undefined,
            allowAsyncLoad: false,
        }) ?? null;
        const total = (0, types_js_1.resolveFreshSessionTotalTokens)(entry);
        const totalTokensFresh = typeof entry?.totalTokens === "number" ? entry?.totalTokensFresh !== false : false;
        const remaining = contextTokens != null && total !== undefined ? Math.max(0, contextTokens - total) : null;
        const pct = contextTokens && contextTokens > 0 && total !== undefined
            ? Math.min(999, Math.round((total / contextTokens) * 100))
            : null;
        const parsedAgentId = (0, session_key_js_1.parseAgentSessionKey)(key)?.agentId;
        const agentId = opts.agentIdOverride ?? parsedAgentId;
        return {
            agentId,
            key,
            kind: classifySessionKey(key, entry),
            sessionId: entry?.sessionId,
            updatedAt,
            age,
            thinkingLevel: entry?.thinkingLevel,
            fastMode: entry?.fastMode,
            verboseLevel: entry?.verboseLevel,
            traceLevel: entry?.traceLevel,
            reasoningLevel: entry?.reasoningLevel,
            elevatedLevel: entry?.elevatedLevel,
            systemSent: entry?.systemSent,
            abortedLastRun: entry?.abortedLastRun,
            inputTokens: entry?.inputTokens,
            outputTokens: entry?.outputTokens,
            cacheRead: entry?.cacheRead,
            cacheWrite: entry?.cacheWrite,
            totalTokens: total ?? null,
            totalTokensFresh,
            remainingTokens: remaining,
            percentUsed: pct,
            model,
            contextTokens,
            flags: buildFlags(entry),
        };
    })
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const paths = new Set();
    const byAgent = agentList.agents.map((agent) => {
        const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId: agent.id });
        paths.add(storePath);
        const store = loadStore(storePath);
        const sessions = buildSessionRows(store, { agentIdOverride: agent.id });
        return {
            agentId: agent.id,
            path: storePath,
            count: sessions.length,
            recent: sessions.slice(0, 10),
        };
    });
    const allSessions = Array.from(paths)
        .flatMap((storePath) => buildSessionRows(loadStore(storePath)))
        .toSorted((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const recent = allSessions.slice(0, 10);
    const totalSessions = allSessions.length;
    const summary = {
        runtimeVersion: (0, version_js_1.resolveRuntimeServiceVersion)(process.env),
        linkChannel: linkContext
            ? {
                id: linkContext.plugin.id,
                label: linkContext.plugin.meta.label ?? "Channel",
                linked: linkContext.linked,
                authAgeMs: linkContext.authAgeMs,
            }
            : undefined,
        heartbeat: {
            defaultAgentId: agentList.defaultId,
            agents: heartbeatAgents,
        },
        channelSummary,
        queuedSystemEvents,
        tasks,
        taskAudit,
        sessions: {
            paths: Array.from(paths),
            count: totalSessions,
            defaults: {
                model: configModel ?? null,
                contextTokens: configContextTokens ?? null,
            },
            recent,
            byAgent,
        },
    };
    return includeSensitive ? summary : redactSensitiveStatusSummary(summary);
}
