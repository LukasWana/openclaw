"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearPluginManifestRegistryCache = void 0;
exports.resolveManifestContractPluginIds = resolveManifestContractPluginIds;
exports.resolveManifestContractPluginIdsByCompatibilityRuntimePath = resolveManifestContractPluginIdsByCompatibilityRuntimePath;
exports.resolveManifestContractOwnerPluginId = resolveManifestContractOwnerPluginId;
exports.loadPluginManifestRegistry = loadPluginManifestRegistry;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const utils_js_1 = require("../utils.js");
const version_js_1 = require("../version.js");
const bundle_manifest_js_1 = require("./bundle-manifest.js");
const config_policy_js_1 = require("./config-policy.js");
const discovery_js_1 = require("./discovery.js");
const manifest_registry_state_js_1 = require("./manifest-registry-state.js");
const manifest_js_1 = require("./manifest.js");
const min_host_version_js_1 = require("./min-host-version.js");
const path_safety_js_1 = require("./path-safety.js");
const roots_js_1 = require("./roots.js");
// Canonicalize identical physical plugin roots with the most explicit source.
// This only applies when multiple candidates resolve to the same on-disk plugin.
const PLUGIN_ORIGIN_RANK = {
    config: 0,
    workspace: 1,
    global: 2,
    bundled: 3,
};
const registryCache = manifest_registry_state_js_1.pluginManifestRegistryCache;
// Keep a short cache window to collapse bursty reloads during startup flows.
const DEFAULT_MANIFEST_CACHE_MS = 1000;
var manifest_registry_state_js_2 = require("./manifest-registry-state.js");
Object.defineProperty(exports, "clearPluginManifestRegistryCache", { enumerable: true, get: function () { return manifest_registry_state_js_2.clearPluginManifestRegistryCache; } });
function listContractValues(plugin, contract) {
    return plugin.contracts?.[contract] ?? [];
}
function resolveManifestContractPluginIds(params) {
    const onlyPluginIdSet = params.onlyPluginIds && params.onlyPluginIds.length > 0 ? new Set(params.onlyPluginIds) : null;
    return loadPluginManifestRegistry({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => (!params.origin || plugin.origin === params.origin) &&
        (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)) &&
        listContractValues(plugin, params.contract).length > 0)
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveManifestContractPluginIdsByCompatibilityRuntimePath(params) {
    const normalizedPath = params.path?.trim();
    if (!normalizedPath) {
        return [];
    }
    return loadPluginManifestRegistry({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => (!params.origin || plugin.origin === params.origin) &&
        listContractValues(plugin, params.contract).length > 0 &&
        (plugin.configContracts?.compatibilityRuntimePaths ?? []).includes(normalizedPath))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveManifestContractOwnerPluginId(params) {
    const normalizedValue = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.value);
    if (!normalizedValue) {
        return undefined;
    }
    return loadPluginManifestRegistry({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    }).plugins.find((plugin) => (!params.origin || plugin.origin === params.origin) &&
        listContractValues(plugin, params.contract).some((candidate) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(candidate) === normalizedValue))?.id;
}
function resolveManifestCacheMs(env) {
    const raw = env.OPENCLAW_PLUGIN_MANIFEST_CACHE_MS?.trim();
    if (raw === "" || raw === "0") {
        return 0;
    }
    if (!raw) {
        return DEFAULT_MANIFEST_CACHE_MS;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
        return DEFAULT_MANIFEST_CACHE_MS;
    }
    return Math.max(0, parsed);
}
function shouldUseManifestCache(env) {
    const disabled = env.OPENCLAW_DISABLE_PLUGIN_MANIFEST_CACHE?.trim();
    if (disabled) {
        return false;
    }
    return resolveManifestCacheMs(env) > 0;
}
function buildCacheKey(params) {
    const { roots, loadPaths } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        loadPaths: params.plugins.loadPaths,
        env: params.env,
    });
    const workspaceKey = roots.workspace ?? "";
    const configExtensionsRoot = roots.global;
    const bundledRoot = roots.stock ?? "";
    const runtimeServiceVersion = (0, version_js_1.resolveCompatibilityHostVersion)(params.env);
    // The manifest registry only depends on where plugins are discovered from (workspace + load paths).
    // It does not depend on allow/deny/entries enable-state, so exclude those for higher cache hit rates.
    return `${workspaceKey}::${configExtensionsRoot}::${bundledRoot}::${runtimeServiceVersion}::${JSON.stringify(loadPaths)}`;
}
function safeStatMtimeMs(filePath) {
    try {
        return node_fs_1.default.statSync(filePath).mtimeMs;
    }
    catch {
        return null;
    }
}
function normalizePreferredPluginIds(raw) {
    return (0, string_normalization_js_1.normalizeOptionalTrimmedStringList)(raw);
}
function mergePackageChannelMetaIntoChannelConfigs(params) {
    const channelId = params.packageChannel?.id?.trim();
    if (!channelId || !params.channelConfigs?.[channelId]) {
        return params.channelConfigs;
    }
    const existing = params.channelConfigs[channelId];
    const label = existing.label ?? (0, string_coerce_js_1.normalizeOptionalString)(params.packageChannel?.label) ?? "";
    const description = existing.description ?? (0, string_coerce_js_1.normalizeOptionalString)(params.packageChannel?.blurb) ?? "";
    const preferOver = existing.preferOver ?? normalizePreferredPluginIds(params.packageChannel?.preferOver);
    return {
        ...params.channelConfigs,
        [channelId]: {
            ...existing,
            ...(label ? { label } : {}),
            ...(description ? { description } : {}),
            ...(preferOver?.length ? { preferOver } : {}),
        },
    };
}
function buildRecord(params) {
    const channelConfigs = mergePackageChannelMetaIntoChannelConfigs({
        channelConfigs: params.manifest.channelConfigs,
        packageChannel: params.candidate.packageManifest?.channel,
    });
    return {
        id: params.manifest.id,
        name: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.name) ?? params.candidate.packageName,
        description: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.description) ?? params.candidate.packageDescription,
        version: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.version) ?? params.candidate.packageVersion,
        enabledByDefault: params.manifest.enabledByDefault === true ? true : undefined,
        autoEnableWhenConfiguredProviders: params.manifest.autoEnableWhenConfiguredProviders,
        legacyPluginIds: params.manifest.legacyPluginIds,
        format: params.candidate.format ?? "openclaw",
        bundleFormat: params.candidate.bundleFormat,
        kind: params.manifest.kind,
        channels: params.manifest.channels ?? [],
        providers: params.manifest.providers ?? [],
        providerDiscoverySource: params.manifest.providerDiscoveryEntry
            ? node_path_1.default.resolve(params.candidate.rootDir, params.manifest.providerDiscoveryEntry)
            : undefined,
        modelSupport: params.manifest.modelSupport,
        cliBackends: params.manifest.cliBackends ?? [],
        commandAliases: params.manifest.commandAliases,
        providerAuthEnvVars: params.manifest.providerAuthEnvVars,
        providerAuthAliases: params.manifest.providerAuthAliases,
        channelEnvVars: params.manifest.channelEnvVars,
        providerAuthChoices: params.manifest.providerAuthChoices,
        activation: params.manifest.activation,
        setup: params.manifest.setup,
        qaRunners: params.manifest.qaRunners,
        skills: params.manifest.skills ?? [],
        settingsFiles: [],
        hooks: [],
        origin: params.candidate.origin,
        workspaceDir: params.candidate.workspaceDir,
        rootDir: params.candidate.rootDir,
        source: params.candidate.source,
        setupSource: params.candidate.setupSource,
        startupDeferConfiguredChannelFullLoadUntilAfterListen: params.candidate.packageManifest?.startup?.deferConfiguredChannelFullLoadUntilAfterListen ===
            true,
        manifestPath: params.manifestPath,
        schemaCacheKey: params.schemaCacheKey,
        configSchema: params.configSchema,
        configUiHints: params.manifest.uiHints,
        contracts: params.manifest.contracts,
        configContracts: params.manifest.configContracts,
        channelConfigs,
        ...(params.candidate.packageManifest?.channel?.id
            ? {
                channelCatalogMeta: {
                    id: params.candidate.packageManifest.channel.id,
                    ...(typeof params.candidate.packageManifest.channel.label === "string"
                        ? { label: params.candidate.packageManifest.channel.label }
                        : {}),
                    ...(typeof params.candidate.packageManifest.channel.blurb === "string"
                        ? { blurb: params.candidate.packageManifest.channel.blurb }
                        : {}),
                    ...(params.candidate.packageManifest.channel.preferOver
                        ? { preferOver: params.candidate.packageManifest.channel.preferOver }
                        : {}),
                },
            }
            : {}),
    };
}
function buildBundleRecord(params) {
    return {
        id: params.manifest.id,
        name: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.name) ?? params.candidate.idHint,
        description: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.description),
        version: (0, string_coerce_js_1.normalizeOptionalString)(params.manifest.version),
        format: "bundle",
        bundleFormat: params.candidate.bundleFormat,
        bundleCapabilities: params.manifest.capabilities,
        channels: [],
        providers: [],
        cliBackends: [],
        skills: params.manifest.skills ?? [],
        settingsFiles: params.manifest.settingsFiles ?? [],
        hooks: params.manifest.hooks ?? [],
        origin: params.candidate.origin,
        workspaceDir: params.candidate.workspaceDir,
        rootDir: params.candidate.rootDir,
        source: params.candidate.source,
        manifestPath: params.manifestPath,
        schemaCacheKey: undefined,
        configSchema: undefined,
        configUiHints: undefined,
        configContracts: undefined,
        channelConfigs: undefined,
    };
}
function matchesInstalledPluginRecord(params) {
    if (params.candidate.origin !== "global") {
        return false;
    }
    const record = params.config?.plugins?.installs?.[params.pluginId];
    if (!record) {
        return false;
    }
    const candidateSource = (0, utils_js_1.resolveUserPath)(params.candidate.source, params.env);
    const trackedPaths = [record.installPath, record.sourcePath]
        .filter((entry) => typeof entry === "string" && entry.trim().length > 0)
        .map((entry) => (0, utils_js_1.resolveUserPath)(entry, params.env));
    if (trackedPaths.length === 0) {
        return false;
    }
    return trackedPaths.some((trackedPath) => {
        return candidateSource === trackedPath || (0, path_safety_js_1.isPathInside)(trackedPath, candidateSource);
    });
}
function resolveDuplicatePrecedenceRank(params) {
    if (params.candidate.origin === "config") {
        return 0;
    }
    if (params.candidate.origin === "global" &&
        matchesInstalledPluginRecord({
            pluginId: params.pluginId,
            candidate: params.candidate,
            config: params.config,
            env: params.env,
        })) {
        return 1;
    }
    if (params.candidate.origin === "bundled") {
        // Bundled plugin ids are reserved unless the operator explicitly overrides them.
        return 2;
    }
    if (params.candidate.origin === "workspace") {
        return 3;
    }
    return 4;
}
function loadPluginManifestRegistry(params = {}) {
    const config = params.config ?? {};
    const normalized = (0, config_policy_js_1.normalizePluginsConfigWithResolver)(config.plugins);
    const env = params.env ?? process.env;
    const cacheKey = buildCacheKey({ workspaceDir: params.workspaceDir, plugins: normalized, env });
    const cacheEnabled = params.cache !== false && shouldUseManifestCache(env);
    if (cacheEnabled) {
        const cached = registryCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.registry;
        }
    }
    const discovery = params.candidates
        ? {
            candidates: params.candidates,
            diagnostics: params.diagnostics ?? [],
        }
        : (0, discovery_js_1.discoverOpenClawPlugins)({
            workspaceDir: params.workspaceDir,
            extraPaths: normalized.loadPaths,
            cache: params.cache,
            env,
        });
    const diagnostics = [...discovery.diagnostics];
    const candidates = discovery.candidates;
    const records = [];
    const seenIds = new Map();
    const realpathCache = new Map();
    const currentHostVersion = (0, version_js_1.resolveCompatibilityHostVersion)(env);
    for (const candidate of candidates) {
        const rejectHardlinks = candidate.origin !== "bundled";
        const isBundleRecord = (candidate.format ?? "openclaw") === "bundle";
        const manifestRes = candidate.origin === "bundled" && candidate.bundledManifest && candidate.bundledManifestPath
            ? {
                ok: true,
                manifest: candidate.bundledManifest,
                manifestPath: candidate.bundledManifestPath,
            }
            : isBundleRecord && candidate.bundleFormat
                ? (0, bundle_manifest_js_1.loadBundleManifest)({
                    rootDir: candidate.rootDir,
                    bundleFormat: candidate.bundleFormat,
                    rejectHardlinks,
                })
                : (0, manifest_js_1.loadPluginManifest)(candidate.rootDir, rejectHardlinks);
        if (!manifestRes.ok) {
            diagnostics.push({
                level: "error",
                message: manifestRes.error,
                source: manifestRes.manifestPath,
            });
            continue;
        }
        const manifest = manifestRes.manifest;
        const minHostVersionCheck = (0, min_host_version_js_1.checkMinHostVersion)({
            currentVersion: currentHostVersion,
            minHostVersion: candidate.packageManifest?.install?.minHostVersion,
        });
        if (!minHostVersionCheck.ok) {
            const packageManifestSource = node_path_1.default.join(candidate.packageDir ?? candidate.rootDir, "package.json");
            diagnostics.push({
                level: minHostVersionCheck.kind === "unknown_host_version" ? "warn" : "error",
                pluginId: manifest.id,
                source: packageManifestSource,
                message: minHostVersionCheck.kind === "invalid"
                    ? `plugin manifest invalid | ${minHostVersionCheck.error}`
                    : minHostVersionCheck.kind === "unknown_host_version"
                        ? `plugin requires OpenClaw >=${minHostVersionCheck.requirement.minimumLabel}, but this host version could not be determined; skipping load`
                        : `plugin requires OpenClaw >=${minHostVersionCheck.requirement.minimumLabel}, but this host is ${minHostVersionCheck.currentVersion}; skipping load`,
            });
            continue;
        }
        const configSchema = "configSchema" in manifest ? manifest.configSchema : undefined;
        const schemaCacheKey = (() => {
            if (!configSchema) {
                return undefined;
            }
            const manifestMtime = safeStatMtimeMs(manifestRes.manifestPath);
            return manifestMtime
                ? `${manifestRes.manifestPath}:${manifestMtime}`
                : manifestRes.manifestPath;
        })();
        const existing = seenIds.get(manifest.id);
        if (existing) {
            // Check whether both candidates point to the same physical directory
            // (e.g. via symlinks or different path representations). If so, this
            // is a false-positive duplicate and can be silently skipped.
            const samePath = existing.candidate.rootDir === candidate.rootDir;
            const samePlugin = (() => {
                if (samePath) {
                    return true;
                }
                const existingReal = (0, path_safety_js_1.safeRealpathSync)(existing.candidate.rootDir, realpathCache);
                const candidateReal = (0, path_safety_js_1.safeRealpathSync)(candidate.rootDir, realpathCache);
                return Boolean(existingReal && candidateReal && existingReal === candidateReal);
            })();
            if (samePlugin) {
                // Prefer higher-precedence origins even if candidates are passed in
                // an unexpected order (config > workspace > global > bundled).
                if (PLUGIN_ORIGIN_RANK[candidate.origin] < PLUGIN_ORIGIN_RANK[existing.candidate.origin]) {
                    records[existing.recordIndex] = isBundleRecord
                        ? buildBundleRecord({
                            manifest: manifest,
                            candidate,
                            manifestPath: manifestRes.manifestPath,
                        })
                        : buildRecord({
                            manifest: manifest,
                            candidate,
                            manifestPath: manifestRes.manifestPath,
                            schemaCacheKey,
                            configSchema,
                        });
                    seenIds.set(manifest.id, { candidate, recordIndex: existing.recordIndex });
                }
                continue;
            }
            diagnostics.push({
                level: "warn",
                pluginId: manifest.id,
                source: candidate.source,
                message: resolveDuplicatePrecedenceRank({
                    pluginId: manifest.id,
                    candidate,
                    config,
                    env,
                }) <
                    resolveDuplicatePrecedenceRank({
                        pluginId: manifest.id,
                        candidate: existing.candidate,
                        config,
                        env,
                    })
                    ? `duplicate plugin id detected; ${existing.candidate.origin} plugin will be overridden by ${candidate.origin} plugin (${candidate.source})`
                    : `duplicate plugin id detected; ${candidate.origin} plugin will be overridden by ${existing.candidate.origin} plugin (${candidate.source})`,
            });
        }
        else {
            seenIds.set(manifest.id, { candidate, recordIndex: records.length });
        }
        records.push(isBundleRecord
            ? buildBundleRecord({
                manifest: manifest,
                candidate,
                manifestPath: manifestRes.manifestPath,
            })
            : buildRecord({
                manifest: manifest,
                candidate,
                manifestPath: manifestRes.manifestPath,
                schemaCacheKey,
                configSchema,
            }));
    }
    const registry = { plugins: records, diagnostics };
    if (cacheEnabled) {
        const ttl = resolveManifestCacheMs(env);
        if (ttl > 0) {
            registryCache.set(cacheKey, { expiresAt: Date.now() + ttl, registry });
        }
    }
    return registry;
}
