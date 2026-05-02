"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMaintenanceConfigFromInput = resolveMaintenanceConfigFromInput;
exports.resolveMaintenanceConfig = resolveMaintenanceConfig;
exports.pruneStaleEntries = pruneStaleEntries;
exports.getActiveSessionMaintenanceWarning = getActiveSessionMaintenanceWarning;
exports.capEntryCount = capEntryCount;
exports.rotateSessionFile = rotateSessionFile;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const parse_bytes_js_1 = require("../../cli/parse-bytes.js");
const parse_duration_js_1 = require("../../cli/parse-duration.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const config_js_1 = require("../config.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("sessions/store");
const DEFAULT_SESSION_PRUNE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const DEFAULT_SESSION_MAX_ENTRIES = 500;
const DEFAULT_SESSION_ROTATE_BYTES = 10485760; // 10 MB
const DEFAULT_SESSION_MAINTENANCE_MODE = "warn";
const DEFAULT_SESSION_DISK_BUDGET_HIGH_WATER_RATIO = 0.8;
function resolvePruneAfterMs(maintenance) {
    const raw = maintenance?.pruneAfter ?? maintenance?.pruneDays;
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw);
    if (!normalized) {
        return DEFAULT_SESSION_PRUNE_AFTER_MS;
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(normalized, { defaultUnit: "d" });
    }
    catch {
        return DEFAULT_SESSION_PRUNE_AFTER_MS;
    }
}
function resolveRotateBytes(maintenance) {
    const raw = maintenance?.rotateBytes;
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw);
    if (!normalized) {
        return DEFAULT_SESSION_ROTATE_BYTES;
    }
    try {
        return (0, parse_bytes_js_1.parseByteSize)(normalized, { defaultUnit: "b" });
    }
    catch {
        return DEFAULT_SESSION_ROTATE_BYTES;
    }
}
function resolveResetArchiveRetentionMs(maintenance, pruneAfterMs) {
    const raw = maintenance?.resetArchiveRetention;
    if (raw === false) {
        return null;
    }
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw);
    if (!normalized) {
        return pruneAfterMs;
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(normalized, { defaultUnit: "d" });
    }
    catch {
        return pruneAfterMs;
    }
}
function resolveMaxDiskBytes(maintenance) {
    const raw = maintenance?.maxDiskBytes;
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw);
    if (!normalized) {
        return null;
    }
    try {
        return (0, parse_bytes_js_1.parseByteSize)(normalized, { defaultUnit: "b" });
    }
    catch {
        return null;
    }
}
function resolveHighWaterBytes(maintenance, maxDiskBytes) {
    const computeDefault = () => {
        if (maxDiskBytes == null) {
            return null;
        }
        if (maxDiskBytes <= 0) {
            return 0;
        }
        return Math.max(1, Math.min(maxDiskBytes, Math.floor(maxDiskBytes * DEFAULT_SESSION_DISK_BUDGET_HIGH_WATER_RATIO)));
    };
    if (maxDiskBytes == null) {
        return null;
    }
    const raw = maintenance?.highWaterBytes;
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw);
    if (!normalized) {
        return computeDefault();
    }
    try {
        const parsed = (0, parse_bytes_js_1.parseByteSize)(normalized, { defaultUnit: "b" });
        return Math.min(parsed, maxDiskBytes);
    }
    catch {
        return computeDefault();
    }
}
/**
 * Resolve maintenance settings from openclaw.json (`session.maintenance`).
 * Falls back to built-in defaults when config is missing or unset.
 */
function resolveMaintenanceConfigFromInput(maintenance) {
    const pruneAfterMs = resolvePruneAfterMs(maintenance);
    const maxDiskBytes = resolveMaxDiskBytes(maintenance);
    return {
        mode: maintenance?.mode ?? DEFAULT_SESSION_MAINTENANCE_MODE,
        pruneAfterMs,
        maxEntries: maintenance?.maxEntries ?? DEFAULT_SESSION_MAX_ENTRIES,
        rotateBytes: resolveRotateBytes(maintenance),
        resetArchiveRetentionMs: resolveResetArchiveRetentionMs(maintenance, pruneAfterMs),
        maxDiskBytes,
        highWaterBytes: resolveHighWaterBytes(maintenance, maxDiskBytes),
    };
}
function resolveMaintenanceConfig() {
    let maintenance;
    try {
        maintenance = (0, config_js_1.loadConfig)().session?.maintenance;
    }
    catch {
        // Config may not be available (e.g. in tests). Use defaults.
    }
    return resolveMaintenanceConfigFromInput(maintenance);
}
/**
 * Remove entries whose `updatedAt` is older than the configured threshold.
 * Entries without `updatedAt` are kept (cannot determine staleness).
 * Mutates `store` in-place.
 */
