"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSessionStoreTtl = getSessionStoreTtl;
exports.isSessionStoreCacheEnabled = isSessionStoreCacheEnabled;
exports.clearSessionStoreCaches = clearSessionStoreCaches;
exports.invalidateSessionStoreCache = invalidateSessionStoreCache;
exports.getSerializedSessionStore = getSerializedSessionStore;
exports.setSerializedSessionStore = setSerializedSessionStore;
exports.dropSessionStoreObjectCache = dropSessionStoreObjectCache;
exports.readSessionStoreCache = readSessionStoreCache;
exports.writeSessionStoreCache = writeSessionStoreCache;
const cache_utils_js_1 = require("../cache-utils.js");
const DEFAULT_SESSION_STORE_TTL_MS = 45000; // 45 seconds (between 30-60s)
const SESSION_STORE_CACHE = (0, cache_utils_js_1.createExpiringMapCache)({
    ttlMs: getSessionStoreTtl,
});
const SESSION_STORE_SERIALIZED_CACHE = new Map();
function getSessionStoreTtl() {
    return (0, cache_utils_js_1.resolveCacheTtlMs)({
        envValue: process.env.OPENCLAW_SESSION_CACHE_TTL_MS,
        defaultTtlMs: DEFAULT_SESSION_STORE_TTL_MS,
    });
}
function isSessionStoreCacheEnabled() {
    return (0, cache_utils_js_1.isCacheEnabled)(getSessionStoreTtl());
}
function clearSessionStoreCaches() {
    SESSION_STORE_CACHE.clear();
    SESSION_STORE_SERIALIZED_CACHE.clear();
}
function invalidateSessionStoreCache(storePath) {
    SESSION_STORE_CACHE.delete(storePath);
    SESSION_STORE_SERIALIZED_CACHE.delete(storePath);
}
function getSerializedSessionStore(storePath) {
    return SESSION_STORE_SERIALIZED_CACHE.get(storePath);
}
function setSerializedSessionStore(storePath, serialized) {
    if (serialized === undefined) {
        SESSION_STORE_SERIALIZED_CACHE.delete(storePath);
        return;
    }
    SESSION_STORE_SERIALIZED_CACHE.set(storePath, serialized);
}
function dropSessionStoreObjectCache(storePath) {
    SESSION_STORE_CACHE.delete(storePath);
}
function readSessionStoreCache(params) {
    const cached = SESSION_STORE_CACHE.get(params.storePath);
    if (!cached) {
        return null;
    }
    if (params.mtimeMs !== cached.mtimeMs || params.sizeBytes !== cached.sizeBytes) {
        invalidateSessionStoreCache(params.storePath);
        return null;
    }
    return structuredClone(cached.store);
}
function writeSessionStoreCache(params) {
    SESSION_STORE_CACHE.set(params.storePath, {
        store: structuredClone(params.store),
        mtimeMs: params.mtimeMs,
        sizeBytes: params.sizeBytes,
        serialized: params.serialized,
    });
    if (params.serialized !== undefined) {
        SESSION_STORE_SERIALIZED_CACHE.set(params.storePath, params.serialized);
    }
}
