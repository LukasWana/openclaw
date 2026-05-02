"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANNOUNCE_COMPLETION_HARD_EXPIRY_MS = exports.ANNOUNCE_EXPIRY_MS = exports.MAX_ANNOUNCE_RETRY_COUNT = exports.MAX_ANNOUNCE_RETRY_DELAY_MS = exports.MIN_ANNOUNCE_RETRY_DELAY_MS = exports.resolveSubagentSessionStatus = exports.getSubagentSessionStartedAt = exports.getSubagentSessionRuntimeMs = void 0;
exports.capFrozenResultText = capFrozenResultText;
exports.resolveAnnounceRetryDelayMs = resolveAnnounceRetryDelayMs;
exports.logAnnounceGiveUp = logAnnounceGiveUp;
exports.persistSubagentSessionTiming = persistSubagentSessionTiming;
exports.resolveSubagentRunOrphanReason = resolveSubagentRunOrphanReason;
exports.safeRemoveAttachmentsDir = safeRemoveAttachmentsDir;
exports.reconcileOrphanedRun = reconcileOrphanedRun;
exports.reconcileOrphanedRestoredRuns = reconcileOrphanedRestoredRuns;
exports.resolveArchiveAfterMs = resolveArchiveAfterMs;
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const sessions_js_1 = require("../config/sessions.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
const subagent_registry_completion_js_1 = require("./subagent-registry-completion.js");
const subagent_session_metrics_js_1 = require("./subagent-session-metrics.js");
var subagent_session_metrics_js_2 = require("./subagent-session-metrics.js");
Object.defineProperty(exports, "getSubagentSessionRuntimeMs", { enumerable: true, get: function () { return subagent_session_metrics_js_2.getSubagentSessionRuntimeMs; } });
Object.defineProperty(exports, "getSubagentSessionStartedAt", { enumerable: true, get: function () { return subagent_session_metrics_js_2.getSubagentSessionStartedAt; } });
Object.defineProperty(exports, "resolveSubagentSessionStatus", { enumerable: true, get: function () { return subagent_session_metrics_js_2.resolveSubagentSessionStatus; } });
exports.MIN_ANNOUNCE_RETRY_DELAY_MS = 1000;
exports.MAX_ANNOUNCE_RETRY_DELAY_MS = 8000;
exports.MAX_ANNOUNCE_RETRY_COUNT = 3;
exports.ANNOUNCE_EXPIRY_MS = 5 * 60000;
exports.ANNOUNCE_COMPLETION_HARD_EXPIRY_MS = 30 * 60000;
const FROZEN_RESULT_TEXT_MAX_BYTES = 100 * 1024;
function capFrozenResultText(resultText) {
    const trimmed = resultText.trim();
    if (!trimmed) {
        return "";
    }
    const totalBytes = Buffer.byteLength(trimmed, "utf8");
    if (totalBytes <= FROZEN_RESULT_TEXT_MAX_BYTES) {
        return trimmed;
    }
    const notice = `\n\n[truncated: frozen completion output exceeded ${Math.round(FROZEN_RESULT_TEXT_MAX_BYTES / 1024)}KB (${Math.round(totalBytes / 1024)}KB)]`;
    const maxPayloadBytes = Math.max(0, FROZEN_RESULT_TEXT_MAX_BYTES - Buffer.byteLength(notice, "utf8"));
    const payload = Buffer.from(trimmed, "utf8").subarray(0, maxPayloadBytes).toString("utf8");
    return `${payload}${notice}`;
}
function resolveAnnounceRetryDelayMs(retryCount) {
    const boundedRetryCount = Math.max(0, Math.min(retryCount, 10));
    // retryCount is "attempts already made", so retry #1 waits 1s, then 2s, 4s...
    const backoffExponent = Math.max(0, boundedRetryCount - 1);
    const baseDelay = exports.MIN_ANNOUNCE_RETRY_DELAY_MS * 2 ** backoffExponent;
    return Math.min(baseDelay, exports.MAX_ANNOUNCE_RETRY_DELAY_MS);
}
function logAnnounceGiveUp(entry, reason) {
    const retryCount = entry.announceRetryCount ?? 0;
    const endedAgoMs = typeof entry.endedAt === "number" ? Math.max(0, Date.now() - entry.endedAt) : undefined;
    const endedAgoLabel = endedAgoMs != null ? `${Math.round(endedAgoMs / 1000)}s` : "n/a";
    runtime_js_1.defaultRuntime.log(`[warn] Subagent announce give up (${reason}) run=${entry.runId} child=${entry.childSessionKey} requester=${entry.requesterSessionKey} retries=${retryCount} endedAgo=${endedAgoLabel}`);
}
function findSessionEntryByKey(store, sessionKey) {
    const direct = store[sessionKey];
    if (direct) {
        return direct;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    for (const [key, entry] of Object.entries(store)) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key) === normalized) {
            return entry;
        }
    }
    return undefined;
}
async function persistSubagentSessionTiming(entry) {
    const childSessionKey = entry.childSessionKey?.trim();
    if (!childSessionKey) {
        return;
    }
    const cfg = (0, config_js_1.loadConfig)();
    const agentId = (0, sessions_js_1.resolveAgentIdFromSessionKey)(childSessionKey);
    const storePath = (0, sessions_js_1.resolveStorePath)(cfg.session?.store, { agentId });
    const startedAt = (0, subagent_session_metrics_js_1.getSubagentSessionStartedAt)(entry);
    const endedAt = typeof entry.endedAt === "number" && Number.isFinite(entry.endedAt) ? entry.endedAt : undefined;
    const runtimeMs = endedAt !== undefined
        ? (0, subagent_session_metrics_js_1.getSubagentSessionRuntimeMs)(entry, endedAt)
        : (0, subagent_session_metrics_js_1.getSubagentSessionRuntimeMs)(entry);
    const status = (0, subagent_session_metrics_js_1.resolveSubagentSessionStatus)(entry);
    await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
        const sessionEntry = findSessionEntryByKey(store, childSessionKey);
        if (!sessionEntry) {
            return;
        }
        if (typeof startedAt === "number" && Number.isFinite(startedAt)) {
            sessionEntry.startedAt = startedAt;
        }
        else {
            delete sessionEntry.startedAt;
        }
        if (typeof endedAt === "number" && Number.isFinite(endedAt)) {
            sessionEntry.endedAt = endedAt;
        }
        else {
            delete sessionEntry.endedAt;
        }
        if (typeof runtimeMs === "number" && Number.isFinite(runtimeMs)) {
            sessionEntry.runtimeMs = runtimeMs;
        }
        else {
            delete sessionEntry.runtimeMs;
        }
        if (status) {
            sessionEntry.status = status;
        }
        else {
            delete sessionEntry.status;
        }
    });
}
function resolveSubagentRunOrphanReason(params) {
    const childSessionKey = params.entry.childSessionKey?.trim();
    if (!childSessionKey) {
        return "missing-session-entry";
    }
    try {
        const cfg = (0, config_js_1.loadConfig)();
        const agentId = (0, sessions_js_1.resolveAgentIdFromSessionKey)(childSessionKey);
        const storePath = (0, sessions_js_1.resolveStorePath)(cfg.session?.store, { agentId });
        let store = params.storeCache?.get(storePath);
        if (!store) {
            store = (0, sessions_js_1.loadSessionStore)(storePath);
            params.storeCache?.set(storePath, store);
        }
        const sessionEntry = findSessionEntryByKey(store, childSessionKey);
        if (!sessionEntry) {
            return "missing-session-entry";
        }
        if (typeof sessionEntry.sessionId !== "string" || !sessionEntry.sessionId.trim()) {
            return "missing-session-id";
        }
        return null;
    }
    catch {
        // Best-effort guard: avoid false orphan pruning on transient read/config failures.
        return null;
    }
}
async function safeRemoveAttachmentsDir(entry) {
    if (!entry.attachmentsDir || !entry.attachmentsRootDir) {
        return;
    }
    const resolveReal = async (targetPath) => {
        try {
            return await node_fs_1.promises.realpath(targetPath);
        }
        catch (err) {
            if (err?.code === "ENOENT") {
                return null;
            }
            throw err;
        }
    };
    try {
        const [rootReal, dirReal] = await Promise.all([
            resolveReal(entry.attachmentsRootDir),
            resolveReal(entry.attachmentsDir),
        ]);
        if (!dirReal) {
            return;
        }
        const rootBase = rootReal ?? node_path_1.default.resolve(entry.attachmentsRootDir);
        const dirBase = dirReal;
        const rootWithSep = rootBase.endsWith(node_path_1.default.sep) ? rootBase : `${rootBase}${node_path_1.default.sep}`;
        if (!dirBase.startsWith(rootWithSep)) {
            return;
        }
        await node_fs_1.promises.rm(dirBase, { recursive: true, force: true });
    }
    catch {
        // best effort
    }
}
function reconcileOrphanedRun(params) {
    const now = Date.now();
    let changed = false;
    if (typeof params.entry.endedAt !== "number") {
        params.entry.endedAt = now;
        changed = true;
    }
    const orphanOutcome = {
        status: "error",
        error: `orphaned subagent run (${params.reason})`,
    };
    if (!(0, subagent_registry_completion_js_1.runOutcomesEqual)(params.entry.outcome, orphanOutcome)) {
        params.entry.outcome = orphanOutcome;
        changed = true;
    }
    if (params.entry.endedReason !== subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_ERROR) {
        params.entry.endedReason = subagent_lifecycle_events_js_1.SUBAGENT_ENDED_REASON_ERROR;
        changed = true;
    }
    if (params.entry.cleanupHandled !== true) {
        params.entry.cleanupHandled = true;
        changed = true;
    }
    if (typeof params.entry.cleanupCompletedAt !== "number") {
        params.entry.cleanupCompletedAt = now;
        changed = true;
    }
    const shouldDeleteAttachments = params.entry.cleanup === "delete" || !params.entry.retainAttachmentsOnKeep;
    if (shouldDeleteAttachments) {
        void safeRemoveAttachmentsDir(params.entry);
    }
    const removed = params.runs.delete(params.runId);
    params.resumedRuns.delete(params.runId);
    if (!removed && !changed) {
        return false;
    }
    runtime_js_1.defaultRuntime.log(`[warn] Subagent orphan run pruned source=${params.source} run=${params.runId} child=${params.entry.childSessionKey} reason=${params.reason}`);
    return true;
}
function reconcileOrphanedRestoredRuns(params) {
    const storeCache = new Map();
    let changed = false;
    for (const [runId, entry] of params.runs.entries()) {
        const orphanReason = resolveSubagentRunOrphanReason({
            entry,
            storeCache,
        });
        if (!orphanReason) {
            continue;
        }
        if (reconcileOrphanedRun({
            runId,
            entry,
            reason: orphanReason,
            source: "restore",
            runs: params.runs,
            resumedRuns: params.resumedRuns,
        })) {
            changed = true;
        }
    }
    return changed;
}
function resolveArchiveAfterMs(cfg) {
    const config = cfg ?? (0, config_js_1.loadConfig)();
    const minutes = config.agents?.defaults?.subagents?.archiveAfterMinutes ?? 60;
    if (!Number.isFinite(minutes) || minutes < 0) {
        return undefined;
    }
    if (minutes === 0) {
        return undefined;
    }
    return Math.max(1, Math.floor(minutes)) * 60000;
}
