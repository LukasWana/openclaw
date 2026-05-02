"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionEntryForKey = resolveSessionEntryForKey;
exports.buildLatestSubagentRunIndex = buildLatestSubagentRunIndex;
exports.createPendingDescendantCounter = createPendingDescendantCounter;
exports.isActiveSubagentRun = isActiveSubagentRun;
exports.buildSubagentList = buildSubagentList;
const subagents_utils_js_1 = require("../auto-reply/reply/subagents-utils.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_load_js_1 = require("../config/sessions/store-load.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const subagents_format_js_1 = require("../shared/subagents-format.js");
const model_selection_display_js_1 = require("./model-selection-display.js");
const subagent_registry_memory_js_1 = require("./subagent-registry-memory.js");
const subagent_registry_queries_js_1 = require("./subagent-registry-queries.js");
const subagent_registry_read_js_1 = require("./subagent-registry-read.js");
const subagent_registry_state_js_1 = require("./subagent-registry-state.js");
function resolveStorePathForKey(cfg, key, parsed) {
    return (0, paths_js_1.resolveStorePath)(cfg.session?.store, {
        agentId: parsed?.agentId,
    });
}
function resolveSessionEntryForKey(params) {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.key);
    const storePath = resolveStorePathForKey(params.cfg, params.key, parsed);
    let store = params.cache.get(storePath);
    if (!store) {
        store = (0, store_load_js_1.loadSessionStore)(storePath);
        params.cache.set(storePath, store);
    }
    return {
        storePath,
        entry: store[params.key],
    };
}
function buildLatestSubagentRunIndex(runs) {
    const latestByChildSessionKey = new Map();
    for (const entry of runs.values()) {
        const childSessionKey = entry.childSessionKey?.trim();
        if (!childSessionKey) {
            continue;
        }
        const existing = latestByChildSessionKey.get(childSessionKey);
        if (!existing || entry.createdAt > existing.createdAt) {
            latestByChildSessionKey.set(childSessionKey, entry);
        }
    }
    const childSessionsByController = new Map();
    for (const [childSessionKey, entry] of latestByChildSessionKey.entries()) {
        const controllerSessionKey = entry.controllerSessionKey?.trim() || entry.requesterSessionKey?.trim();
        if (!controllerSessionKey) {
            continue;
        }
        const existing = childSessionsByController.get(controllerSessionKey);
        if (existing) {
            existing.push(childSessionKey);
            continue;
        }
        childSessionsByController.set(controllerSessionKey, [childSessionKey]);
    }
    for (const childSessions of childSessionsByController.values()) {
        childSessions.sort();
    }
    return {
        latestByChildSessionKey,
        childSessionsByController,
    };
}
function createPendingDescendantCounter(runsSnapshot) {
    const pendingDescendantCache = new Map();
    return (sessionKey) => {
        if (pendingDescendantCache.has(sessionKey)) {
            return pendingDescendantCache.get(sessionKey) ?? 0;
        }
        const snapshot = runsSnapshot ?? (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns);
        const pending = Math.max(0, (0, subagent_registry_queries_js_1.countPendingDescendantRunsFromRuns)(snapshot, sessionKey));
        pendingDescendantCache.set(sessionKey, pending);
        return pending;
    };
}
function isActiveSubagentRun(entry, pendingDescendantCount) {
    return !entry.endedAt || pendingDescendantCount(entry.childSessionKey) > 0;
}
function resolveRunStatus(entry, options) {
    const pendingDescendants = Math.max(0, options?.pendingDescendants ?? 0);
    if (pendingDescendants > 0) {
        const childLabel = pendingDescendants === 1 ? "child" : "children";
        return `active (waiting on ${pendingDescendants} ${childLabel})`;
    }
    if (!entry.endedAt) {
        return "running";
    }
    const status = entry.outcome?.status ?? "done";
    if (status === "ok") {
        return "done";
    }
    if (status === "error") {
        return "failed";
    }
    return status;
}
function resolveModelRef(entry, fallbackModel) {
    return (0, model_selection_display_js_1.resolveModelDisplayRef)({
        runtimeProvider: entry?.modelProvider,
        runtimeModel: entry?.model,
        overrideProvider: entry?.providerOverride,
        overrideModel: entry?.modelOverride,
        fallbackModel,
    });
}
function resolveModelDisplay(entry, fallbackModel) {
    return (0, model_selection_display_js_1.resolveModelDisplayName)({
        runtimeProvider: entry?.modelProvider,
        runtimeModel: entry?.model,
        overrideProvider: entry?.providerOverride,
        overrideModel: entry?.modelOverride,
        fallbackModel,
    });
}
function buildListText(params) {
    const lines = [];
    lines.push("active subagents:");
    if (params.active.length === 0) {
        lines.push("(none)");
    }
    else {
        lines.push(...params.active.map((entry) => entry.line));
    }
    lines.push("");
    lines.push(`recent (last ${params.recentMinutes}m):`);
    if (params.recent.length === 0) {
        lines.push("(none)");
    }
    else {
        lines.push(...params.recent.map((entry) => entry.line));
    }
    return lines.join("\n");
}
function buildSubagentList(params) {
    const now = Date.now();
    const recentCutoff = now - params.recentMinutes * 60000;
    const dedupedRuns = [];
    const seenChildSessionKeys = new Set();
    for (const entry of (0, subagents_utils_js_1.sortSubagentRuns)(params.runs)) {
        if (seenChildSessionKeys.has(entry.childSessionKey)) {
            continue;
        }
        seenChildSessionKeys.add(entry.childSessionKey);
        dedupedRuns.push(entry);
    }
    const cache = new Map();
    const snapshot = (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns);
    const { childSessionsByController } = buildLatestSubagentRunIndex(snapshot);
    const pendingDescendantCount = createPendingDescendantCounter(snapshot);
    let index = 1;
    const buildListEntry = (entry, runtimeMs) => {
        const sessionEntry = resolveSessionEntryForKey({
            cfg: params.cfg,
            key: entry.childSessionKey,
            cache,
        }).entry;
        const totalTokens = (0, subagents_format_js_1.resolveTotalTokens)(sessionEntry);
        const usageText = (0, subagents_format_js_1.formatTokenUsageDisplay)(sessionEntry);
        const pendingDescendants = pendingDescendantCount(entry.childSessionKey);
        const status = resolveRunStatus(entry, {
            pendingDescendants,
        });
        const childSessions = childSessionsByController.get(entry.childSessionKey) ?? [];
        const runtime = (0, subagents_format_js_1.formatDurationCompact)(runtimeMs) ?? "n/a";
        const label = (0, subagents_format_js_1.truncateLine)((0, subagents_utils_js_1.resolveSubagentLabel)(entry), 48);
        const task = (0, subagents_format_js_1.truncateLine)(entry.task.trim(), params.taskMaxChars ?? 72);
        const line = `${index}. ${label} (${resolveModelDisplay(sessionEntry, entry.model)}, ${runtime}${usageText ? `, ${usageText}` : ""}) ${status}${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(task) !== (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(label) ? ` - ${task}` : ""}`;
        const view = {
            index,
            line,
            runId: entry.runId,
            sessionKey: entry.childSessionKey,
            label,
            task,
            status,
            pendingDescendants,
            runtime,
            runtimeMs,
            ...(childSessions.length > 0 ? { childSessions } : {}),
            model: resolveModelRef(sessionEntry, entry.model),
            totalTokens,
            startedAt: (0, subagent_registry_read_js_1.getSubagentSessionStartedAt)(entry),
            ...(entry.endedAt ? { endedAt: entry.endedAt } : {}),
        };
        index += 1;
        return view;
    };
    const active = dedupedRuns
        .filter((entry) => isActiveSubagentRun(entry, pendingDescendantCount))
        .map((entry) => buildListEntry(entry, (0, subagent_registry_read_js_1.getSubagentSessionRuntimeMs)(entry, now) ?? 0));
    const recent = dedupedRuns
        .filter((entry) => !isActiveSubagentRun(entry, pendingDescendantCount) &&
        !!entry.endedAt &&
        (entry.endedAt ?? 0) >= recentCutoff)
        .map((entry) => buildListEntry(entry, (0, subagent_registry_read_js_1.getSubagentSessionRuntimeMs)(entry, entry.endedAt ?? now) ?? 0));
    return {
        total: dedupedRuns.length,
        active,
        recent,
        text: buildListText({ active, recent, recentMinutes: params.recentMinutes }),
    };
}
