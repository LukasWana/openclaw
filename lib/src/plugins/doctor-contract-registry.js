"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectRelevantDoctorPluginIds = collectRelevantDoctorPluginIds;
exports.collectRelevantDoctorPluginIdsForTouchedPaths = collectRelevantDoctorPluginIdsForTouchedPaths;
exports.clearPluginDoctorContractRegistryCache = clearPluginDoctorContractRegistryCache;
exports.listPluginDoctorLegacyConfigRules = listPluginDoctorLegacyConfigRules;
exports.applyPluginDoctorCompatibilityMigrations = applyPluginDoctorCompatibilityMigrations;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const discovery_js_1 = require("./discovery.js");
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const roots_js_1 = require("./roots.js");
const CONTRACT_API_EXTENSIONS = [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts"];
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const RUNNING_FROM_BUILT_ARTIFACT = CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`) ||
    CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist-runtime${node_path_1.default.sep}`);
const jitiLoaders = new Map();
const doctorContractCache = new Map();
const doctorContractRecordCache = new Map();
function getJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
    });
}
function buildDoctorContractCacheKey(params) {
    return JSON.stringify({
        ...resolveDoctorContractBaseCachePayload(params),
        pluginIds: [...(params.pluginIds ?? [])].toSorted(),
    });
}
function buildDoctorContractBaseCacheKey(params) {
    return JSON.stringify(resolveDoctorContractBaseCachePayload(params));
}
function resolveDoctorContractBaseCachePayload(params) {
    const { roots, loadPaths } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    return { roots, loadPaths };
}
function resolveContractApiPath(rootDir) {
    const orderedExtensions = RUNNING_FROM_BUILT_ARTIFACT
        ? CONTRACT_API_EXTENSIONS
        : [...CONTRACT_API_EXTENSIONS.slice(3), ...CONTRACT_API_EXTENSIONS.slice(0, 3)];
    for (const extension of orderedExtensions) {
        const candidate = node_path_1.default.join(rootDir, `doctor-contract-api${extension}`);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    for (const extension of orderedExtensions) {
        const candidate = node_path_1.default.join(rootDir, `contract-api${extension}`);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}
function coerceLegacyConfigRules(value) {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.filter((entry) => {
        if (!entry || typeof entry !== "object") {
            return false;
        }
        const candidate = entry;
        return Array.isArray(candidate.path) && typeof candidate.message === "string";
    });
}
function coerceNormalizeCompatibilityConfig(value) {
    return typeof value === "function" ? value : undefined;
}
function hasLegacyElevenLabsTalkFields(raw) {
    const talk = (0, record_coerce_js_1.asNullableRecord)((0, record_coerce_js_1.asNullableRecord)(raw)?.talk);
    if (!talk) {
        return false;
    }
    return ["voiceId", "voiceAliases", "modelId", "outputFormat", "apiKey"].some((key) => Object.prototype.hasOwnProperty.call(talk, key));
}
function collectRelevantDoctorPluginIds(raw) {
    const ids = new Set();
    const root = (0, record_coerce_js_1.asNullableRecord)(raw);
    if (!root) {
        return [];
    }
    const channels = (0, record_coerce_js_1.asNullableRecord)(root.channels);
    if (channels) {
        for (const channelId of Object.keys(channels)) {
            if (channelId !== "defaults") {
                ids.add(channelId);
            }
        }
    }
    const pluginsEntries = (0, record_coerce_js_1.asNullableRecord)((0, record_coerce_js_1.asNullableRecord)(root.plugins)?.entries);
    if (pluginsEntries) {
        for (const pluginId of Object.keys(pluginsEntries)) {
            ids.add(pluginId);
        }
    }
    if (hasLegacyElevenLabsTalkFields(root)) {
        ids.add("elevenlabs");
    }
    return [...ids].toSorted();
}
function collectRelevantDoctorPluginIdsForTouchedPaths(params) {
    const root = (0, record_coerce_js_1.asNullableRecord)(params.raw);
    if (!root) {
        return [];
    }
    const ids = new Set();
    for (const touchedPath of params.touchedPaths) {
        const [first, second, third] = touchedPath;
        if (first === "channels") {
            if (!second) {
                return collectRelevantDoctorPluginIds(params.raw);
            }
            if (second !== "defaults") {
                ids.add(second);
            }
            continue;
        }
        if (first === "plugins") {
            if (second !== "entries" || !third) {
                return collectRelevantDoctorPluginIds(params.raw);
            }
            ids.add(third);
            continue;
        }
        if (first === "talk" && hasLegacyElevenLabsTalkFields(root)) {
            ids.add("elevenlabs");
        }
    }
    return [...ids].toSorted();
}
function getDoctorContractRecordCache(baseCacheKey) {
    let cache = doctorContractRecordCache.get(baseCacheKey);
    if (!cache) {
        cache = new Map();
        doctorContractRecordCache.set(baseCacheKey, cache);
    }
    return cache;
}
function loadPluginDoctorContractEntry(record, baseCacheKey) {
    const cache = getDoctorContractRecordCache(baseCacheKey);
    const cached = cache.get(record.id);
    if (cached !== undefined) {
        return cached;
    }
    const contractSource = resolveContractApiPath(record.rootDir);
    if (!contractSource) {
        cache.set(record.id, null);
        return null;
    }
    let mod;
    try {
        mod = getJiti(contractSource)(contractSource);
    }
    catch {
        cache.set(record.id, null);
        return null;
    }
    const rules = coerceLegacyConfigRules(mod.default?.legacyConfigRules ??
        mod.legacyConfigRules);
    const normalizeCompatibilityConfig = coerceNormalizeCompatibilityConfig(mod.normalizeCompatibilityConfig ??
        mod.default?.normalizeCompatibilityConfig);
    if (rules.length === 0 && !normalizeCompatibilityConfig) {
        cache.set(record.id, null);
        return null;
    }
    const entry = {
        pluginId: record.id,
        rules,
        normalizeCompatibilityConfig,
    };
    cache.set(record.id, entry);
    return entry;
}
function resolvePluginDoctorContracts(params) {
    const env = params?.env ?? process.env;
    const baseCacheKey = buildDoctorContractBaseCacheKey({
        workspaceDir: params?.workspaceDir,
        env,
    });
    const cacheKey = buildDoctorContractCacheKey({
        workspaceDir: params?.workspaceDir,
        env,
        pluginIds: params?.pluginIds,
    });
    const cached = doctorContractCache.get(cacheKey);
    if (cached) {
        return cached;
    }
    if (params?.pluginIds && params.pluginIds.length === 0) {
        doctorContractCache.set(cacheKey, []);
        return [];
    }
    const discovery = (0, discovery_js_1.discoverOpenClawPlugins)({
        workspaceDir: params?.workspaceDir,
        env,
        cache: true,
    });
    const manifestRegistry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir: params?.workspaceDir,
        env,
        cache: true,
        candidates: discovery.candidates,
        diagnostics: discovery.diagnostics,
    });
    const entries = [];
    const selectedPluginIds = params?.pluginIds ? new Set(params.pluginIds) : null;
    for (const record of manifestRegistry.plugins) {
        if (selectedPluginIds &&
            !selectedPluginIds.has(record.id) &&
            !record.channels.some((channelId) => selectedPluginIds.has(channelId)) &&
            !record.providers.some((providerId) => selectedPluginIds.has(providerId))) {
            continue;
        }
        const entry = loadPluginDoctorContractEntry(record, baseCacheKey);
        if (entry) {
            entries.push(entry);
        }
    }
    doctorContractCache.set(cacheKey, entries);
    return entries;
}
function clearPluginDoctorContractRegistryCache() {
    doctorContractCache.clear();
    doctorContractRecordCache.clear();
    jitiLoaders.clear();
}
function listPluginDoctorLegacyConfigRules(params) {
    return resolvePluginDoctorContracts(params).flatMap((entry) => entry.rules);
}
function applyPluginDoctorCompatibilityMigrations(cfg, params) {
    let nextCfg = cfg;
    const changes = [];
    for (const entry of resolvePluginDoctorContracts(params)) {
        const mutation = entry.normalizeCompatibilityConfig?.({ cfg: nextCfg });
        if (!mutation || mutation.changes.length === 0) {
            continue;
        }
        nextCfg = mutation.config;
        changes.push(...mutation.changes);
    }
    return { config: nextCfg, changes };
}
