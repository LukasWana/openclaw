"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.clearPluginSetupRegistryCache = clearPluginSetupRegistryCache;
exports.resolvePluginSetupRegistry = resolvePluginSetupRegistry;
exports.resolvePluginSetupProvider = resolvePluginSetupProvider;
exports.resolvePluginSetupCliBackend = resolvePluginSetupCliBackend;
exports.runPluginSetupConfigMigrations = runPluginSetupConfigMigrations;
exports.resolvePluginSetupAutoEnableReasons = resolvePluginSetupAutoEnableReasons;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const provider_id_js_1 = require("../agents/provider-id.js");
const api_builder_js_1 = require("./api-builder.js");
const config_contracts_js_1 = require("./config-contracts.js");
const discovery_js_1 = require("./discovery.js");
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const roots_js_1 = require("./roots.js");
const setup_descriptors_js_1 = require("./setup-descriptors.js");
const SETUP_API_EXTENSIONS = [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts"];
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const RUNNING_FROM_BUILT_ARTIFACT = CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`) ||
    CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist-runtime${node_path_1.default.sep}`);
const EMPTY_RUNTIME = {};
const NOOP_LOGGER = {
    info() { },
    warn() { },
    error() { },
};
const MAX_SETUP_LOOKUP_CACHE_ENTRIES = 128;
const jitiLoaders = new Map();
const setupRegistryCache = new Map();
const setupProviderCache = new Map();
const setupCliBackendCache = new Map();
let setupLookupCacheEntryCap = MAX_SETUP_LOOKUP_CACHE_ENTRIES;
exports.__testing = {
    get maxSetupLookupCacheEntries() {
        return setupLookupCacheEntryCap;
    },
    setMaxSetupLookupCacheEntriesForTest(value) {
        setupLookupCacheEntryCap =
            typeof value === "number" && Number.isFinite(value) && value > 0
                ? Math.max(1, Math.floor(value))
                : MAX_SETUP_LOOKUP_CACHE_ENTRIES;
    },
    getCacheSizes() {
        return {
            setupRegistry: setupRegistryCache.size,
            setupProvider: setupProviderCache.size,
            setupCliBackend: setupCliBackendCache.size,
        };
    },
};
function clearPluginSetupRegistryCache() {
    jitiLoaders.clear();
    setupRegistryCache.clear();
    setupProviderCache.clear();
    setupCliBackendCache.clear();
}
function getJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
    });
}
function getCachedSetupValue(cache, key) {
    if (!cache.has(key)) {
        return { hit: false };
    }
    const cached = cache.get(key);
    cache.delete(key);
    cache.set(key, cached);
    return { hit: true, value: cached };
}
function setCachedSetupValue(cache, key, value) {
    if (cache.has(key)) {
        cache.delete(key);
    }
    cache.set(key, value);
    while (cache.size > setupLookupCacheEntryCap) {
        const oldestKey = cache.keys().next().value;
        if (typeof oldestKey !== "string") {
            break;
        }
        cache.delete(oldestKey);
    }
}
function buildSetupRegistryCacheKey(params) {
    const { roots, loadPaths } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    return JSON.stringify({
        roots,
        loadPaths,
        pluginIds: params.pluginIds ? [...new Set(params.pluginIds)].toSorted() : null,
    });
}
function buildSetupProviderCacheKey(params) {
    return JSON.stringify({
        provider: (0, provider_id_js_1.normalizeProviderId)(params.provider),
        registry: buildSetupRegistryCacheKey(params),
    });
}
function buildSetupCliBackendCacheKey(params) {
    return JSON.stringify({
        backend: (0, provider_id_js_1.normalizeProviderId)(params.backend),
        registry: buildSetupRegistryCacheKey(params),
    });
}
function resolveSetupApiPath(rootDir) {
    const orderedExtensions = RUNNING_FROM_BUILT_ARTIFACT
        ? SETUP_API_EXTENSIONS
        : [...SETUP_API_EXTENSIONS.slice(3), ...SETUP_API_EXTENSIONS.slice(0, 3)];
    const findSetupApi = (candidateRootDir) => {
        for (const extension of orderedExtensions) {
            const candidate = node_path_1.default.join(candidateRootDir, `setup-api${extension}`);
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
        return null;
    };
    const direct = findSetupApi(rootDir);
    if (direct) {
        return direct;
    }
    const bundledExtensionDir = node_path_1.default.basename(rootDir);
    const repoRootCandidates = [
        node_path_1.default.resolve(node_path_1.default.dirname(CURRENT_MODULE_PATH), "..", ".."),
        process.cwd(),
    ];
    for (const repoRoot of repoRootCandidates) {
        const sourceExtensionRoot = node_path_1.default.join(repoRoot, "extensions", bundledExtensionDir);
        if (sourceExtensionRoot === rootDir) {
            continue;
        }
        const sourceFallback = findSetupApi(sourceExtensionRoot);
        if (sourceFallback) {
            return sourceFallback;
        }
    }
    return null;
}
function collectConfiguredPluginEntryIds(config) {
    const entries = config.plugins?.entries;
    if (!entries || typeof entries !== "object") {
        return [];
    }
    return Object.keys(entries)
        .map((pluginId) => pluginId.trim())
        .filter(Boolean)
        .toSorted();
}
function resolveRelevantSetupMigrationPluginIds(params) {
    const ids = new Set(collectConfiguredPluginEntryIds(params.config));
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir: params.workspaceDir,
        env: params.env,
        cache: true,
    });
    for (const plugin of registry.plugins) {
        const paths = plugin.configContracts?.compatibilityMigrationPaths;
        if (!paths?.length) {
            continue;
        }
        if (paths.some((pathPattern) => (0, config_contracts_js_1.collectPluginConfigContractMatches)({
            root: params.config,
            pathPattern,
        }).length > 0)) {
            ids.add(plugin.id);
        }
    }
    return [...ids].toSorted();
}
function resolveRegister(mod) {
    if (typeof mod === "function") {
        return { register: mod };
    }
    if (mod && typeof mod === "object" && typeof mod.register === "function") {
        return {
            definition: mod,
            register: mod.register.bind(mod),
        };
    }
    return {};
}
function ignoreAsyncSetupRegisterResult(result) {
    if (!result || typeof result.then !== "function") {
        return;
    }
    // Setup-only registration is sync-only. Swallow async rejections so they do
    // not trip the global unhandledRejection fatal path.
    void Promise.resolve(result).catch(() => undefined);
}
function matchesProvider(provider, providerId) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(providerId);
    if ((0, provider_id_js_1.normalizeProviderId)(provider.id) === normalized) {
        return true;
    }
    return [...(provider.aliases ?? []), ...(provider.hookAliases ?? [])].some((alias) => (0, provider_id_js_1.normalizeProviderId)(alias) === normalized);
}
function loadSetupManifestRegistry(params) {
    const env = params?.env ?? process.env;
    const discovery = (0, discovery_js_1.discoverOpenClawPlugins)({
        workspaceDir: params?.workspaceDir,
        env,
        cache: true,
    });
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir: params?.workspaceDir,
        env,
        cache: true,
        candidates: discovery.candidates,
        diagnostics: discovery.diagnostics,
    });
}
function findUniqueSetupManifestOwner(params) {
    const matches = params.registry.plugins.filter((entry) => params.listIds(entry).some((id) => (0, provider_id_js_1.normalizeProviderId)(id) === params.normalizedId));
    if (matches.length === 0) {
        return undefined;
    }
    // Setup lookup can execute plugin code. Refuse ambiguous ownership instead of
    // depending on manifest ordering across bundled/workspace/global sources.
    return matches.length === 1 ? matches[0] : undefined;
}
function resolvePluginSetupRegistry(params) {
    const env = params?.env ?? process.env;
    const cacheKey = buildSetupRegistryCacheKey({
        workspaceDir: params?.workspaceDir,
        env,
        pluginIds: params?.pluginIds,
    });
    const cached = getCachedSetupValue(setupRegistryCache, cacheKey);
    if (cached.hit) {
        return cached.value;
    }
    const selectedPluginIds = params?.pluginIds
        ? new Set(params.pluginIds.map((pluginId) => pluginId.trim()).filter(Boolean))
        : null;
    if (selectedPluginIds && selectedPluginIds.size === 0) {
        const empty = {
            providers: [],
            cliBackends: [],
            configMigrations: [],
            autoEnableProbes: [],
        };
        setCachedSetupValue(setupRegistryCache, cacheKey, empty);
        return empty;
    }
    const providers = [];
    const cliBackends = [];
    const configMigrations = [];
    const autoEnableProbes = [];
    const providerKeys = new Set();
    const cliBackendKeys = new Set();
    const manifestRegistry = loadSetupManifestRegistry({
        workspaceDir: params?.workspaceDir,
        env,
    });
    for (const record of manifestRegistry.plugins) {
        if (selectedPluginIds && !selectedPluginIds.has(record.id)) {
            continue;
        }
        const setupSource = record.setupSource ?? resolveSetupApiPath(record.rootDir);
        if (!setupSource) {
            continue;
        }
        let mod;
        try {
            mod = getJiti(setupSource)(setupSource);
        }
        catch {
            continue;
        }
        const resolved = resolveRegister(mod.default ?? mod);
        if (!resolved.register) {
            continue;
        }
        if (resolved.definition?.id && resolved.definition.id !== record.id) {
            continue;
        }
        const api = (0, api_builder_js_1.buildPluginApi)({
            id: record.id,
            name: record.name ?? record.id,
            version: record.version,
            description: record.description,
            source: setupSource,
            rootDir: record.rootDir,
            registrationMode: "setup-only",
            config: {},
            runtime: EMPTY_RUNTIME,
            logger: NOOP_LOGGER,
            resolvePath: (input) => input,
            handlers: {
                registerProvider(provider) {
                    const key = `${record.id}:${(0, provider_id_js_1.normalizeProviderId)(provider.id)}`;
                    if (providerKeys.has(key)) {
                        return;
                    }
                    providerKeys.add(key);
                    providers.push({
                        pluginId: record.id,
                        provider,
                    });
                },
                registerCliBackend(backend) {
                    const key = `${record.id}:${(0, provider_id_js_1.normalizeProviderId)(backend.id)}`;
                    if (cliBackendKeys.has(key)) {
                        return;
                    }
                    cliBackendKeys.add(key);
                    cliBackends.push({
                        pluginId: record.id,
                        backend,
                    });
                },
                registerConfigMigration(migrate) {
                    configMigrations.push({
                        pluginId: record.id,
                        migrate,
                    });
                },
                registerAutoEnableProbe(probe) {
                    autoEnableProbes.push({
                        pluginId: record.id,
                        probe,
                    });
                },
            },
        });
        try {
            const result = resolved.register(api);
            if (result && typeof result.then === "function") {
                // Keep setup registration sync-only.
                ignoreAsyncSetupRegisterResult(result);
            }
        }
        catch {
            continue;
        }
    }
    const registry = {
        providers,
        cliBackends,
        configMigrations,
        autoEnableProbes,
    };
    setCachedSetupValue(setupRegistryCache, cacheKey, registry);
    return registry;
}
function resolvePluginSetupProvider(params) {
    const cacheKey = buildSetupProviderCacheKey(params);
    const cached = getCachedSetupValue(setupProviderCache, cacheKey);
    if (cached.hit) {
        return cached.value ?? undefined;
    }
    const env = params.env ?? process.env;
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const manifestRegistry = loadSetupManifestRegistry({
        workspaceDir: params.workspaceDir,
        env,
    });
    const record = findUniqueSetupManifestOwner({
        registry: manifestRegistry,
        normalizedId: normalizedProvider,
        listIds: setup_descriptors_js_1.listSetupProviderIds,
    });
    if (!record) {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    const setupSource = record.setupSource ?? resolveSetupApiPath(record.rootDir);
    if (!setupSource) {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    let mod;
    try {
        mod = getJiti(setupSource)(setupSource);
    }
    catch {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    const resolved = resolveRegister(mod.default ?? mod);
    if (!resolved.register) {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    if (resolved.definition?.id && resolved.definition.id !== record.id) {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    let matchedProvider;
    const localProviderKeys = new Set();
    const api = (0, api_builder_js_1.buildPluginApi)({
        id: record.id,
        name: record.name ?? record.id,
        version: record.version,
        description: record.description,
        source: setupSource,
        rootDir: record.rootDir,
        registrationMode: "setup-only",
        config: {},
        runtime: EMPTY_RUNTIME,
        logger: NOOP_LOGGER,
        resolvePath: (input) => input,
        handlers: {
            registerProvider(provider) {
                const key = (0, provider_id_js_1.normalizeProviderId)(provider.id);
                if (localProviderKeys.has(key)) {
                    return;
                }
                localProviderKeys.add(key);
                if (matchesProvider(provider, normalizedProvider)) {
                    matchedProvider = provider;
                }
            },
            registerConfigMigration() { },
            registerAutoEnableProbe() { },
        },
    });
    try {
        const result = resolved.register(api);
        if (result && typeof result.then === "function") {
            // Keep setup registration sync-only.
            ignoreAsyncSetupRegisterResult(result);
        }
    }
    catch {
        setCachedSetupValue(setupProviderCache, cacheKey, null);
        return undefined;
    }
    setCachedSetupValue(setupProviderCache, cacheKey, matchedProvider ?? null);
    return matchedProvider;
}
function resolvePluginSetupCliBackend(params) {
    const cacheKey = buildSetupCliBackendCacheKey(params);
    const cached = getCachedSetupValue(setupCliBackendCache, cacheKey);
    if (cached.hit) {
        return cached.value ?? undefined;
    }
    const normalized = (0, provider_id_js_1.normalizeProviderId)(params.backend);
    const env = params.env ?? process.env;
    // Narrow setup lookup from manifest-owned descriptors before executing any
    // plugin setup module. This avoids booting every setup-api just to find one
    // backend owner.
    const manifestRegistry = loadSetupManifestRegistry({
        workspaceDir: params.workspaceDir,
        env,
    });
    const record = findUniqueSetupManifestOwner({
        registry: manifestRegistry,
        normalizedId: normalized,
        listIds: setup_descriptors_js_1.listSetupCliBackendIds,
    });
    if (!record) {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    const setupSource = record.setupSource ?? resolveSetupApiPath(record.rootDir);
    if (!setupSource) {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    let mod;
    try {
        mod = getJiti(setupSource)(setupSource);
    }
    catch {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    const resolved = resolveRegister(mod.default ?? mod);
    if (!resolved.register) {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    if (resolved.definition?.id && resolved.definition.id !== record.id) {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    let matchedBackend;
    const localBackendKeys = new Set();
    const api = (0, api_builder_js_1.buildPluginApi)({
        id: record.id,
        name: record.name ?? record.id,
        version: record.version,
        description: record.description,
        source: setupSource,
        rootDir: record.rootDir,
        registrationMode: "setup-only",
        config: {},
        runtime: EMPTY_RUNTIME,
        logger: NOOP_LOGGER,
        resolvePath: (input) => input,
        handlers: {
            registerProvider() { },
            registerConfigMigration() { },
            registerAutoEnableProbe() { },
            registerCliBackend(backend) {
                const key = (0, provider_id_js_1.normalizeProviderId)(backend.id);
                if (localBackendKeys.has(key)) {
                    return;
                }
                localBackendKeys.add(key);
                if (key === normalized) {
                    matchedBackend = backend;
                }
            },
        },
    });
    try {
        const result = resolved.register(api);
        if (result && typeof result.then === "function") {
            // Keep setup registration sync-only.
            ignoreAsyncSetupRegisterResult(result);
        }
    }
    catch {
        setCachedSetupValue(setupCliBackendCache, cacheKey, null);
        return undefined;
    }
    const resolvedEntry = matchedBackend ? { pluginId: record.id, backend: matchedBackend } : null;
    setCachedSetupValue(setupCliBackendCache, cacheKey, resolvedEntry);
    return resolvedEntry ?? undefined;
}
function runPluginSetupConfigMigrations(params) {
    let next = params.config;
    const changes = [];
    const pluginIds = resolveRelevantSetupMigrationPluginIds(params);
    if (pluginIds.length === 0) {
        return { config: next, changes };
    }
    for (const entry of resolvePluginSetupRegistry({
        workspaceDir: params.workspaceDir,
        env: params.env,
        pluginIds,
    }).configMigrations) {
        const migration = entry.migrate(next);
        if (!migration || migration.changes.length === 0) {
            continue;
        }
        next = migration.config;
        changes.push(...migration.changes);
    }
    return { config: next, changes };
}
function resolvePluginSetupAutoEnableReasons(params) {
    const env = params.env ?? process.env;
    const reasons = [];
    const seen = new Set();
    for (const entry of resolvePluginSetupRegistry({
        workspaceDir: params.workspaceDir,
        env,
    }).autoEnableProbes) {
        const raw = entry.probe({
            config: params.config,
            env,
        });
        const values = Array.isArray(raw) ? raw : raw ? [raw] : [];
        for (const reason of values) {
            const normalized = reason.trim();
            if (!normalized) {
                continue;
            }
            const key = `${entry.pluginId}:${normalized}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            reasons.push({
                pluginId: entry.pluginId,
                reason: normalized,
            });
        }
    }
    return reasons;
}
