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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotateSessionFile = exports.resolveMaintenanceConfig = exports.pruneStaleEntries = exports.getActiveSessionMaintenanceWarning = exports.capEntryCount = exports.resolveSessionStoreEntry = exports.normalizeStoreSessionKey = exports.loadSessionStore = exports.getSessionStoreLockQueueSizeForTest = exports.drainSessionStoreLockQueuesForTest = exports.clearSessionStoreCacheForTest = void 0;
exports.setSessionWriteLockAcquirerForTests = setSessionWriteLockAcquirerForTests;
exports.resetSessionStoreLockRuntimeForTests = resetSessionStoreLockRuntimeForTests;
exports.withSessionStoreLockForTest = withSessionStoreLockForTest;
exports.readSessionUpdatedAt = readSessionUpdatedAt;
exports.saveSessionStore = saveSessionStore;
exports.updateSessionStore = updateSessionStore;
exports.archiveRemovedSessionTranscripts = archiveRemovedSessionTranscripts;
exports.updateSessionStoreEntry = updateSessionStoreEntry;
exports.recordSessionMetaFromInbound = recordSessionMetaFromInbound;
exports.updateLastRoute = updateLastRoute;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const session_write_lock_js_1 = require("../../agents/session-write-lock.js");
const json_files_js_1 = require("../../infra/json-files.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
const cache_utils_js_1 = require("../cache-utils.js");
const disk_budget_js_1 = require("./disk-budget.js");
const metadata_js_1 = require("./metadata.js");
const store_cache_js_1 = require("./store-cache.js");
const store_entry_js_1 = require("./store-entry.js");
const store_load_js_1 = require("./store-load.js");
const store_lock_state_js_1 = require("./store-lock-state.js");
const store_maintenance_js_1 = require("./store-maintenance.js");
Object.defineProperty(exports, "capEntryCount", { enumerable: true, get: function () { return store_maintenance_js_1.capEntryCount; } });
Object.defineProperty(exports, "getActiveSessionMaintenanceWarning", { enumerable: true, get: function () { return store_maintenance_js_1.getActiveSessionMaintenanceWarning; } });
Object.defineProperty(exports, "pruneStaleEntries", { enumerable: true, get: function () { return store_maintenance_js_1.pruneStaleEntries; } });
Object.defineProperty(exports, "resolveMaintenanceConfig", { enumerable: true, get: function () { return store_maintenance_js_1.resolveMaintenanceConfig; } });
Object.defineProperty(exports, "rotateSessionFile", { enumerable: true, get: function () { return store_maintenance_js_1.rotateSessionFile; } });
const types_js_1 = require("./types.js");
var store_lock_state_js_2 = require("./store-lock-state.js");
Object.defineProperty(exports, "clearSessionStoreCacheForTest", { enumerable: true, get: function () { return store_lock_state_js_2.clearSessionStoreCacheForTest; } });
Object.defineProperty(exports, "drainSessionStoreLockQueuesForTest", { enumerable: true, get: function () { return store_lock_state_js_2.drainSessionStoreLockQueuesForTest; } });
Object.defineProperty(exports, "getSessionStoreLockQueueSizeForTest", { enumerable: true, get: function () { return store_lock_state_js_2.getSessionStoreLockQueueSizeForTest; } });
var store_load_js_2 = require("./store-load.js");
Object.defineProperty(exports, "loadSessionStore", { enumerable: true, get: function () { return store_load_js_2.loadSessionStore; } });
var store_entry_js_2 = require("./store-entry.js");
Object.defineProperty(exports, "normalizeStoreSessionKey", { enumerable: true, get: function () { return store_entry_js_2.normalizeStoreSessionKey; } });
Object.defineProperty(exports, "resolveSessionStoreEntry", { enumerable: true, get: function () { return store_entry_js_2.resolveSessionStoreEntry; } });
const log = (0, subsystem_js_1.createSubsystemLogger)("sessions/store");
let sessionArchiveRuntimePromise = null;
let sessionWriteLockAcquirerForTests = null;
function loadSessionArchiveRuntime() {
    sessionArchiveRuntimePromise ?? (sessionArchiveRuntimePromise = Promise.resolve().then(() => __importStar(require("../../gateway/session-archive.runtime.js"))));
    return sessionArchiveRuntimePromise;
}
function removeThreadFromDeliveryContext(context) {
    if (!context || context.threadId == null) {
        return context;
    }
    const next = { ...context };
    delete next.threadId;
    return next;
}
function setSessionWriteLockAcquirerForTests(acquirer) {
    sessionWriteLockAcquirerForTests = acquirer;
}
function resetSessionStoreLockRuntimeForTests() {
    sessionWriteLockAcquirerForTests = null;
}
async function withSessionStoreLockForTest(storePath, fn, opts = {}) {
    return await withSessionStoreLock(storePath, fn, opts);
}
function readSessionUpdatedAt(params) {
    try {
        const store = (0, store_load_js_1.loadSessionStore)(params.storePath);
        const resolved = (0, store_entry_js_1.resolveSessionStoreEntry)({ store, sessionKey: params.sessionKey });
        return resolved.existing?.updatedAt;
    }
    catch {
        return undefined;
    }
}
function updateSessionStoreWriteCaches(params) {
    const fileStat = (0, cache_utils_js_1.getFileStatSnapshot)(params.storePath);
    (0, store_cache_js_1.setSerializedSessionStore)(params.storePath, params.serialized);
    if (!(0, store_cache_js_1.isSessionStoreCacheEnabled)()) {
        (0, store_cache_js_1.dropSessionStoreObjectCache)(params.storePath);
        return;
    }
    (0, store_cache_js_1.writeSessionStoreCache)({
        storePath: params.storePath,
        store: params.store,
        mtimeMs: fileStat?.mtimeMs,
        sizeBytes: fileStat?.sizeBytes,
        serialized: params.serialized,
    });
}
function resolveMutableSessionStoreKey(store, sessionKey) {
    const trimmed = sessionKey.trim();
    if (!trimmed) {
        return undefined;
    }
    if (Object.prototype.hasOwnProperty.call(store, trimmed)) {
        return trimmed;
    }
    const normalized = (0, store_entry_js_1.normalizeStoreSessionKey)(trimmed);
    if (Object.prototype.hasOwnProperty.call(store, normalized)) {
        return normalized;
    }
    return Object.keys(store).find((key) => (0, store_entry_js_1.normalizeStoreSessionKey)(key) === normalized);
}
function collectAcpMetadataSnapshot(store) {
    const snapshot = new Map();
    for (const [sessionKey, entry] of Object.entries(store)) {
        if (entry?.acp) {
            snapshot.set(sessionKey, entry.acp);
        }
    }
    return snapshot;
}
function preserveExistingAcpMetadata(params) {
    const allowDrop = new Set((params.allowDropSessionKeys ?? []).map((key) => (0, store_entry_js_1.normalizeStoreSessionKey)(key)));
    for (const [previousKey, previousAcp] of params.previousAcpByKey.entries()) {
        const normalizedKey = (0, store_entry_js_1.normalizeStoreSessionKey)(previousKey);
        if (allowDrop.has(normalizedKey)) {
            continue;
        }
        const nextKey = resolveMutableSessionStoreKey(params.nextStore, previousKey);
        if (!nextKey) {
            continue;
        }
        const nextEntry = params.nextStore[nextKey];
        if (!nextEntry || nextEntry.acp) {
            continue;
        }
        params.nextStore[nextKey] = {
            ...nextEntry,
            acp: previousAcp,
        };
    }
}
async function saveSessionStoreUnlocked(storePath, store, opts) {
    (0, store_load_js_1.normalizeSessionStore)(store);
    if (!opts?.skipMaintenance) {
        // Resolve maintenance config once (avoids repeated loadConfig() calls).
        const maintenance = opts?.maintenanceConfig
            ? { ...opts.maintenanceConfig, ...opts?.maintenanceOverride }
            : { ...(0, store_maintenance_js_1.resolveMaintenanceConfig)(), ...opts?.maintenanceOverride };
        const shouldWarnOnly = maintenance.mode === "warn";
        const beforeCount = Object.keys(store).length;
        if (shouldWarnOnly) {
            const activeSessionKey = opts?.activeSessionKey?.trim();
            if (activeSessionKey) {
                const warning = (0, store_maintenance_js_1.getActiveSessionMaintenanceWarning)({
                    store,
                    activeSessionKey,
                    pruneAfterMs: maintenance.pruneAfterMs,
                    maxEntries: maintenance.maxEntries,
                });
                if (warning) {
                    log.warn("session maintenance would evict active session; skipping enforcement", {
                        activeSessionKey: warning.activeSessionKey,
                        wouldPrune: warning.wouldPrune,
                        wouldCap: warning.wouldCap,
                        pruneAfterMs: warning.pruneAfterMs,
                        maxEntries: warning.maxEntries,
                    });
                    await opts?.onWarn?.(warning);
                }
            }
            const diskBudget = await (0, disk_budget_js_1.enforceSessionDiskBudget)({
                store,
                storePath,
                activeSessionKey: opts?.activeSessionKey,
                maintenance,
                warnOnly: true,
                log,
            });
            await opts?.onMaintenanceApplied?.({
                mode: maintenance.mode,
                beforeCount,
                afterCount: Object.keys(store).length,
                pruned: 0,
                capped: 0,
                diskBudget,
            });
        }
        else {
            // Prune stale entries and cap total count before serializing.
            const removedSessionFiles = new Map();
            const pruned = (0, store_maintenance_js_1.pruneStaleEntries)(store, maintenance.pruneAfterMs, {
                onPruned: ({ entry }) => {
                    rememberRemovedSessionFile(removedSessionFiles, entry);
                },
            });
            const capped = (0, store_maintenance_js_1.capEntryCount)(store, maintenance.maxEntries, {
                onCapped: ({ entry }) => {
                    rememberRemovedSessionFile(removedSessionFiles, entry);
                },
            });
            const archivedDirs = new Set();
            const referencedSessionIds = new Set(Object.values(store)
                .map((entry) => entry?.sessionId)
                .filter((id) => Boolean(id)));
            const archivedForDeletedSessions = await archiveRemovedSessionTranscripts({
                removedSessionFiles,
                referencedSessionIds,
                storePath,
                reason: "deleted",
                restrictToStoreDir: true,
            });
            for (const archivedDir of archivedForDeletedSessions) {
                archivedDirs.add(archivedDir);
            }
            if (archivedDirs.size > 0 || maintenance.resetArchiveRetentionMs != null) {
                const { cleanupArchivedSessionTranscripts } = await loadSessionArchiveRuntime();
                const targetDirs = archivedDirs.size > 0 ? [...archivedDirs] : [node_path_1.default.dirname(node_path_1.default.resolve(storePath))];
                await cleanupArchivedSessionTranscripts({
                    directories: targetDirs,
                    olderThanMs: maintenance.pruneAfterMs,
                    reason: "deleted",
                });
                if (maintenance.resetArchiveRetentionMs != null) {
                    await cleanupArchivedSessionTranscripts({
                        directories: targetDirs,
                        olderThanMs: maintenance.resetArchiveRetentionMs,
                        reason: "reset",
                    });
                }
            }
            // Rotate the on-disk file if it exceeds the size threshold.
            await (0, store_maintenance_js_1.rotateSessionFile)(storePath, maintenance.rotateBytes);
            const diskBudget = await (0, disk_budget_js_1.enforceSessionDiskBudget)({
                store,
                storePath,
                activeSessionKey: opts?.activeSessionKey,
                maintenance,
                warnOnly: false,
                log,
            });
            await opts?.onMaintenanceApplied?.({
                mode: maintenance.mode,
                beforeCount,
                afterCount: Object.keys(store).length,
                pruned,
                capped,
                diskBudget,
            });
        }
    }
    await node_fs_1.default.promises.mkdir(node_path_1.default.dirname(storePath), { recursive: true });
    const json = JSON.stringify(store, null, 2);
    if ((0, store_cache_js_1.getSerializedSessionStore)(storePath) === json) {
        updateSessionStoreWriteCaches({ storePath, store, serialized: json });
        return;
    }
    // Windows: keep retry semantics because rename can fail while readers hold locks.
    if (process.platform === "win32") {
        for (let i = 0; i < 5; i++) {
            try {
                await writeSessionStoreAtomic({ storePath, store, serialized: json });
                return;
            }
            catch (err) {
                const code = getErrorCode(err);
                if (code === "ENOENT") {
                    return;
                }
                if (i < 4) {
                    await new Promise((r) => setTimeout(r, 50 * (i + 1)));
                    continue;
                }
                // Final attempt failed — skip this save. The write lock ensures
                // the next save will retry with fresh data. Log for diagnostics.
                log.warn(`atomic write failed after 5 attempts: ${storePath}`);
            }
        }
        return;
    }
    try {
        await writeSessionStoreAtomic({ storePath, store, serialized: json });
    }
    catch (err) {
        const code = getErrorCode(err);
        if (code === "ENOENT") {
            // In tests the temp session-store directory may be deleted while writes are in-flight.
            // Best-effort: try a direct write (recreating the parent dir), otherwise ignore.
            try {
                await writeSessionStoreAtomic({ storePath, store, serialized: json });
            }
            catch (err2) {
                const code2 = getErrorCode(err2);
                if (code2 === "ENOENT") {
                    return;
                }
                throw err2;
            }
            return;
        }
        throw err;
    }
}
async function saveSessionStore(storePath, store, opts) {
    await withSessionStoreLock(storePath, async () => {
        await saveSessionStoreUnlocked(storePath, store, opts);
    });
}
async function updateSessionStore(storePath, mutator, opts) {
    return await withSessionStoreLock(storePath, async () => {
        // Always re-read inside the lock to avoid clobbering concurrent writers.
        const store = (0, store_load_js_1.loadSessionStore)(storePath, { skipCache: true });
        const previousAcpByKey = collectAcpMetadataSnapshot(store);
        const result = await mutator(store);
        preserveExistingAcpMetadata({
            previousAcpByKey,
            nextStore: store,
            allowDropSessionKeys: opts?.allowDropAcpMetaSessionKeys,
        });
        await saveSessionStoreUnlocked(storePath, store, opts);
        return result;
    });
}
const SESSION_STORE_LOCK_MIN_HOLD_MS = 5000;
const SESSION_STORE_LOCK_TIMEOUT_GRACE_MS = 5000;
function getErrorCode(error) {
    if (!error || typeof error !== "object" || !("code" in error)) {
        return null;
    }
    return String(error.code);
}
function rememberRemovedSessionFile(removedSessionFiles, entry) {
    if (!removedSessionFiles.has(entry.sessionId) || entry.sessionFile) {
        removedSessionFiles.set(entry.sessionId, entry.sessionFile);
    }
}
async function archiveRemovedSessionTranscripts(params) {
    const { archiveSessionTranscripts } = await loadSessionArchiveRuntime();
    const archivedDirs = new Set();
    for (const [sessionId, sessionFile] of params.removedSessionFiles) {
        if (params.referencedSessionIds.has(sessionId)) {
            continue;
        }
        const archived = archiveSessionTranscripts({
            sessionId,
            storePath: params.storePath,
            sessionFile,
            reason: params.reason,
            restrictToStoreDir: params.restrictToStoreDir,
        });
        for (const archivedPath of archived) {
            archivedDirs.add(node_path_1.default.dirname(archivedPath));
        }
    }
    return archivedDirs;
}
async function writeSessionStoreAtomic(params) {
    await (0, json_files_js_1.writeTextAtomic)(params.storePath, params.serialized, { mode: 0o600 });
    updateSessionStoreWriteCaches({
        storePath: params.storePath,
        store: params.store,
        serialized: params.serialized,
    });
}
async function persistResolvedSessionEntry(params) {
    params.store[params.resolved.normalizedKey] = params.next;
    for (const legacyKey of params.resolved.legacyKeys) {
        delete params.store[legacyKey];
    }
    await saveSessionStoreUnlocked(params.storePath, params.store, {
        activeSessionKey: params.resolved.normalizedKey,
    });
    return params.next;
}
function lockTimeoutError(storePath) {
    return new Error(`timeout waiting for session store lock: ${storePath}`);
}
function resolveSessionStoreLockMaxHoldMs(timeoutMs) {
    if (timeoutMs == null || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return undefined;
    }
    return (0, session_write_lock_js_1.resolveSessionLockMaxHoldFromTimeout)({
        timeoutMs,
        graceMs: SESSION_STORE_LOCK_TIMEOUT_GRACE_MS,
        minMs: SESSION_STORE_LOCK_MIN_HOLD_MS,
    });
}
function getOrCreateLockQueue(storePath) {
    const existing = store_lock_state_js_1.LOCK_QUEUES.get(storePath);
    if (existing) {
        return existing;
    }
    const created = { running: false, pending: [], drainPromise: null };
    store_lock_state_js_1.LOCK_QUEUES.set(storePath, created);
    return created;
}
async function drainSessionStoreLockQueue(storePath) {
    const queue = store_lock_state_js_1.LOCK_QUEUES.get(storePath);
    if (!queue) {
        return;
    }
    if (queue.drainPromise) {
        await queue.drainPromise;
        return;
    }
    queue.running = true;
    queue.drainPromise = (async () => {
        try {
            while (queue.pending.length > 0) {
                const task = queue.pending.shift();
                if (!task) {
                    continue;
                }
                const remainingTimeoutMs = task.timeoutMs ?? Number.POSITIVE_INFINITY;
                if (task.timeoutMs != null && remainingTimeoutMs <= 0) {
                    task.reject(lockTimeoutError(storePath));
                    continue;
                }
                let lock;
                let result;
                let failed;
                let hasFailure = false;
                try {
                    lock = await (sessionWriteLockAcquirerForTests ?? session_write_lock_js_1.acquireSessionWriteLock)({
                        sessionFile: storePath,
                        timeoutMs: remainingTimeoutMs,
                        staleMs: task.staleMs,
                        maxHoldMs: resolveSessionStoreLockMaxHoldMs(task.timeoutMs),
                    });
                    result = await task.fn();
                }
                catch (err) {
                    hasFailure = true;
                    failed = err;
                }
                finally {
                    await lock?.release().catch(() => undefined);
                }
                if (hasFailure) {
                    task.reject(failed);
                    continue;
                }
                task.resolve(result);
            }
        }
        finally {
            queue.running = false;
            queue.drainPromise = null;
            if (queue.pending.length === 0) {
                store_lock_state_js_1.LOCK_QUEUES.delete(storePath);
            }
            else {
                queueMicrotask(() => {
                    void drainSessionStoreLockQueue(storePath);
                });
            }
        }
    })();
    await queue.drainPromise;
}
async function withSessionStoreLock(storePath, fn, opts = {}) {
    if (!storePath || typeof storePath !== "string") {
        throw new Error(`withSessionStoreLock: storePath must be a non-empty string, got ${JSON.stringify(storePath)}`);
    }
    const timeoutMs = opts.timeoutMs ?? 10000;
    const staleMs = opts.staleMs ?? 30000;
    // `pollIntervalMs` is retained for API compatibility with older lock options.
    void opts.pollIntervalMs;
    const hasTimeout = timeoutMs > 0 && Number.isFinite(timeoutMs);
    const queue = getOrCreateLockQueue(storePath);
    const promise = new Promise((resolve, reject) => {
        const task = {
            fn: async () => await fn(),
            resolve: (value) => resolve(value),
            reject,
            timeoutMs: hasTimeout ? timeoutMs : undefined,
            staleMs,
        };
        queue.pending.push(task);
        void drainSessionStoreLockQueue(storePath);
    });
    return await promise;
}
async function updateSessionStoreEntry(params) {
    const { storePath, sessionKey, update } = params;
    return await withSessionStoreLock(storePath, async () => {
        const store = (0, store_load_js_1.loadSessionStore)(storePath, { skipCache: true });
        const resolved = (0, store_entry_js_1.resolveSessionStoreEntry)({ store, sessionKey });
        const existing = resolved.existing;
        if (!existing) {
            return null;
        }
        const patch = await update(existing);
        if (!patch) {
            return existing;
        }
        const next = (0, types_js_1.mergeSessionEntry)(existing, patch);
        return await persistResolvedSessionEntry({
            storePath,
            store,
            resolved,
            next,
        });
    });
}
async function recordSessionMetaFromInbound(params) {
    const { storePath, sessionKey, ctx } = params;
    const createIfMissing = params.createIfMissing ?? true;
    return await updateSessionStore(storePath, (store) => {
        const resolved = (0, store_entry_js_1.resolveSessionStoreEntry)({ store, sessionKey });
        const existing = resolved.existing;
        const patch = (0, metadata_js_1.deriveSessionMetaPatch)({
            ctx,
            sessionKey: resolved.normalizedKey,
            existing,
            groupResolution: params.groupResolution,
        });
        if (!patch) {
            if (existing && resolved.legacyKeys.length > 0) {
                store[resolved.normalizedKey] = existing;
                for (const legacyKey of resolved.legacyKeys) {
                    delete store[legacyKey];
                }
            }
            return existing ?? null;
        }
        if (!existing && !createIfMissing) {
            return null;
        }
        const next = existing
            ? // Inbound metadata updates must not refresh activity timestamps;
                // idle reset evaluation relies on updatedAt from actual session turns.
                (0, types_js_1.mergeSessionEntryPreserveActivity)(existing, patch)
            : (0, types_js_1.mergeSessionEntry)(existing, patch);
        store[resolved.normalizedKey] = next;
        for (const legacyKey of resolved.legacyKeys) {
            delete store[legacyKey];
        }
        return next;
    }, { activeSessionKey: (0, store_entry_js_1.normalizeStoreSessionKey)(sessionKey) });
}
async function updateLastRoute(params) {
    const { storePath, sessionKey, channel, to, accountId, threadId, ctx } = params;
    return await withSessionStoreLock(storePath, async () => {
        const store = (0, store_load_js_1.loadSessionStore)(storePath);
        const resolved = (0, store_entry_js_1.resolveSessionStoreEntry)({ store, sessionKey });
        const existing = resolved.existing;
        const now = Date.now();
        const explicitContext = (0, delivery_context_shared_js_1.normalizeDeliveryContext)(params.deliveryContext);
        const inlineContext = (0, delivery_context_shared_js_1.normalizeDeliveryContext)({
            channel,
            to,
            accountId,
            threadId,
        });
        const mergedInput = (0, delivery_context_shared_js_1.mergeDeliveryContext)(explicitContext, inlineContext);
        const explicitDeliveryContext = params.deliveryContext;
        const explicitThreadFromDeliveryContext = explicitDeliveryContext != null &&
            Object.prototype.hasOwnProperty.call(explicitDeliveryContext, "threadId")
            ? explicitDeliveryContext.threadId
            : undefined;
        const explicitThreadValue = explicitThreadFromDeliveryContext ??
            (threadId != null && threadId !== "" ? threadId : undefined);
        const explicitRouteProvided = Boolean(explicitContext?.channel ||
            explicitContext?.to ||
            inlineContext?.channel ||
            inlineContext?.to);
        const clearThreadFromFallback = explicitRouteProvided && explicitThreadValue == null;
        const fallbackContext = clearThreadFromFallback
            ? removeThreadFromDeliveryContext((0, delivery_context_shared_js_1.deliveryContextFromSession)(existing))
            : (0, delivery_context_shared_js_1.deliveryContextFromSession)(existing);
        const merged = (0, delivery_context_shared_js_1.mergeDeliveryContext)(mergedInput, fallbackContext);
        const normalized = (0, delivery_context_shared_js_1.normalizeSessionDeliveryFields)({
            deliveryContext: {
                channel: merged?.channel,
                to: merged?.to,
                accountId: merged?.accountId,
                threadId: merged?.threadId,
            },
        });
        const metaPatch = ctx
            ? (0, metadata_js_1.deriveSessionMetaPatch)({
                ctx,
                sessionKey: resolved.normalizedKey,
                existing,
                groupResolution: params.groupResolution,
            })
            : null;
        const basePatch = {
            updatedAt: Math.max(existing?.updatedAt ?? 0, now),
            deliveryContext: normalized.deliveryContext,
            lastChannel: normalized.lastChannel,
            lastTo: normalized.lastTo,
            lastAccountId: normalized.lastAccountId,
            lastThreadId: normalized.lastThreadId,
        };
        const next = (0, types_js_1.mergeSessionEntry)(existing, metaPatch ? { ...basePatch, ...metaPatch } : basePatch);
        return await persistResolvedSessionEntry({
            storePath,
            store,
            resolved,
            next,
        });
    });
}
