"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDedupeCache = createDedupeCache;
exports.resolveGlobalDedupeCache = resolveGlobalDedupeCache;
const global_singleton_js_1 = require("../shared/global-singleton.js");
const map_size_js_1 = require("./map-size.js");
function createDedupeCache(options) {
    const ttlMs = Math.max(0, options.ttlMs);
    const maxSize = Math.max(0, Math.floor(options.maxSize));
    const cache = new Map();
    const touch = (key, now) => {
        cache.delete(key);
        cache.set(key, now);
    };
    const prune = (now) => {
        const cutoff = ttlMs > 0 ? now - ttlMs : undefined;
        if (cutoff !== undefined) {
            for (const [entryKey, entryTs] of cache) {
                if (entryTs < cutoff) {
                    cache.delete(entryKey);
                }
            }
        }
        if (maxSize <= 0) {
            cache.clear();
            return;
        }
        (0, map_size_js_1.pruneMapToMaxSize)(cache, maxSize);
    };
    const hasUnexpired = (key, now, touchOnRead) => {
        const existing = cache.get(key);
        if (existing === undefined) {
            return false;
        }
        if (ttlMs > 0 && now - existing >= ttlMs) {
            cache.delete(key);
            return false;
        }
        if (touchOnRead) {
            touch(key, now);
        }
        return true;
    };
    return {
        check: (key, now = Date.now()) => {
            if (!key) {
                return false;
            }
            if (hasUnexpired(key, now, true)) {
                return true;
            }
            touch(key, now);
            prune(now);
            return false;
        },
        peek: (key, now = Date.now()) => {
            if (!key) {
                return false;
            }
            return hasUnexpired(key, now, false);
        },
        delete: (key) => {
            if (!key) {
                return;
            }
            cache.delete(key);
        },
        clear: () => {
            cache.clear();
        },
        size: () => cache.size,
    };
}
function resolveGlobalDedupeCache(key, options) {
    return (0, global_singleton_js_1.resolveGlobalSingleton)(key, () => createDedupeCache(options));
}
