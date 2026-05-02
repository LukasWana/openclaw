"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSessionStore = normalizeSessionStore;
exports.loadSessionStore = loadSessionStore;
const node_fs_1 = __importDefault(require("node:fs"));
const delivery_context_shared_js_1 = require("../../utils/delivery-context.shared.js");
const cache_utils_js_1 = require("../cache-utils.js");
const store_cache_js_1 = require("./store-cache.js");
const store_migrations_js_1 = require("./store-migrations.js");
const types_js_1 = require("./types.js");
function isSessionStoreRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function normalizeSessionEntryDelivery(entry) {
    const normalized = (0, delivery_context_shared_js_1.normalizeSessionDeliveryFields)({
        channel: entry.channel,
        lastChannel: entry.lastChannel,
        lastTo: entry.lastTo,
        lastAccountId: entry.lastAccountId,
        lastThreadId: entry.lastThreadId ?? entry.deliveryContext?.threadId ?? entry.origin?.threadId,
        deliveryContext: entry.deliveryContext,
    });
    const nextDelivery = normalized.deliveryContext;
    const sameDelivery = (entry.deliveryContext?.channel ?? undefined) === nextDelivery?.channel &&
        (entry.deliveryContext?.to ?? undefined) === nextDelivery?.to &&
        (entry.deliveryContext?.accountId ?? undefined) === nextDelivery?.accountId &&
        (entry.deliveryContext?.threadId ?? undefined) === nextDelivery?.threadId;
    const sameLast = entry.lastChannel === normalized.lastChannel &&
        entry.lastTo === normalized.lastTo &&
        entry.lastAccountId === normalized.lastAccountId &&
        entry.lastThreadId === normalized.lastThreadId;
    if (sameDelivery && sameLast) {
        return entry;
    }
    return {
        ...entry,
        deliveryContext: nextDelivery,
        lastChannel: normalized.lastChannel,
        lastTo: normalized.lastTo,
        lastAccountId: normalized.lastAccountId,
        lastThreadId: normalized.lastThreadId,
    };
}
function normalizeSessionStore(store) {
    for (const [key, entry] of Object.entries(store)) {
        if (!entry) {
            continue;
        }
        const normalized = normalizeSessionEntryDelivery((0, types_js_1.normalizeSessionRuntimeModelFields)(entry));
        if (normalized !== entry) {
            store[key] = normalized;
        }
    }
}
function loadSessionStore(storePath, opts = {}) {
    if (!opts.skipCache && (0, store_cache_js_1.isSessionStoreCacheEnabled)()) {
        const currentFileStat = (0, cache_utils_js_1.getFileStatSnapshot)(storePath);
        const cached = (0, store_cache_js_1.readSessionStoreCache)({
            storePath,
            mtimeMs: currentFileStat?.mtimeMs,
            sizeBytes: currentFileStat?.sizeBytes,
        });
        if (cached) {
            return cached;
        }
    }
    // Retry a few times on Windows because readers can briefly observe empty or
    // transiently invalid content while another process is swapping the file.
    let store = {};
    let fileStat = (0, cache_utils_js_1.getFileStatSnapshot)(storePath);
    let mtimeMs = fileStat?.mtimeMs;
    let serializedFromDisk;
    const maxReadAttempts = process.platform === "win32" ? 3 : 1;
    const retryBuf = maxReadAttempts > 1 ? new Int32Array(new SharedArrayBuffer(4)) : undefined;
    for (let attempt = 0; attempt < maxReadAttempts; attempt += 1) {
        try {
            const raw = node_fs_1.default.readFileSync(storePath, "utf-8");
            if (raw.length === 0 && attempt < maxReadAttempts - 1) {
                Atomics.wait(retryBuf, 0, 0, 50);
                continue;
            }
            const parsed = JSON.parse(raw);
            if (isSessionStoreRecord(parsed)) {
                store = parsed;
                serializedFromDisk = raw;
            }
            fileStat = (0, cache_utils_js_1.getFileStatSnapshot)(storePath) ?? fileStat;
            mtimeMs = fileStat?.mtimeMs;
            break;
        }
        catch {
            if (attempt < maxReadAttempts - 1) {
                Atomics.wait(retryBuf, 0, 0, 50);
                continue;
            }
        }
    }
    if (serializedFromDisk !== undefined) {
        (0, store_cache_js_1.setSerializedSessionStore)(storePath, serializedFromDisk);
    }
    else {
        (0, store_cache_js_1.setSerializedSessionStore)(storePath, undefined);
    }
    (0, store_migrations_js_1.applySessionStoreMigrations)(store);
    normalizeSessionStore(store);
    if (!opts.skipCache && (0, store_cache_js_1.isSessionStoreCacheEnabled)()) {
        (0, store_cache_js_1.writeSessionStoreCache)({
            storePath,
            store,
            mtimeMs,
            sizeBytes: fileStat?.sizeBytes,
            serialized: serializedFromDisk,
        });
    }
    return structuredClone(store);
}