function pruneStaleEntries(store, overrideMaxAgeMs, opts = {}) {
    const maxAgeMs = overrideMaxAgeMs ?? resolveMaintenanceConfig().pruneAfterMs;
    const cutoffMs = Date.now() - maxAgeMs;
    let pruned = 0;
    for (const [key, entry] of Object.entries(store)) {
        if (entry?.updatedAt != null && entry.updatedAt < cutoffMs) {
            opts.onPruned?.({ key, entry });
            delete store[key];
            pruned++;
        }
    }
    if (pruned > 0 && opts.log !== false) {
        log.info("pruned stale session entries", { pruned, maxAgeMs });
    }
    return pruned;
}
function getEntryUpdatedAt(entry) {
    return entry?.updatedAt ?? Number.NEGATIVE_INFINITY;
}
function getActiveSessionMaintenanceWarning(params) {
    const activeSessionKey = params.activeSessionKey.trim();
    if (!activeSessionKey) {
        return null;
    }
    const activeEntry = params.store[activeSessionKey];
    if (!activeEntry) {
        return null;
    }
    const now = params.nowMs ?? Date.now();
    const cutoffMs = now - params.pruneAfterMs;
    const wouldPrune = activeEntry.updatedAt != null ? activeEntry.updatedAt < cutoffMs : false;
    const keys = Object.keys(params.store);
    const wouldCap = keys.length > params.maxEntries &&
        keys
            .toSorted((a, b) => getEntryUpdatedAt(params.store[b]) - getEntryUpdatedAt(params.store[a]))
            .slice(params.maxEntries)
            .includes(activeSessionKey);
    if (!wouldPrune && !wouldCap) {
        return null;
    }
    return {
        activeSessionKey,
        activeUpdatedAt: activeEntry.updatedAt,
        totalEntries: keys.length,
        pruneAfterMs: params.pruneAfterMs,
        maxEntries: params.maxEntries,
        wouldPrune,
        wouldCap,
    };
}
/**
 * Cap the store to the N most recently updated entries.
 * Entries without `updatedAt` are sorted last (removed first when over limit).
 * Mutates `store` in-place.
 */
function capEntryCount(store, overrideMax, opts = {}) {
    const maxEntries = overrideMax ?? resolveMaintenanceConfig().maxEntries;
    const keys = Object.keys(store);
    if (keys.length <= maxEntries) {
        return 0;
    }
    // Sort by updatedAt descending; entries without updatedAt go to the end (removed first).
    const sorted = keys.toSorted((a, b) => {
        const aTime = getEntryUpdatedAt(store[a]);
        const bTime = getEntryUpdatedAt(store[b]);
        return bTime - aTime;
    });
    const toRemove = sorted.slice(maxEntries);
    for (const key of toRemove) {
        const entry = store[key];
        if (entry) {
            opts.onCapped?.({ key, entry });
        }
        delete store[key];
    }
    if (opts.log !== false) {
        log.info("capped session entry count", { removed: toRemove.length, maxEntries });
    }
    return toRemove.length;
}
async function getSessionFileSize(storePath) {
    try {
        const stat = await node_fs_1.default.promises.stat(storePath);
        return stat.size;
    }
    catch {
        return null;
    }
}
/**
 * Rotate the sessions file if it exceeds the configured size threshold.
 * Renames the current file to `sessions.json.bak.{timestamp}` and cleans up
 * old rotation backups, keeping only the 3 most recent `.bak.*` files.
 */
async function rotateSessionFile(storePath, overrideBytes) {
    const maxBytes = overrideBytes ?? resolveMaintenanceConfig().rotateBytes;
    // Check current file size (file may not exist yet).
    const fileSize = await getSessionFileSize(storePath);
    if (fileSize == null) {
        return false;
    }
    if (fileSize <= maxBytes) {
        return false;
    }
    // Rotate: rename current file to .bak.{timestamp}
    const backupPath = `${storePath}.bak.${Date.now()}`;
    try {
        await node_fs_1.default.promises.rename(storePath, backupPath);
        log.info("rotated session store file", {
            backupPath: node_path_1.default.basename(backupPath),
            sizeBytes: fileSize,
        });
    }
    catch {
        // If rename fails (e.g. file disappeared), skip rotation.
        return false;
    }
    // Clean up old backups — keep only the 3 most recent .bak.* files.
    try {
        const dir = node_path_1.default.dirname(storePath);
        const baseName = node_path_1.default.basename(storePath);
        const files = await node_fs_1.default.promises.readdir(dir);
        const backups = files
            .filter((f) => f.startsWith(`${baseName}.bak.`))
            .toSorted()
            .toReversed();
        const maxBackups = 3;
        if (backups.length > maxBackups) {
            const toDelete = backups.slice(maxBackups);
            for (const old of toDelete) {
                await node_fs_1.default.promises.unlink(node_path_1.default.join(dir, old)).catch(() => undefined);
            }
            log.info("cleaned up old session store backups", { deleted: toDelete.length });
        }
    }
    catch {
        // Best-effort cleanup; don't fail the write.
    }
    return true;
}
