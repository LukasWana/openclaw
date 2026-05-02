"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionManagerCache = createSessionManagerCache;
exports.trackSessionManagerAccess = trackSessionManagerAccess;
exports.isSessionManagerCached = isSessionManagerCached;
exports.prewarmSessionFile = prewarmSessionFile;
const node_buffer_1 = require("node:buffer");
const promises_1 = __importDefault(require("node:fs/promises"));
const cache_utils_js_1 = require("../../config/cache-utils.js");
const DEFAULT_SESSION_MANAGER_TTL_MS = 45000; // 45 seconds
const MIN_SESSION_MANAGER_CACHE_PRUNE_INTERVAL_MS = 1000;
const MAX_SESSION_MANAGER_CACHE_PRUNE_INTERVAL_MS = 30000;
function getSessionManagerTtl() {
    return (0, cache_utils_js_1.resolveCacheTtlMs)({
        envValue: process.env.OPENCLAW_SESSION_MANAGER_CACHE_TTL_MS,
        defaultTtlMs: DEFAULT_SESSION_MANAGER_TTL_MS,
    });
}
function resolveSessionManagerCachePruneInterval(ttlMs) {
    return Math.min(Math.max(ttlMs, MIN_SESSION_MANAGER_CACHE_PRUNE_INTERVAL_MS), MAX_SESSION_MANAGER_CACHE_PRUNE_INTERVAL_MS);
}
function createSessionManagerCache(options) {
    const getTtlMs = () => typeof options?.ttlMs === "function"
        ? options.ttlMs()
        : (options?.ttlMs ?? getSessionManagerTtl());
    const cache = (0, cache_utils_js_1.createExpiringMapCache)({
        ttlMs: getTtlMs,
        pruneIntervalMs: resolveSessionManagerCachePruneInterval,
        clock: options?.clock,
    });
    const fsModule = options?.fsModule ?? promises_1.default;
    return {
        clear: () => {
            cache.clear();
        },
        isSessionManagerCached: (sessionFile) => cache.get(sessionFile) === true,
        keys: () => cache.keys(),
        prewarmSessionFile: async (sessionFile) => {
            if (!(0, cache_utils_js_1.isCacheEnabled)(getTtlMs())) {
                return;
            }
            if (cache.get(sessionFile) === true) {
                return;
            }
            try {
                // Read a small chunk to encourage OS page cache warmup.
                const handle = await fsModule.open(sessionFile, "r");
                try {
                    const buffer = node_buffer_1.Buffer.alloc(4096);
                    await handle.read(buffer, 0, buffer.length, 0);
                }
                finally {
                    await handle.close();
                }
                cache.set(sessionFile, true);
            }
            catch {
                // File doesn't exist yet, SessionManager will create it
            }
        },
        trackSessionManagerAccess: (sessionFile) => {
            cache.set(sessionFile, true);
        },
    };
}
const sessionManagerCache = createSessionManagerCache();
function trackSessionManagerAccess(sessionFile) {
    sessionManagerCache.trackSessionManagerAccess(sessionFile);
}
function isSessionManagerCached(sessionFile) {
    return sessionManagerCache.isSessionManagerCached(sessionFile);
}
async function prewarmSessionFile(sessionFile) {
    await sessionManagerCache.prewarmSessionFile(sessionFile);
}
