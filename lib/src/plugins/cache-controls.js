"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PLUGIN_MANIFEST_CACHE_MS = exports.DEFAULT_PLUGIN_DISCOVERY_CACHE_MS = void 0;
exports.shouldUsePluginSnapshotCache = shouldUsePluginSnapshotCache;
exports.resolvePluginCacheMs = resolvePluginCacheMs;
exports.resolvePluginSnapshotCacheTtlMs = resolvePluginSnapshotCacheTtlMs;
exports.buildPluginSnapshotCacheEnvKey = buildPluginSnapshotCacheEnvKey;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.DEFAULT_PLUGIN_DISCOVERY_CACHE_MS = 1000;
exports.DEFAULT_PLUGIN_MANIFEST_CACHE_MS = 1000;
function shouldUsePluginSnapshotCache(env) {
    if ((0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_DISABLE_PLUGIN_DISCOVERY_CACHE)) {
        return false;
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_DISABLE_PLUGIN_MANIFEST_CACHE)) {
        return false;
    }
    const discoveryCacheMs = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_PLUGIN_DISCOVERY_CACHE_MS);
    if (discoveryCacheMs === "0") {
        return false;
    }
    const manifestCacheMs = (0, string_coerce_js_1.normalizeOptionalString)(env.OPENCLAW_PLUGIN_MANIFEST_CACHE_MS);
    if (manifestCacheMs === "0") {
        return false;
    }
    return true;
}
function resolvePluginCacheMs(rawValue, defaultMs) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(rawValue);
    if (raw === "" || raw === "0") {
        return 0;
    }
    if (!raw) {
        return defaultMs;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
        return defaultMs;
    }
    return Math.max(0, parsed);
}
function resolvePluginSnapshotCacheTtlMs(env) {
    const discoveryCacheMs = resolvePluginCacheMs(env.OPENCLAW_PLUGIN_DISCOVERY_CACHE_MS, exports.DEFAULT_PLUGIN_DISCOVERY_CACHE_MS);
    const manifestCacheMs = resolvePluginCacheMs(env.OPENCLAW_PLUGIN_MANIFEST_CACHE_MS, exports.DEFAULT_PLUGIN_MANIFEST_CACHE_MS);
    return Math.min(discoveryCacheMs, manifestCacheMs);
}
function buildPluginSnapshotCacheEnvKey(env) {
    return JSON.stringify({
        OPENCLAW_BUNDLED_PLUGINS_DIR: env.OPENCLAW_BUNDLED_PLUGINS_DIR ?? "",
        OPENCLAW_DISABLE_PLUGIN_DISCOVERY_CACHE: env.OPENCLAW_DISABLE_PLUGIN_DISCOVERY_CACHE ?? "",
        OPENCLAW_DISABLE_PLUGIN_MANIFEST_CACHE: env.OPENCLAW_DISABLE_PLUGIN_MANIFEST_CACHE ?? "",
        OPENCLAW_PLUGIN_DISCOVERY_CACHE_MS: env.OPENCLAW_PLUGIN_DISCOVERY_CACHE_MS ?? "",
        OPENCLAW_PLUGIN_MANIFEST_CACHE_MS: env.OPENCLAW_PLUGIN_MANIFEST_CACHE_MS ?? "",
        OPENCLAW_HOME: env.OPENCLAW_HOME ?? "",
        OPENCLAW_STATE_DIR: env.OPENCLAW_STATE_DIR ?? "",
        OPENCLAW_CONFIG_PATH: env.OPENCLAW_CONFIG_PATH ?? "",
        HOME: env.HOME ?? "",
        USERPROFILE: env.USERPROFILE ?? "",
        VITEST: env.VITEST ?? "",
    });
}
