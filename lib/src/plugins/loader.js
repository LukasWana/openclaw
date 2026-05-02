"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.PluginLoadReentryError = exports.PluginLoadFailureError = void 0;
exports.clearPluginLoaderCache = clearPluginLoaderCache;
exports.resolveRuntimePluginRegistry = resolveRuntimePluginRegistry;
exports.resolvePluginRegistryLoadCacheKey = resolvePluginRegistryLoadCacheKey;
exports.isPluginRegistryLoadInFlight = isPluginRegistryLoadInFlight;
exports.resolveCompatibleRuntimePluginRegistry = resolveCompatibleRuntimePluginRegistry;
exports.loadOpenClawPlugins = loadOpenClawPlugins;
exports.loadOpenClawPluginCliRegistry = loadOpenClawPluginCliRegistry;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const registry_js_1 = require("../agents/harness/registry.js");
const channel_configured_js_1 = require("../config/channel-configured.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const dreaming_js_1 = require("../memory-host-sdk/dreaming.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const api_builder_js_1 = require("./api-builder.js");
const bundle_mcp_js_1 = require("./bundle-mcp.js");
const command_registry_state_js_1 = require("./command-registry-state.js");
const compaction_provider_js_1 = require("./compaction-provider.js");
const config_state_js_1 = require("./config-state.js");
const discovery_js_1 = require("./discovery.js");
const hook_runner_global_js_1 = require("./hook-runner-global.js");
const interactive_registry_js_1 = require("./interactive-registry.js");
const jiti_loader_cache_js_1 = require("./jiti-loader-cache.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const memory_embedding_providers_js_1 = require("./memory-embedding-providers.js");
const memory_state_js_1 = require("./memory-state.js");
const module_export_js_1 = require("./module-export.js");
const path_safety_js_1 = require("./path-safety.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
const registry_js_2 = require("./registry.js");
const roots_js_1 = require("./roots.js");
const runtime_js_1 = require("./runtime.js");
const schema_validator_js_1 = require("./schema-validator.js");
const sdk_alias_js_1 = require("./sdk-alias.js");
const slots_js_1 = require("./slots.js");
const CLI_METADATA_ENTRY_BASENAMES = [
    "cli-metadata.ts",
    "cli-metadata.js",
    "cli-metadata.mjs",
    "cli-metadata.cjs",
];
function resolveDreamingSidecarEngineId(params) {
    const normalizedMemorySlot = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.memorySlot);
    if (!normalizedMemorySlot ||
        normalizedMemorySlot === "none" ||
        normalizedMemorySlot === dreaming_js_1.DEFAULT_MEMORY_DREAMING_PLUGIN_ID) {
        return null;
    }
    const dreamingConfig = (0, dreaming_js_1.resolveMemoryDreamingConfig)({
        pluginConfig: (0, dreaming_js_1.resolveMemoryDreamingPluginConfig)(params.cfg),
        cfg: params.cfg,
    });
    return dreamingConfig.enabled ? dreaming_js_1.DEFAULT_MEMORY_DREAMING_PLUGIN_ID : null;
}
class PluginLoadFailureError extends Error {
    constructor(registry) {
        const failedPlugins = registry.plugins.filter((entry) => entry.status === "error");
        const summary = failedPlugins
            .map((entry) => `${entry.id}: ${entry.error ?? "unknown plugin load error"}`)
            .join("; ");
        super(`plugin load failed: ${summary}`);
        this.name = "PluginLoadFailureError";
        this.pluginIds = failedPlugins.map((entry) => entry.id);
        this.registry = registry;
    }
}
exports.PluginLoadFailureError = PluginLoadFailureError;
class PluginLoadReentryError extends Error {
    constructor(cacheKey) {
        super(`plugin load reentry detected for cache key: ${cacheKey}`);
        this.name = "PluginLoadReentryError";
        this.cacheKey = cacheKey;
    }
}
exports.PluginLoadReentryError = PluginLoadReentryError;
const MAX_PLUGIN_REGISTRY_CACHE_ENTRIES = 128;
let pluginRegistryCacheEntryCap = MAX_PLUGIN_REGISTRY_CACHE_ENTRIES;
const registryCache = new Map();
const inFlightPluginRegistryLoads = new Set();
const openAllowlistWarningCache = new Set();
const LAZY_RUNTIME_REFLECTION_KEYS = [
    "version",
    "config",
    "agent",
    "subagent",
    "system",
    "media",
    "tts",
    "stt",
    "channel",
    "events",
    "logging",
    "state",
    "modelAuth",
];
function clearPluginLoaderCache() {
    registryCache.clear();
    inFlightPluginRegistryLoads.clear();
    openAllowlistWarningCache.clear();
    (0, registry_js_1.clearAgentHarnesses)();
    (0, compaction_provider_js_1.clearCompactionProviders)();
    (0, memory_embedding_providers_js_1.clearMemoryEmbeddingProviders)();
    (0, memory_state_js_1.clearMemoryPluginState)();
}
const defaultLogger = () => (0, subsystem_js_1.createSubsystemLogger)("plugins");
function shouldProfilePluginLoader() {
    return process.env.OPENCLAW_PLUGIN_LOAD_PROFILE === "1";
}
function profilePluginLoaderSync(params) {
    if (!shouldProfilePluginLoader()) {
        return params.run();
    }
    const startMs = performance.now();
    try {
        return params.run();
    }
    finally {
        const elapsedMs = performance.now() - startMs;
        console.error(`[plugin-load-profile] phase=${params.phase} plugin=${params.pluginId ?? "(core)"} elapsedMs=${elapsedMs.toFixed(1)} source=${params.source}`);
    }
}
function isPromiseLike(value) {
    return ((typeof value === "object" || typeof value === "function") &&
        value !== null &&
        typeof value.then === "function");
}
function snapshotPluginRegistry(registry) {
    return {
        arrays: {
            tools: [...registry.tools],
            hooks: [...registry.hooks],
            typedHooks: [...registry.typedHooks],
            channels: [...registry.channels],
            channelSetups: [...registry.channelSetups],
            providers: [...registry.providers],
            cliBackends: [...(registry.cliBackends ?? [])],
            textTransforms: [...registry.textTransforms],
            speechProviders: [...registry.speechProviders],
            realtimeTranscriptionProviders: [...registry.realtimeTranscriptionProviders],
            realtimeVoiceProviders: [...registry.realtimeVoiceProviders],
            mediaUnderstandingProviders: [...registry.mediaUnderstandingProviders],
            imageGenerationProviders: [...registry.imageGenerationProviders],
            videoGenerationProviders: [...registry.videoGenerationProviders],
            musicGenerationProviders: [...registry.musicGenerationProviders],
            webFetchProviders: [...registry.webFetchProviders],
            webSearchProviders: [...registry.webSearchProviders],
            memoryEmbeddingProviders: [...registry.memoryEmbeddingProviders],
            agentHarnesses: [...registry.agentHarnesses],
            httpRoutes: [...registry.httpRoutes],
            cliRegistrars: [...registry.cliRegistrars],
            reloads: [...(registry.reloads ?? [])],
            nodeHostCommands: [...(registry.nodeHostCommands ?? [])],
            securityAuditCollectors: [...(registry.securityAuditCollectors ?? [])],
            services: [...registry.services],
            commands: [...registry.commands],
            conversationBindingResolvedHandlers: [...registry.conversationBindingResolvedHandlers],
            diagnostics: [...registry.diagnostics],
        },
        gatewayHandlers: { ...registry.gatewayHandlers },
        gatewayMethodScopes: { ...registry.gatewayMethodScopes },
    };
}
function restorePluginRegistry(registry, snapshot) {
    registry.tools = snapshot.arrays.tools;
    registry.hooks = snapshot.arrays.hooks;
    registry.typedHooks = snapshot.arrays.typedHooks;
    registry.channels = snapshot.arrays.channels;
    registry.channelSetups = snapshot.arrays.channelSetups;
    registry.providers = snapshot.arrays.providers;
    registry.cliBackends = snapshot.arrays.cliBackends;
    registry.textTransforms = snapshot.arrays.textTransforms;
    registry.speechProviders = snapshot.arrays.speechProviders;
    registry.realtimeTranscriptionProviders = snapshot.arrays.realtimeTranscriptionProviders;
    registry.realtimeVoiceProviders = snapshot.arrays.realtimeVoiceProviders;
    registry.mediaUnderstandingProviders = snapshot.arrays.mediaUnderstandingProviders;
    registry.imageGenerationProviders = snapshot.arrays.imageGenerationProviders;
    registry.videoGenerationProviders = snapshot.arrays.videoGenerationProviders;
    registry.musicGenerationProviders = snapshot.arrays.musicGenerationProviders;
    registry.webFetchProviders = snapshot.arrays.webFetchProviders;
    registry.webSearchProviders = snapshot.arrays.webSearchProviders;
    registry.memoryEmbeddingProviders = snapshot.arrays.memoryEmbeddingProviders;
    registry.agentHarnesses = snapshot.arrays.agentHarnesses;
    registry.httpRoutes = snapshot.arrays.httpRoutes;
    registry.cliRegistrars = snapshot.arrays.cliRegistrars;
    registry.reloads = snapshot.arrays.reloads;
    registry.nodeHostCommands = snapshot.arrays.nodeHostCommands;
    registry.securityAuditCollectors = snapshot.arrays.securityAuditCollectors;
    registry.services = snapshot.arrays.services;
    registry.commands = snapshot.arrays.commands;
    registry.conversationBindingResolvedHandlers =
        snapshot.arrays.conversationBindingResolvedHandlers;
    registry.diagnostics = snapshot.arrays.diagnostics;
    registry.gatewayHandlers = snapshot.gatewayHandlers;
    registry.gatewayMethodScopes = snapshot.gatewayMethodScopes;
}
function createGuardedPluginRegistrationApi(api) {
    let closed = false;
    return {
        api: new Proxy(api, {
            get(target, prop, receiver) {
                const value = Reflect.get(target, prop, receiver);
                if (typeof value !== "function") {
                    return value;
                }
                return (...args) => {
                    if (closed) {
                        return undefined;
                    }
                    return Reflect.apply(value, target, args);
                };
            },
        }),
        close: () => {
            closed = true;
        },
    };
}
function runPluginRegisterSync(register, api) {
    const guarded = createGuardedPluginRegistrationApi(api);
    try {
        const result = register(guarded.api);
        if (isPromiseLike(result)) {
            void Promise.resolve(result).catch(() => { });
            throw new Error("plugin register must be synchronous");
        }
    }
    finally {
        guarded.close();
    }
}
/**
 * On Windows, the Node.js ESM loader requires absolute paths to be expressed
 * as file:// URLs (e.g. file:///C:/Users/...). Raw drive-letter paths like
 * C:\... are rejected with ERR_UNSUPPORTED_ESM_URL_SCHEME because the loader
 * mistakes the drive letter for an unknown URL scheme.
 *
 * This helper converts Windows absolute import specifiers to file:// URLs and
 * leaves everything else unchanged.
 */
function toSafeImportPath(specifier) {
    if (process.platform !== "win32") {
        return specifier;
    }
    if (specifier.startsWith("file://")) {
        return specifier;
    }
    if (node_path_1.default.win32.isAbsolute(specifier)) {
        const normalizedSpecifier = specifier.replaceAll("\\", "/");
        if (normalizedSpecifier.startsWith("//")) {
            return new URL(`file:${encodeURI(normalizedSpecifier)}`).href;
        }
        return new URL(`file:///${encodeURI(normalizedSpecifier)}`).href;
    }
    return specifier;
}
function createPluginJitiLoader(options) {
    const jitiLoaders = new Map();
    return (modulePath) => {
        const tryNative = (0, sdk_alias_js_1.shouldPreferNativeJiti)(modulePath);
        const aliasMap = (0, sdk_alias_js_1.buildPluginLoaderAliasMap)(modulePath, process.argv[1], import.meta.url, options.pluginSdkResolution);
        return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
            cache: jitiLoaders,
            modulePath,
            importerUrl: import.meta.url,
            jitiFilename: import.meta.url,
            aliasMap,
            // Source .ts runtime shims import sibling ".js" specifiers that only exist
            // after build. Disable native loading for source entries so Jiti rewrites
            // those imports against the source graph, while keeping native dist/*.js
            // loading for the canonical built module graph.
            tryNative,
        });
    };
}
exports.__testing = {
    buildPluginLoaderJitiOptions: sdk_alias_js_1.buildPluginLoaderJitiOptions,
    buildPluginLoaderAliasMap: sdk_alias_js_1.buildPluginLoaderAliasMap,
    listPluginSdkAliasCandidates: sdk_alias_js_1.listPluginSdkAliasCandidates,
    listPluginSdkExportedSubpaths: sdk_alias_js_1.listPluginSdkExportedSubpaths,
    resolveExtensionApiAlias: sdk_alias_js_1.resolveExtensionApiAlias,
    resolvePluginSdkScopedAliasMap: sdk_alias_js_1.resolvePluginSdkScopedAliasMap,
    resolvePluginSdkAliasCandidateOrder: sdk_alias_js_1.resolvePluginSdkAliasCandidateOrder,
    resolvePluginSdkAliasFile: sdk_alias_js_1.resolvePluginSdkAliasFile,
    resolvePluginRuntimeModulePath: sdk_alias_js_1.resolvePluginRuntimeModulePath,
    shouldLoadChannelPluginInSetupRuntime,
    shouldPreferNativeJiti: sdk_alias_js_1.shouldPreferNativeJiti,
    toSafeImportPath,
    getCompatibleActivePluginRegistry,
    resolvePluginLoadCacheContext,
    get maxPluginRegistryCacheEntries() {
        return pluginRegistryCacheEntryCap;
    },
    setMaxPluginRegistryCacheEntriesForTest(value) {
        pluginRegistryCacheEntryCap =
            typeof value === "number" && Number.isFinite(value) && value > 0
                ? Math.max(1, Math.floor(value))
                : MAX_PLUGIN_REGISTRY_CACHE_ENTRIES;
    },
};
function getCachedPluginRegistry(cacheKey) {
    const cached = registryCache.get(cacheKey);
    if (!cached) {
        return undefined;
    }
    // Refresh insertion order so frequently reused registries survive eviction.
    registryCache.delete(cacheKey);
    registryCache.set(cacheKey, cached);
    return cached;
}
function setCachedPluginRegistry(cacheKey, state) {
    if (registryCache.has(cacheKey)) {
        registryCache.delete(cacheKey);
    }
    registryCache.set(cacheKey, state);
    while (registryCache.size > pluginRegistryCacheEntryCap) {
        const oldestKey = registryCache.keys().next().value;
        if (!oldestKey) {
            break;
        }
        registryCache.delete(oldestKey);
    }
}
function buildCacheKey(params) {
    const { roots, loadPaths } = (0, roots_js_1.resolvePluginCacheInputs)({
        workspaceDir: params.workspaceDir,
        loadPaths: params.plugins.loadPaths,
        env: params.env,
    });
    const installs = Object.fromEntries(Object.entries(params.installs ?? {}).map(([pluginId, install]) => [
        pluginId,
        {
            ...install,
            installPath: typeof install.installPath === "string"
                ? (0, utils_js_1.resolveUserPath)(install.installPath, params.env)
                : install.installPath,
            sourcePath: typeof install.sourcePath === "string"
                ? (0, utils_js_1.resolveUserPath)(install.sourcePath, params.env)
                : install.sourcePath,
        },
    ]));
    const scopeKey = (0, plugin_scope_js_1.serializePluginIdScope)(params.onlyPluginIds);
    const setupOnlyKey = params.includeSetupOnlyChannelPlugins === true ? "setup-only" : "runtime";
    const startupChannelMode = params.preferSetupRuntimeForChannelPlugins === true ? "prefer-setup" : "full";
    const moduleLoadMode = params.loadModules === false ? "manifest-only" : "load-modules";
    const runtimeSubagentMode = params.runtimeSubagentMode ?? "default";
    const gatewayMethodsKey = JSON.stringify(params.coreGatewayMethodNames ?? []);
    return `${roots.workspace ?? ""}::${roots.global ?? ""}::${roots.stock ?? ""}::${JSON.stringify({
        ...params.plugins,
        installs,
        loadPaths,
        activationMetadataKey: params.activationMetadataKey ?? "",
    })}::${scopeKey}::${setupOnlyKey}::${startupChannelMode}::${moduleLoadMode}::${runtimeSubagentMode}::${params.pluginSdkResolution ?? "auto"}::${gatewayMethodsKey}`;
}
function matchesScopedPluginRequest(params) {
    const scopedIds = params.onlyPluginIdSet;
    if (!scopedIds) {
        return true;
    }
    return scopedIds.has(params.pluginId);
}
function resolveRuntimeSubagentMode(runtimeOptions) {
    if (runtimeOptions?.allowGatewaySubagentBinding === true) {
        return "gateway-bindable";
    }
    if (runtimeOptions?.subagent) {
        return "explicit";
    }
    return "default";
}
function buildActivationMetadataHash(params) {
    const enabledSourceChannels = Object.entries(params.activationSource.rootConfig?.channels ?? {})
        .filter(([, value]) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            return false;
        }
        return value.enabled === true;
    })
        .map(([channelId]) => channelId)
        .toSorted((left, right) => left.localeCompare(right));
    const pluginEntryStates = Object.entries(params.activationSource.plugins.entries)
        .map(([pluginId, entry]) => [pluginId, entry?.enabled ?? null])
        .toSorted(([left], [right]) => left.localeCompare(right));
    const autoEnableReasonEntries = Object.entries(params.autoEnabledReasons)
        .map(([pluginId, reasons]) => [pluginId, [...reasons]])
        .toSorted(([left], [right]) => left.localeCompare(right));
    return (0, node_crypto_1.createHash)("sha256")
        .update(JSON.stringify({
        enabled: params.activationSource.plugins.enabled,
        allow: params.activationSource.plugins.allow,
        deny: params.activationSource.plugins.deny,
        memorySlot: params.activationSource.plugins.slots.memory,
        entries: pluginEntryStates,
        enabledChannels: enabledSourceChannels,
        autoEnabledReasons: autoEnableReasonEntries,
    }))
        .digest("hex");
}
function hasExplicitCompatibilityInputs(options) {
    return (options.config !== undefined ||
        options.activationSourceConfig !== undefined ||
        options.autoEnabledReasons !== undefined ||
        options.workspaceDir !== undefined ||
        options.env !== undefined ||
        (0, plugin_scope_js_1.hasExplicitPluginIdScope)(options.onlyPluginIds) ||
        options.runtimeOptions !== undefined ||
        options.pluginSdkResolution !== undefined ||
        options.coreGatewayHandlers !== undefined ||
        options.includeSetupOnlyChannelPlugins === true ||
        options.preferSetupRuntimeForChannelPlugins === true ||
        options.loadModules === false);
}
function resolvePluginLoadCacheContext(options = {}) {
    const env = options.env ?? process.env;
    const cfg = (0, config_state_js_1.applyTestPluginDefaults)(options.config ?? {}, env);
    const activationSourceConfig = options.activationSourceConfig ?? options.config ?? {};
    const normalized = (0, config_state_js_1.normalizePluginsConfig)(cfg.plugins);
    const activationSource = (0, config_state_js_1.createPluginActivationSource)({
        config: activationSourceConfig,
    });
    const onlyPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(options.onlyPluginIds);
    const includeSetupOnlyChannelPlugins = options.includeSetupOnlyChannelPlugins === true;
    const preferSetupRuntimeForChannelPlugins = options.preferSetupRuntimeForChannelPlugins === true;
    const runtimeSubagentMode = resolveRuntimeSubagentMode(options.runtimeOptions);
    const coreGatewayMethodNames = Object.keys(options.coreGatewayHandlers ?? {}).toSorted();
    const cacheKey = buildCacheKey({
        workspaceDir: options.workspaceDir,
        plugins: normalized,
        activationMetadataKey: buildActivationMetadataHash({
            activationSource,
            autoEnabledReasons: options.autoEnabledReasons ?? {},
        }),
        installs: cfg.plugins?.installs,
        env,
        onlyPluginIds,
        includeSetupOnlyChannelPlugins,
        preferSetupRuntimeForChannelPlugins,
        loadModules: options.loadModules,
        runtimeSubagentMode,
        pluginSdkResolution: options.pluginSdkResolution,
        coreGatewayMethodNames,
    });
    return {
        env,
        cfg,
        normalized,
        activationSourceConfig,
        activationSource,
        autoEnabledReasons: options.autoEnabledReasons ?? {},
        onlyPluginIds,
        includeSetupOnlyChannelPlugins,
        preferSetupRuntimeForChannelPlugins,
        shouldActivate: options.activate !== false,
        shouldLoadModules: options.loadModules !== false,
        runtimeSubagentMode,
        cacheKey,
    };
}
function getCompatibleActivePluginRegistry(options = {}) {
    const activeRegistry = (0, runtime_js_1.getActivePluginRegistry)() ?? undefined;
    if (!activeRegistry) {
        return undefined;
    }
    if (!hasExplicitCompatibilityInputs(options)) {
        return activeRegistry;
    }
    const activeCacheKey = (0, runtime_js_1.getActivePluginRegistryKey)();
    if (!activeCacheKey) {
        return undefined;
    }
    const loadContext = resolvePluginLoadCacheContext(options);
    if (loadContext.cacheKey === activeCacheKey) {
        return activeRegistry;
    }
    if (loadContext.runtimeSubagentMode === "default" &&
        (0, runtime_js_1.getActivePluginRuntimeSubagentMode)() === "gateway-bindable") {
        const gatewayBindableCacheKey = resolvePluginLoadCacheContext({
            ...options,
            runtimeOptions: {
                ...options.runtimeOptions,
                allowGatewaySubagentBinding: true,
            },
        }).cacheKey;
        if (gatewayBindableCacheKey === activeCacheKey) {
            return activeRegistry;
        }
    }
    return undefined;
}
function resolveRuntimePluginRegistry(options) {
    if (!options || !hasExplicitCompatibilityInputs(options)) {
        return getCompatibleActivePluginRegistry();
    }
    const compatible = getCompatibleActivePluginRegistry(options);
    if (compatible) {
        return compatible;
    }
    // Helper/runtime callers should not recurse into the same snapshot load while
    // plugin registration is still in flight. Let direct loadOpenClawPlugins(...)
    // callers surface the hard error instead.
    if (isPluginRegistryLoadInFlight(options)) {
        return undefined;
    }
    return loadOpenClawPlugins(options);
}
function resolvePluginRegistryLoadCacheKey(options = {}) {
    return resolvePluginLoadCacheContext(options).cacheKey;
}
function isPluginRegistryLoadInFlight(options = {}) {
    return inFlightPluginRegistryLoads.has(resolvePluginRegistryLoadCacheKey(options));
}
function resolveCompatibleRuntimePluginRegistry(options) {
    // Check whether the active runtime registry is already compatible with these
    // load options. Unlike resolveRuntimePluginRegistry, this never triggers a
    // fresh plugin load on cache miss.
    return getCompatibleActivePluginRegistry(options);
}
function validatePluginConfig(params) {
    const schema = params.schema;
    if (!schema) {
        return { ok: true, value: params.value };
    }
    const cacheKey = params.cacheKey ?? JSON.stringify(schema);
    const result = (0, schema_validator_js_1.validateJsonSchemaValue)({
        schema,
        cacheKey,
        value: params.value ?? {},
        applyDefaults: true,
    });
    if (result.ok) {
        return { ok: true, value: result.value };
    }
    return { ok: false, errors: result.errors.map((error) => error.text) };
}
function resolvePluginModuleExport(moduleExport) {
    const resolved = (0, module_export_js_1.unwrapDefaultModuleExport)(moduleExport);
    if (typeof resolved === "function") {
        return {
            register: resolved,
        };
    }
    if (resolved && typeof resolved === "object") {
        const def = resolved;
        const register = def.register ?? def.activate;
        return { definition: def, register };
    }
    return {};
}
function mergeChannelPluginSection(baseValue, overrideValue) {
    if (baseValue &&
        overrideValue &&
        typeof baseValue === "object" &&
        typeof overrideValue === "object") {
        const merged = {
            ...baseValue,
        };
        for (const [key, value] of Object.entries(overrideValue)) {
            if (value !== undefined) {
                merged[key] = value;
            }
        }
        return {
            ...merged,
        };
    }
    return overrideValue ?? baseValue;
}
function mergeSetupRuntimeChannelPlugin(runtimePlugin, setupPlugin) {
    return {
        ...runtimePlugin,
        ...setupPlugin,
        meta: mergeChannelPluginSection(runtimePlugin.meta, setupPlugin.meta),
        capabilities: mergeChannelPluginSection(runtimePlugin.capabilities, setupPlugin.capabilities),
        commands: mergeChannelPluginSection(runtimePlugin.commands, setupPlugin.commands),
        doctor: mergeChannelPluginSection(runtimePlugin.doctor, setupPlugin.doctor),
        reload: mergeChannelPluginSection(runtimePlugin.reload, setupPlugin.reload),
        config: mergeChannelPluginSection(runtimePlugin.config, setupPlugin.config),
        setup: mergeChannelPluginSection(runtimePlugin.setup, setupPlugin.setup),
        messaging: mergeChannelPluginSection(runtimePlugin.messaging, setupPlugin.messaging),
        actions: mergeChannelPluginSection(runtimePlugin.actions, setupPlugin.actions),
        secrets: mergeChannelPluginSection(runtimePlugin.secrets, setupPlugin.secrets),
    };
}
function resolveBundledRuntimeChannelRegistration(moduleExport) {
    const resolved = (0, module_export_js_1.unwrapDefaultModuleExport)(moduleExport);
    if (!resolved || typeof resolved !== "object") {
        return {};
    }
    const entryRecord = resolved;
    if (entryRecord.kind !== "bundled-channel-entry" ||
        typeof entryRecord.id !== "string" ||
        typeof entryRecord.loadChannelPlugin !== "function") {
        return {};
    }
    return {
        id: entryRecord.id,
        loadChannelPlugin: entryRecord.loadChannelPlugin,
        ...(typeof entryRecord.loadChannelSecrets === "function"
            ? {
                loadChannelSecrets: entryRecord.loadChannelSecrets,
            }
            : {}),
        ...(typeof entryRecord.setChannelRuntime === "function"
            ? {
                setChannelRuntime: entryRecord.setChannelRuntime,
            }
            : {}),
    };
}
function loadBundledRuntimeChannelPlugin(params) {
    if (typeof params.registration.loadChannelPlugin !== "function") {
        return {};
    }
    try {
        const loadedPlugin = params.registration.loadChannelPlugin();
        const loadedSecrets = params.registration.loadChannelSecrets?.();
        if (!loadedPlugin || typeof loadedPlugin !== "object") {
            return {};
        }
        const mergedSecrets = mergeChannelPluginSection(loadedPlugin.secrets, loadedSecrets);
        return {
            plugin: {
                ...loadedPlugin,
                ...(mergedSecrets !== undefined ? { secrets: mergedSecrets } : {}),
            },
        };
    }
    catch (err) {
        return { loadError: err };
    }
}
function resolveSetupChannelRegistration(moduleExport) {
    const resolved = (0, module_export_js_1.unwrapDefaultModuleExport)(moduleExport);
    if (!resolved || typeof resolved !== "object") {
        return {};
    }
    const setupEntryRecord = resolved;
    if (setupEntryRecord.kind === "bundled-channel-setup-entry" &&
        typeof setupEntryRecord.loadSetupPlugin === "function") {
        try {
            const loadedPlugin = setupEntryRecord.loadSetupPlugin();
            const loadedSecrets = typeof setupEntryRecord.loadSetupSecrets === "function"
                ? setupEntryRecord.loadSetupSecrets()
                : undefined;
            if (loadedPlugin && typeof loadedPlugin === "object") {
                const mergedSecrets = mergeChannelPluginSection(loadedPlugin.secrets, loadedSecrets);
                return {
                    plugin: {
                        ...loadedPlugin,
                        ...(mergedSecrets !== undefined ? { secrets: mergedSecrets } : {}),
                    },
                    usesBundledSetupContract: true,
                    ...(typeof setupEntryRecord.setChannelRuntime === "function"
                        ? {
                            setChannelRuntime: setupEntryRecord.setChannelRuntime,
                        }
                        : {}),
                };
            }
        }
        catch (err) {
            return { loadError: err };
        }
    }
    const setup = resolved;
    if (!setup.plugin || typeof setup.plugin !== "object") {
        return {};
    }
    return {
        plugin: setup.plugin,
    };
}
function shouldLoadChannelPluginInSetupRuntime(params) {
    if (!params.setupSource || params.manifestChannels.length === 0) {
        return false;
    }
    if (params.preferSetupRuntimeForChannelPlugins &&
        params.startupDeferConfiguredChannelFullLoadUntilAfterListen === true) {
        return true;
    }
    return !params.manifestChannels.some((channelId) => (0, channel_configured_js_1.isChannelConfigured)(params.cfg, channelId, params.env));
}
function createPluginRecord(params) {
    return {
        id: params.id,
        name: params.name ?? params.id,
        description: params.description,
        version: params.version,
        format: params.format ?? "openclaw",
        bundleFormat: params.bundleFormat,
        bundleCapabilities: params.bundleCapabilities,
        source: params.source,
        rootDir: params.rootDir,
        origin: params.origin,
        workspaceDir: params.workspaceDir,
        enabled: params.enabled,
        explicitlyEnabled: params.activationState?.explicitlyEnabled,
        activated: params.activationState?.activated,
        activationSource: params.activationState?.source,
        activationReason: params.activationState?.reason,
        status: params.enabled ? "loaded" : "disabled",
        toolNames: [],
        hookNames: [],
        channelIds: [],
        cliBackendIds: [],
        providerIds: [],
        speechProviderIds: [],
        realtimeTranscriptionProviderIds: [],
        realtimeVoiceProviderIds: [],
        mediaUnderstandingProviderIds: [],
        imageGenerationProviderIds: [],
        videoGenerationProviderIds: [],
        musicGenerationProviderIds: [],
        webFetchProviderIds: [],
        webSearchProviderIds: [],
        contextEngineIds: [],
        memoryEmbeddingProviderIds: [],
        agentHarnessIds: [],
        gatewayMethods: [],
        cliCommands: [],
        services: [],
        commands: [],
        httpRoutes: 0,
        hookCount: 0,
        configSchema: params.configSchema,
        configUiHints: undefined,
        configJsonSchema: undefined,
        contracts: params.contracts,
    };
}
function markPluginActivationDisabled(record, reason) {
    record.activated = false;
    record.activationSource = "disabled";
    record.activationReason = reason;
}
function formatAutoEnabledActivationReason(reasons) {
    if (!reasons || reasons.length === 0) {
        return undefined;
    }
    return reasons.join("; ");
}
function recordPluginError(params) {
    const errorText = process.env.OPENCLAW_PLUGIN_LOADER_DEBUG_STACKS === "1" &&
        params.error instanceof Error &&
        typeof params.error.stack === "string"
        ? params.error.stack
        : String(params.error);
    const deprecatedApiHint = errorText.includes("api.registerHttpHandler") && errorText.includes("is not a function")
        ? "deprecated api.registerHttpHandler(...) was removed; use api.registerHttpRoute(...) for plugin-owned routes or registerPluginHttpRoute(...) for dynamic lifecycle routes"
        : null;
    const displayError = deprecatedApiHint ? `${deprecatedApiHint} (${errorText})` : errorText;
    params.logger.error(`${params.logPrefix}${displayError}`);
    params.record.status = "error";
    params.record.error = displayError;
    params.record.failedAt = new Date();
    params.record.failurePhase = params.phase;
    params.registry.plugins.push(params.record);
    params.seenIds.set(params.pluginId, params.origin);
    params.registry.diagnostics.push({
        level: "error",
        pluginId: params.record.id,
        source: params.record.source,
        message: `${params.diagnosticMessagePrefix}${displayError}`,
    });
}
function formatPluginFailureSummary(failedPlugins) {
    const grouped = new Map();
    for (const plugin of failedPlugins) {
        const phase = plugin.failurePhase ?? "load";
        const ids = grouped.get(phase);
        if (ids) {
            ids.push(plugin.id);
            continue;
        }
        grouped.set(phase, [plugin.id]);
    }
    return [...grouped.entries()].map(([phase, ids]) => `${phase}: ${ids.join(", ")}`).join("; ");
}
function pushDiagnostics(diagnostics, append) {
    diagnostics.push(...append);
}
function maybeThrowOnPluginLoadError(registry, throwOnLoadError) {
    if (!throwOnLoadError) {
        return;
    }
    if (!registry.plugins.some((entry) => entry.status === "error")) {
        return;
    }
    throw new PluginLoadFailureError(registry);
}
function createPathMatcher() {
    return { exact: new Set(), dirs: [] };
}
function addPathToMatcher(matcher, rawPath, env = process.env) {
    const trimmed = rawPath.trim();
    if (!trimmed) {
        return;
    }
    const resolved = (0, utils_js_1.resolveUserPath)(trimmed, env);
    if (!resolved) {
        return;
    }
    if (matcher.exact.has(resolved) || matcher.dirs.includes(resolved)) {
        return;
    }
    const stat = (0, path_safety_js_1.safeStatSync)(resolved);
    if (stat?.isDirectory()) {
        matcher.dirs.push(resolved);
        return;
    }
    matcher.exact.add(resolved);
}
function matchesPathMatcher(matcher, sourcePath) {
    if (matcher.exact.has(sourcePath)) {
        return true;
    }
    return matcher.dirs.some((dirPath) => (0, path_safety_js_1.isPathInside)(dirPath, sourcePath));
}
function buildProvenanceIndex(params) {
    const loadPathMatcher = createPathMatcher();
    for (const loadPath of params.normalizedLoadPaths) {
        addPathToMatcher(loadPathMatcher, loadPath, params.env);
    }
    const installRules = new Map();
    const installs = params.config.plugins?.installs ?? {};
    for (const [pluginId, install] of Object.entries(installs)) {
        const rule = {
            trackedWithoutPaths: false,
            matcher: createPathMatcher(),
        };
        const trackedPaths = [install.installPath, install.sourcePath]
            .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry))
            .filter((entry) => Boolean(entry));
        if (trackedPaths.length === 0) {
            rule.trackedWithoutPaths = true;
        }
        else {
            for (const trackedPath of trackedPaths) {
                addPathToMatcher(rule.matcher, trackedPath, params.env);
            }
        }
        installRules.set(pluginId, rule);
    }
    return { loadPathMatcher, installRules };
}
function isTrackedByProvenance(params) {
    const sourcePath = (0, utils_js_1.resolveUserPath)(params.source, params.env);
    const installRule = params.index.installRules.get(params.pluginId);
    if (installRule) {
        if (installRule.trackedWithoutPaths) {
            return true;
        }
        if (matchesPathMatcher(installRule.matcher, sourcePath)) {
            return true;
        }
    }
    return matchesPathMatcher(params.index.loadPathMatcher, sourcePath);
}
function matchesExplicitInstallRule(params) {
    const sourcePath = (0, utils_js_1.resolveUserPath)(params.source, params.env);
    const installRule = params.index.installRules.get(params.pluginId);
    if (!installRule || installRule.trackedWithoutPaths) {
        return false;
    }
    return matchesPathMatcher(installRule.matcher, sourcePath);
}
function resolveCandidateDuplicateRank(params) {
    const manifestRecord = params.manifestByRoot.get(params.candidate.rootDir);
    const pluginId = manifestRecord?.id;
    const isExplicitInstall = params.candidate.origin === "global" &&
        pluginId !== undefined &&
        matchesExplicitInstallRule({
            pluginId,
            source: params.candidate.source,
            index: params.provenance,
            env: params.env,
        });
    if (params.candidate.origin === "config") {
        return 0;
    }
    if (params.candidate.origin === "global" && isExplicitInstall) {
        return 1;
    }
    if (params.candidate.origin === "bundled") {
        // Bundled plugin ids stay reserved unless the operator configured an override.
        return 2;
    }
    if (params.candidate.origin === "workspace") {
        return 3;
    }
    return 4;
}
function compareDuplicateCandidateOrder(params) {
    const leftPluginId = params.manifestByRoot.get(params.left.rootDir)?.id;
    const rightPluginId = params.manifestByRoot.get(params.right.rootDir)?.id;
    if (!leftPluginId || leftPluginId !== rightPluginId) {
        return 0;
    }
    return (resolveCandidateDuplicateRank({
        candidate: params.left,
        manifestByRoot: params.manifestByRoot,
        provenance: params.provenance,
        env: params.env,
    }) -
        resolveCandidateDuplicateRank({
            candidate: params.right,
            manifestByRoot: params.manifestByRoot,
            provenance: params.provenance,
            env: params.env,
        }));
}
function warnWhenAllowlistIsOpen(params) {
    if (!params.emitWarning) {
        return;
    }
    if (!params.pluginsEnabled) {
        return;
    }
    if (params.allow.length > 0) {
        return;
    }
    const autoDiscoverable = params.discoverablePlugins.filter((entry) => entry.origin === "workspace" || entry.origin === "global");
    if (autoDiscoverable.length === 0) {
        return;
    }
    if (openAllowlistWarningCache.has(params.warningCacheKey)) {
        return;
    }
    const preview = autoDiscoverable
        .slice(0, 6)
        .map((entry) => `${entry.id} (${entry.source})`)
        .join(", ");
    const extra = autoDiscoverable.length > 6 ? ` (+${autoDiscoverable.length - 6} more)` : "";
    openAllowlistWarningCache.add(params.warningCacheKey);
    params.logger.warn(`[plugins] plugins.allow is empty; discovered non-bundled plugins may auto-load: ${preview}${extra}. Set plugins.allow to explicit trusted ids.`);
}
function warnAboutUntrackedLoadedPlugins(params) {
    const allowSet = new Set(params.allowlist);
    for (const plugin of params.registry.plugins) {
        if (plugin.status !== "loaded" || plugin.origin === "bundled") {
            continue;
        }
        if (allowSet.has(plugin.id)) {
            continue;
        }
        if (isTrackedByProvenance({
            pluginId: plugin.id,
            source: plugin.source,
            index: params.provenance,
            env: params.env,
        })) {
            continue;
        }
        const message = "loaded without install/load-path provenance; treat as untracked local code and pin trust via plugins.allow or install records";
        params.registry.diagnostics.push({
            level: "warn",
            pluginId: plugin.id,
            source: plugin.source,
            message,
        });
        if (params.emitWarning) {
            params.logger.warn(`[plugins] ${plugin.id}: ${message} (${plugin.source})`);
        }
    }
}
function activatePluginRegistry(registry, cacheKey, runtimeSubagentMode, workspaceDir) {
    (0, runtime_js_1.setActivePluginRegistry)(registry, cacheKey, runtimeSubagentMode, workspaceDir);
    (0, hook_runner_global_js_1.initializeGlobalHookRunner)(registry);
}
function loadOpenClawPlugins(options = {}) {
    // Snapshot (non-activating) loads must disable the cache to avoid storing a registry
    // whose commands were never globally registered.
    if (options.activate === false && options.cache !== false) {
        throw new Error("loadOpenClawPlugins: activate:false requires cache:false to prevent command registry divergence");
    }
    const { env, cfg, normalized, activationSource, autoEnabledReasons, onlyPluginIds, includeSetupOnlyChannelPlugins, preferSetupRuntimeForChannelPlugins, shouldActivate, shouldLoadModules, cacheKey, runtimeSubagentMode, } = resolvePluginLoadCacheContext(options);
    const logger = options.logger ?? defaultLogger();
    const validateOnly = options.mode === "validate";
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(onlyPluginIds);
    const cacheEnabled = options.cache !== false;
    if (cacheEnabled) {
        const cached = getCachedPluginRegistry(cacheKey);
        if (cached) {
            (0, registry_js_1.restoreRegisteredAgentHarnesses)(cached.agentHarnesses);
            (0, compaction_provider_js_1.restoreRegisteredCompactionProviders)(cached.compactionProviders);
            (0, memory_embedding_providers_js_1.restoreRegisteredMemoryEmbeddingProviders)(cached.memoryEmbeddingProviders);
            (0, memory_state_js_1.restoreMemoryPluginState)({
                capability: cached.memoryCapability,
                corpusSupplements: cached.memoryCorpusSupplements,
                promptBuilder: cached.memoryPromptBuilder,
                promptSupplements: cached.memoryPromptSupplements,
                flushPlanResolver: cached.memoryFlushPlanResolver,
                runtime: cached.memoryRuntime,
            });
            if (shouldActivate) {
                activatePluginRegistry(cached.registry, cacheKey, runtimeSubagentMode, options.workspaceDir);
            }
            return cached.registry;
        }
    }
    if (inFlightPluginRegistryLoads.has(cacheKey)) {
        throw new PluginLoadReentryError(cacheKey);
    }
    inFlightPluginRegistryLoads.add(cacheKey);
    try {
        // Clear previously registered plugin state before reloading.
        // Skip for non-activating (snapshot) loads to avoid wiping commands from other plugins.
        if (shouldActivate) {
            (0, registry_js_1.clearAgentHarnesses)();
            (0, command_registry_state_js_1.clearPluginCommands)();
            (0, interactive_registry_js_1.clearPluginInteractiveHandlers)();
            (0, memory_state_js_1.clearMemoryPluginState)();
        }
        // Lazy: avoid creating the Jiti loader when all plugins are disabled (common in unit tests).
        const getJiti = createPluginJitiLoader(options);
        let createPluginRuntimeFactory = null;
        const resolveCreatePluginRuntime = () => {
            if (createPluginRuntimeFactory) {
                return createPluginRuntimeFactory;
            }
            const runtimeModulePath = (0, sdk_alias_js_1.resolvePluginRuntimeModulePath)({
                pluginSdkResolution: options.pluginSdkResolution,
            });
            if (!runtimeModulePath) {
                throw new Error("Unable to resolve plugin runtime module");
            }
            const safeRuntimePath = toSafeImportPath(runtimeModulePath);
            const runtimeModule = profilePluginLoaderSync({
                phase: "runtime-module",
                source: runtimeModulePath,
                run: () => getJiti(runtimeModulePath)(safeRuntimePath),
            });
            if (typeof runtimeModule.createPluginRuntime !== "function") {
                throw new Error("Plugin runtime module missing createPluginRuntime export");
            }
            createPluginRuntimeFactory = runtimeModule.createPluginRuntime;
            return createPluginRuntimeFactory;
        };
        // Lazily initialize the runtime so startup paths that discover/skip plugins do
        // not eagerly load every channel/runtime dependency tree.
        let resolvedRuntime = null;
        const resolveRuntime = () => {
            resolvedRuntime ?? (resolvedRuntime = resolveCreatePluginRuntime()(options.runtimeOptions));
            return resolvedRuntime;
        };
        const lazyRuntimeReflectionKeySet = new Set(LAZY_RUNTIME_REFLECTION_KEYS);
        const resolveLazyRuntimeDescriptor = (prop) => {
            if (!lazyRuntimeReflectionKeySet.has(prop)) {
                return Reflect.getOwnPropertyDescriptor(resolveRuntime(), prop);
            }
            return {
                configurable: true,
                enumerable: true,
                get() {
                    return Reflect.get(resolveRuntime(), prop);
                },
                set(value) {
                    Reflect.set(resolveRuntime(), prop, value);
                },
            };
        };
        const runtime = new Proxy({}, {
            get(_target, prop, receiver) {
                return Reflect.get(resolveRuntime(), prop, receiver);
            },
            set(_target, prop, value, receiver) {
                return Reflect.set(resolveRuntime(), prop, value, receiver);
            },
            has(_target, prop) {
                return lazyRuntimeReflectionKeySet.has(prop) || Reflect.has(resolveRuntime(), prop);
            },
            ownKeys() {
                return [...LAZY_RUNTIME_REFLECTION_KEYS];
            },
            getOwnPropertyDescriptor(_target, prop) {
                return resolveLazyRuntimeDescriptor(prop);
            },
            defineProperty(_target, prop, attributes) {
                return Reflect.defineProperty(resolveRuntime(), prop, attributes);
            },
            deleteProperty(_target, prop) {
                return Reflect.deleteProperty(resolveRuntime(), prop);
            },
            getPrototypeOf() {
                return Reflect.getPrototypeOf(resolveRuntime());
            },
        });
        const { registry, createApi, rollbackPluginGlobalSideEffects, registerReload, registerNodeHostCommand, registerSecurityAuditCollector, } = (0, registry_js_2.createPluginRegistry)({
            logger,
            runtime,
            coreGatewayHandlers: options.coreGatewayHandlers,
            activateGlobalSideEffects: shouldActivate,
        });
        const discovery = (0, discovery_js_1.discoverOpenClawPlugins)({
            workspaceDir: options.workspaceDir,
            extraPaths: normalized.loadPaths,
            cache: options.cache,
            env,
        });
        const manifestRegistry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
            config: cfg,
            workspaceDir: options.workspaceDir,
            cache: options.cache,
            env,
            candidates: discovery.candidates,
            diagnostics: discovery.diagnostics,
        });
        pushDiagnostics(registry.diagnostics, manifestRegistry.diagnostics);
        warnWhenAllowlistIsOpen({
            emitWarning: shouldActivate,
            logger,
            pluginsEnabled: normalized.enabled,
            allow: normalized.allow,
            warningCacheKey: cacheKey,
            // Keep warning input scoped as well so partial snapshot loads only mention the
            // plugins that were intentionally requested for this registry.
            discoverablePlugins: manifestRegistry.plugins
                .filter((plugin) => !onlyPluginIdSet || onlyPluginIdSet.has(plugin.id))
                .map((plugin) => ({
                id: plugin.id,
                source: plugin.source,
                origin: plugin.origin,
            })),
        });
        const provenance = buildProvenanceIndex({
            config: cfg,
            normalizedLoadPaths: normalized.loadPaths,
            env,
        });
        const manifestByRoot = new Map(manifestRegistry.plugins.map((record) => [record.rootDir, record]));
        const orderedCandidates = [...discovery.candidates].toSorted((left, right) => {
            return compareDuplicateCandidateOrder({
                left,
                right,
                manifestByRoot,
                provenance,
                env,
            });
        });
        const seenIds = new Map();
        const memorySlot = normalized.slots.memory;
        let selectedMemoryPluginId = null;
        let memorySlotMatched = false;
        const dreamingEngineId = resolveDreamingSidecarEngineId({ cfg, memorySlot });
        for (const candidate of orderedCandidates) {
            const manifestRecord = manifestByRoot.get(candidate.rootDir);
            if (!manifestRecord) {
                continue;
            }
            const pluginId = manifestRecord.id;
            const matchesRequestedScope = matchesScopedPluginRequest({
                onlyPluginIdSet,
                pluginId,
            });
            // Filter again at import time as a final guard. The earlier manifest filter keeps
            // warnings scoped; this one prevents loading/registering anything outside the scope.
            if (!matchesRequestedScope) {
                continue;
            }
            const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
                id: pluginId,
                origin: candidate.origin,
                config: normalized,
                rootConfig: cfg,
                enabledByDefault: manifestRecord.enabledByDefault,
                activationSource,
                autoEnabledReason: formatAutoEnabledActivationReason(autoEnabledReasons[pluginId]),
            });
            const existingOrigin = seenIds.get(pluginId);
            if (existingOrigin) {
                const record = createPluginRecord({
                    id: pluginId,
                    name: manifestRecord.name ?? pluginId,
                    description: manifestRecord.description,
                    version: manifestRecord.version,
                    format: manifestRecord.format,
                    bundleFormat: manifestRecord.bundleFormat,
                    bundleCapabilities: manifestRecord.bundleCapabilities,
                    source: candidate.source,
                    rootDir: candidate.rootDir,
                    origin: candidate.origin,
                    workspaceDir: candidate.workspaceDir,
                    enabled: false,
                    activationState,
                    configSchema: Boolean(manifestRecord.configSchema),
                    contracts: manifestRecord.contracts,
                });
                record.status = "disabled";
                record.error = `overridden by ${existingOrigin} plugin`;
                markPluginActivationDisabled(record, record.error);
                registry.plugins.push(record);
                continue;
            }
            const enableState = (0, config_state_js_1.resolveEffectiveEnableState)({
                id: pluginId,
                origin: candidate.origin,
                config: normalized,
                rootConfig: cfg,
                enabledByDefault: manifestRecord.enabledByDefault,
                activationSource,
            });
            const entry = normalized.entries[pluginId];
            const record = createPluginRecord({
                id: pluginId,
                name: manifestRecord.name ?? pluginId,
                description: manifestRecord.description,
                version: manifestRecord.version,
                format: manifestRecord.format,
                bundleFormat: manifestRecord.bundleFormat,
                bundleCapabilities: manifestRecord.bundleCapabilities,
                source: candidate.source,
                rootDir: candidate.rootDir,
                origin: candidate.origin,
                workspaceDir: candidate.workspaceDir,
                enabled: enableState.enabled,
                activationState,
                configSchema: Boolean(manifestRecord.configSchema),
                contracts: manifestRecord.contracts,
            });
            record.kind = manifestRecord.kind;
            record.configUiHints = manifestRecord.configUiHints;
            record.configJsonSchema = manifestRecord.configSchema;
            const pushPluginLoadError = (message) => {
                record.status = "error";
                record.error = message;
                record.failedAt = new Date();
                record.failurePhase = "validation";
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                registry.diagnostics.push({
                    level: "error",
                    pluginId: record.id,
                    source: record.source,
                    message: record.error,
                });
            };
            const registrationMode = enableState.enabled
                ? !validateOnly &&
                    shouldLoadChannelPluginInSetupRuntime({
                        manifestChannels: manifestRecord.channels,
                        setupSource: manifestRecord.setupSource,
                        startupDeferConfiguredChannelFullLoadUntilAfterListen: manifestRecord.startupDeferConfiguredChannelFullLoadUntilAfterListen,
                        cfg,
                        env,
                        preferSetupRuntimeForChannelPlugins,
                    })
                    ? "setup-runtime"
                    : "full"
                : includeSetupOnlyChannelPlugins &&
                    !validateOnly &&
                    onlyPluginIdSet &&
                    manifestRecord.channels.length > 0
                    ? "setup-only"
                    : null;
            if (!registrationMode) {
                record.status = "disabled";
                record.error = enableState.reason;
                markPluginActivationDisabled(record, enableState.reason);
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                continue;
            }
            if (!enableState.enabled) {
                record.status = "disabled";
                record.error = enableState.reason;
                markPluginActivationDisabled(record, enableState.reason);
            }
            if (record.format === "bundle") {
                const unsupportedCapabilities = (record.bundleCapabilities ?? []).filter((capability) => capability !== "skills" &&
                    capability !== "mcpServers" &&
                    capability !== "settings" &&
                    !((capability === "commands" ||
                        capability === "agents" ||
                        capability === "outputStyles" ||
                        capability === "lspServers") &&
                        (record.bundleFormat === "claude" || record.bundleFormat === "cursor")) &&
                    !(capability === "hooks" &&
                        (record.bundleFormat === "codex" || record.bundleFormat === "claude")));
                for (const capability of unsupportedCapabilities) {
                    registry.diagnostics.push({
                        level: "warn",
                        pluginId: record.id,
                        source: record.source,
                        message: `bundle capability detected but not wired into OpenClaw yet: ${capability}`,
                    });
                }
                if (enableState.enabled &&
                    record.rootDir &&
                    record.bundleFormat &&
                    (record.bundleCapabilities ?? []).includes("mcpServers")) {
                    const runtimeSupport = (0, bundle_mcp_js_1.inspectBundleMcpRuntimeSupport)({
                        pluginId: record.id,
                        rootDir: record.rootDir,
                        bundleFormat: record.bundleFormat,
                    });
                    for (const message of runtimeSupport.diagnostics) {
                        registry.diagnostics.push({
                            level: "warn",
                            pluginId: record.id,
                            source: record.source,
                            message,
                        });
                    }
                    if (runtimeSupport.unsupportedServerNames.length > 0) {
                        registry.diagnostics.push({
                            level: "warn",
                            pluginId: record.id,
                            source: record.source,
                            message: "bundle MCP servers use unsupported transports or incomplete configs " +
                                `(stdio only today): ${runtimeSupport.unsupportedServerNames.join(", ")}`,
                        });
                    }
                }
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                continue;
            }
            // Fast-path bundled memory plugins that are guaranteed disabled by slot policy.
            // This avoids opening/importing heavy memory plugin modules that will never register.
            // Exception: the dreaming engine (memory-core by default) must load alongside the
            // selected memory slot plugin so dreaming can run even when lancedb holds the slot.
            if (registrationMode === "full" &&
                candidate.origin === "bundled" &&
                (0, slots_js_1.hasKind)(manifestRecord.kind, "memory")) {
                if (pluginId !== dreamingEngineId) {
                    const earlyMemoryDecision = (0, config_state_js_1.resolveMemorySlotDecision)({
                        id: record.id,
                        kind: manifestRecord.kind,
                        slot: memorySlot,
                        selectedId: selectedMemoryPluginId,
                    });
                    if (!earlyMemoryDecision.enabled) {
                        record.enabled = false;
                        record.status = "disabled";
                        record.error = earlyMemoryDecision.reason;
                        markPluginActivationDisabled(record, earlyMemoryDecision.reason);
                        registry.plugins.push(record);
                        seenIds.set(pluginId, candidate.origin);
                        continue;
                    }
                }
            }
            if (!manifestRecord.configSchema) {
                pushPluginLoadError("missing config schema");
                continue;
            }
            if (!shouldLoadModules && registrationMode === "full") {
                const memoryDecision = (0, config_state_js_1.resolveMemorySlotDecision)({
                    id: record.id,
                    kind: record.kind,
                    slot: memorySlot,
                    selectedId: selectedMemoryPluginId,
                });
                if (!memoryDecision.enabled && pluginId !== dreamingEngineId) {
                    record.enabled = false;
                    record.status = "disabled";
                    record.error = memoryDecision.reason;
                    markPluginActivationDisabled(record, memoryDecision.reason);
                    registry.plugins.push(record);
                    seenIds.set(pluginId, candidate.origin);
                    continue;
                }
                if (memoryDecision.selected && (0, slots_js_1.hasKind)(record.kind, "memory")) {
                    selectedMemoryPluginId = record.id;
                    memorySlotMatched = true;
                    record.memorySlotSelected = true;
                }
            }
            const validatedConfig = validatePluginConfig({
                schema: manifestRecord.configSchema,
                cacheKey: manifestRecord.schemaCacheKey,
                value: entry?.config,
            });
            if (!validatedConfig.ok) {
                logger.error(`[plugins] ${record.id} invalid config: ${validatedConfig.errors?.join(", ")}`);
                pushPluginLoadError(`invalid config: ${validatedConfig.errors?.join(", ")}`);
                continue;
            }
            if (!shouldLoadModules) {
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                continue;
            }
            const pluginRoot = safeRealpathOrResolve(candidate.rootDir);
            const loadSource = (registrationMode === "setup-only" || registrationMode === "setup-runtime") &&
                manifestRecord.setupSource
                ? manifestRecord.setupSource
                : candidate.source;
            const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
                absolutePath: loadSource,
                rootPath: pluginRoot,
                boundaryLabel: "plugin root",
                rejectHardlinks: candidate.origin !== "bundled",
                skipLexicalRootCheck: true,
            });
            if (!opened.ok) {
                pushPluginLoadError("plugin entry path escapes plugin root or fails alias checks");
                continue;
            }
            const safeSource = opened.path;
            node_fs_1.default.closeSync(opened.fd);
            const safeImportSource = toSafeImportPath(safeSource);
            let mod = null;
            try {
                // Track the plugin as imported once module evaluation begins. Top-level
                // code may have already executed even if evaluation later throws.
                (0, runtime_js_1.recordImportedPluginId)(record.id);
                mod = profilePluginLoaderSync({
                    phase: registrationMode,
                    pluginId: record.id,
                    source: safeSource,
                    run: () => getJiti(safeSource)(safeImportSource),
                });
            }
            catch (err) {
                recordPluginError({
                    logger,
                    registry,
                    record,
                    seenIds,
                    pluginId,
                    origin: candidate.origin,
                    phase: "load",
                    error: err,
                    logPrefix: `[plugins] ${record.id} failed to load from ${record.source}: `,
                    diagnosticMessagePrefix: "failed to load plugin: ",
                });
                continue;
            }
            if ((registrationMode === "setup-only" || registrationMode === "setup-runtime") &&
                manifestRecord.setupSource) {
                const setupRegistration = resolveSetupChannelRegistration(mod);
                if (setupRegistration.loadError) {
                    recordPluginError({
                        logger,
                        registry,
                        record,
                        seenIds,
                        pluginId,
                        origin: candidate.origin,
                        phase: "load",
                        error: setupRegistration.loadError,
                        logPrefix: `[plugins] ${record.id} failed to load setup entry from ${record.source}: `,
                        diagnosticMessagePrefix: "failed to load setup entry: ",
                    });
                    continue;
                }
                if (setupRegistration.plugin) {
                    if (setupRegistration.plugin.id && setupRegistration.plugin.id !== record.id) {
                        pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", setup export uses "${setupRegistration.plugin.id}")`);
                        continue;
                    }
                    const api = createApi(record, {
                        config: cfg,
                        pluginConfig: {},
                        hookPolicy: entry?.hooks,
                        registrationMode,
                    });
                    let mergedSetupRegistration = setupRegistration;
                    let runtimeSetterApplied = false;
                    if (registrationMode === "setup-runtime" &&
                        setupRegistration.usesBundledSetupContract &&
                        candidate.source !== safeSource) {
                        const runtimeOpened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
                            absolutePath: candidate.source,
                            rootPath: pluginRoot,
                            boundaryLabel: "plugin root",
                            rejectHardlinks: candidate.origin !== "bundled",
                            skipLexicalRootCheck: true,
                        });
                        if (!runtimeOpened.ok) {
                            pushPluginLoadError("plugin entry path escapes plugin root or fails alias checks");
                            continue;
                        }
                        const safeRuntimeSource = runtimeOpened.path;
                        node_fs_1.default.closeSync(runtimeOpened.fd);
                        const safeRuntimeImportSource = toSafeImportPath(safeRuntimeSource);
                        let runtimeMod = null;
                        try {
                            runtimeMod = profilePluginLoaderSync({
                                phase: "load-setup-runtime-entry",
                                pluginId: record.id,
                                source: safeRuntimeSource,
                                run: () => getJiti(safeRuntimeSource)(safeRuntimeImportSource),
                            });
                        }
                        catch (err) {
                            recordPluginError({
                                logger,
                                registry,
                                record,
                                seenIds,
                                pluginId,
                                origin: candidate.origin,
                                phase: "load",
                                error: err,
                                logPrefix: `[plugins] ${record.id} failed to load setup-runtime entry from ${record.source}: `,
                                diagnosticMessagePrefix: "failed to load setup-runtime entry: ",
                            });
                            continue;
                        }
                        const runtimeRegistration = resolveBundledRuntimeChannelRegistration(runtimeMod);
                        if (runtimeRegistration.id && runtimeRegistration.id !== record.id) {
                            pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", runtime entry uses "${runtimeRegistration.id}")`);
                            continue;
                        }
                        if (runtimeRegistration.setChannelRuntime) {
                            try {
                                runtimeRegistration.setChannelRuntime(api.runtime);
                                runtimeSetterApplied = true;
                            }
                            catch (err) {
                                recordPluginError({
                                    logger,
                                    registry,
                                    record,
                                    seenIds,
                                    pluginId,
                                    origin: candidate.origin,
                                    phase: "load",
                                    error: err,
                                    logPrefix: `[plugins] ${record.id} failed to apply setup-runtime channel runtime from ${record.source}: `,
                                    diagnosticMessagePrefix: "failed to apply setup-runtime channel runtime: ",
                                });
                                continue;
                            }
                        }
                        const runtimePluginRegistration = loadBundledRuntimeChannelPlugin({
                            registration: runtimeRegistration,
                        });
                        if (runtimePluginRegistration.loadError) {
                            recordPluginError({
                                logger,
                                registry,
                                record,
                                seenIds,
                                pluginId,
                                origin: candidate.origin,
                                phase: "load",
                                error: runtimePluginRegistration.loadError,
                                logPrefix: `[plugins] ${record.id} failed to load setup-runtime channel entry from ${record.source}: `,
                                diagnosticMessagePrefix: "failed to load setup-runtime channel entry: ",
                            });
                            continue;
                        }
                        if (runtimePluginRegistration.plugin) {
                            if (runtimePluginRegistration.plugin.id &&
                                runtimePluginRegistration.plugin.id !== record.id) {
                                pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", runtime export uses "${runtimePluginRegistration.plugin.id}")`);
                                continue;
                            }
                            mergedSetupRegistration = {
                                ...setupRegistration,
                                plugin: mergeSetupRuntimeChannelPlugin(runtimePluginRegistration.plugin, setupRegistration.plugin),
                                setChannelRuntime: runtimeRegistration.setChannelRuntime ?? setupRegistration.setChannelRuntime,
                            };
                        }
                    }
                    const mergedSetupPlugin = mergedSetupRegistration.plugin;
                    if (!mergedSetupPlugin) {
                        continue;
                    }
                    if (mergedSetupPlugin.id && mergedSetupPlugin.id !== record.id) {
                        pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", setup export uses "${mergedSetupPlugin.id}")`);
                        continue;
                    }
                    if (!runtimeSetterApplied) {
                        try {
                            mergedSetupRegistration.setChannelRuntime?.(api.runtime);
                        }
                        catch (err) {
                            recordPluginError({
                                logger,
                                registry,
                                record,
                                seenIds,
                                pluginId,
                                origin: candidate.origin,
                                phase: "load",
                                error: err,
                                logPrefix: `[plugins] ${record.id} failed to apply setup channel runtime from ${record.source}: `,
                                diagnosticMessagePrefix: "failed to apply setup channel runtime: ",
                            });
                            continue;
                        }
                    }
                    api.registerChannel(mergedSetupPlugin);
                    registry.plugins.push(record);
                    seenIds.set(pluginId, candidate.origin);
                    continue;
                }
            }
            const resolved = resolvePluginModuleExport(mod);
            const definition = resolved.definition;
            const register = resolved.register;
            if (definition?.id && definition.id !== record.id) {
                pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", export uses "${definition.id}")`);
                continue;
            }
            record.name = definition?.name ?? record.name;
            record.description = definition?.description ?? record.description;
            record.version = definition?.version ?? record.version;
            const manifestKind = record.kind;
            const exportKind = definition?.kind;
            if (manifestKind && exportKind && !(0, slots_js_1.kindsEqual)(manifestKind, exportKind)) {
                registry.diagnostics.push({
                    level: "warn",
                    pluginId: record.id,
                    source: record.source,
                    message: `plugin kind mismatch (manifest uses "${String(manifestKind)}", export uses "${String(exportKind)}")`,
                });
            }
            record.kind = definition?.kind ?? record.kind;
            if ((0, slots_js_1.hasKind)(record.kind, "memory") && memorySlot === record.id) {
                memorySlotMatched = true;
            }
            if (registrationMode === "full") {
                if (pluginId !== dreamingEngineId) {
                    const memoryDecision = (0, config_state_js_1.resolveMemorySlotDecision)({
                        id: record.id,
                        kind: record.kind,
                        slot: memorySlot,
                        selectedId: selectedMemoryPluginId,
                    });
                    if (!memoryDecision.enabled) {
                        record.enabled = false;
                        record.status = "disabled";
                        record.error = memoryDecision.reason;
                        markPluginActivationDisabled(record, memoryDecision.reason);
                        registry.plugins.push(record);
                        seenIds.set(pluginId, candidate.origin);
                        continue;
                    }
                    if (memoryDecision.selected && (0, slots_js_1.hasKind)(record.kind, "memory")) {
                        selectedMemoryPluginId = record.id;
                        record.memorySlotSelected = true;
                    }
                }
            }
            if (registrationMode === "full") {
                if (definition?.reload) {
                    registerReload(record, definition.reload);
                }
                for (const nodeHostCommand of definition?.nodeHostCommands ?? []) {
                    registerNodeHostCommand(record, nodeHostCommand);
                }
                for (const collector of definition?.securityAuditCollectors ?? []) {
                    registerSecurityAuditCollector(record, collector);
                }
            }
            if (validateOnly) {
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                continue;
            }
            if (typeof register !== "function") {
                logger.error(`[plugins] ${record.id} missing register/activate export`);
                pushPluginLoadError("plugin export missing register/activate");
                continue;
            }
            const api = createApi(record, {
                config: cfg,
                pluginConfig: validatedConfig.value,
                hookPolicy: entry?.hooks,
                registrationMode,
            });
            const registrySnapshot = snapshotPluginRegistry(registry);
            const previousAgentHarnesses = (0, registry_js_1.listRegisteredAgentHarnesses)();
            const previousCompactionProviders = (0, compaction_provider_js_1.listRegisteredCompactionProviders)();
            const previousMemoryEmbeddingProviders = (0, memory_embedding_providers_js_1.listRegisteredMemoryEmbeddingProviders)();
            const previousMemoryFlushPlanResolver = (0, memory_state_js_1.getMemoryFlushPlanResolver)();
            const previousMemoryPromptBuilder = (0, memory_state_js_1.getMemoryPromptSectionBuilder)();
            const previousMemoryCorpusSupplements = (0, memory_state_js_1.listMemoryCorpusSupplements)();
            const previousMemoryPromptSupplements = (0, memory_state_js_1.listMemoryPromptSupplements)();
            const previousMemoryRuntime = (0, memory_state_js_1.getMemoryRuntime)();
            try {
                runPluginRegisterSync(register, api);
                // Snapshot loads should not replace process-global runtime prompt state.
                if (!shouldActivate) {
                    (0, registry_js_1.restoreRegisteredAgentHarnesses)(previousAgentHarnesses);
                    (0, compaction_provider_js_1.restoreRegisteredCompactionProviders)(previousCompactionProviders);
                    (0, memory_embedding_providers_js_1.restoreRegisteredMemoryEmbeddingProviders)(previousMemoryEmbeddingProviders);
                    (0, memory_state_js_1.restoreMemoryPluginState)({
                        corpusSupplements: previousMemoryCorpusSupplements,
                        promptBuilder: previousMemoryPromptBuilder,
                        promptSupplements: previousMemoryPromptSupplements,
                        flushPlanResolver: previousMemoryFlushPlanResolver,
                        runtime: previousMemoryRuntime,
                    });
                }
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
            }
            catch (err) {
                rollbackPluginGlobalSideEffects(record.id);
                restorePluginRegistry(registry, registrySnapshot);
                (0, registry_js_1.restoreRegisteredAgentHarnesses)(previousAgentHarnesses);
                (0, compaction_provider_js_1.restoreRegisteredCompactionProviders)(previousCompactionProviders);
                (0, memory_embedding_providers_js_1.restoreRegisteredMemoryEmbeddingProviders)(previousMemoryEmbeddingProviders);
                (0, memory_state_js_1.restoreMemoryPluginState)({
                    corpusSupplements: previousMemoryCorpusSupplements,
                    promptBuilder: previousMemoryPromptBuilder,
                    promptSupplements: previousMemoryPromptSupplements,
                    flushPlanResolver: previousMemoryFlushPlanResolver,
                    runtime: previousMemoryRuntime,
                });
                recordPluginError({
                    logger,
                    registry,
                    record,
                    seenIds,
                    pluginId,
                    origin: candidate.origin,
                    phase: "register",
                    error: err,
                    logPrefix: `[plugins] ${record.id} failed during register from ${record.source}: `,
                    diagnosticMessagePrefix: "plugin failed during register: ",
                });
            }
        }
        // Scoped snapshot loads may intentionally omit the configured memory plugin, so only
        // emit the missing-memory diagnostic for full registry loads.
        if (!onlyPluginIdSet && typeof memorySlot === "string" && !memorySlotMatched) {
            registry.diagnostics.push({
                level: "warn",
                message: `memory slot plugin not found or not marked as memory: ${memorySlot}`,
            });
        }
        warnAboutUntrackedLoadedPlugins({
            registry,
            provenance,
            allowlist: normalized.allow,
            emitWarning: shouldActivate,
            logger,
            env,
        });
        maybeThrowOnPluginLoadError(registry, options.throwOnLoadError);
        if (shouldActivate && options.mode !== "validate") {
            const failedPlugins = registry.plugins.filter((plugin) => plugin.failedAt != null);
            if (failedPlugins.length > 0) {
                logger.warn(`[plugins] ${failedPlugins.length} plugin(s) failed to initialize (${formatPluginFailureSummary(failedPlugins)}). Run 'openclaw plugins list' for details.`);
            }
        }
        if (cacheEnabled) {
            setCachedPluginRegistry(cacheKey, {
                memoryCapability: (0, memory_state_js_1.getMemoryCapabilityRegistration)(),
                memoryCorpusSupplements: (0, memory_state_js_1.listMemoryCorpusSupplements)(),
                registry,
                agentHarnesses: (0, registry_js_1.listRegisteredAgentHarnesses)(),
                compactionProviders: (0, compaction_provider_js_1.listRegisteredCompactionProviders)(),
                memoryEmbeddingProviders: (0, memory_embedding_providers_js_1.listRegisteredMemoryEmbeddingProviders)(),
                memoryFlushPlanResolver: (0, memory_state_js_1.getMemoryFlushPlanResolver)(),
                memoryPromptBuilder: (0, memory_state_js_1.getMemoryPromptSectionBuilder)(),
                memoryPromptSupplements: (0, memory_state_js_1.listMemoryPromptSupplements)(),
                memoryRuntime: (0, memory_state_js_1.getMemoryRuntime)(),
            });
        }
        if (shouldActivate) {
            activatePluginRegistry(registry, cacheKey, runtimeSubagentMode, options.workspaceDir);
        }
        return registry;
    }
    finally {
        inFlightPluginRegistryLoads.delete(cacheKey);
    }
}
async function loadOpenClawPluginCliRegistry(options = {}) {
    const { env, cfg, normalized, activationSource, autoEnabledReasons, onlyPluginIds, cacheKey } = resolvePluginLoadCacheContext({
        ...options,
        activate: false,
        cache: false,
    });
    const logger = options.logger ?? defaultLogger();
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)(onlyPluginIds);
    const getJiti = createPluginJitiLoader(options);
    const { registry, registerCli } = (0, registry_js_2.createPluginRegistry)({
        logger,
        runtime: {},
        coreGatewayHandlers: options.coreGatewayHandlers,
        activateGlobalSideEffects: false,
    });
    const discovery = (0, discovery_js_1.discoverOpenClawPlugins)({
        workspaceDir: options.workspaceDir,
        extraPaths: normalized.loadPaths,
        cache: false,
        env,
    });
    const manifestRegistry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: cfg,
        workspaceDir: options.workspaceDir,
        cache: false,
        env,
        candidates: discovery.candidates,
        diagnostics: discovery.diagnostics,
    });
    pushDiagnostics(registry.diagnostics, manifestRegistry.diagnostics);
    warnWhenAllowlistIsOpen({
        emitWarning: false,
        logger,
        pluginsEnabled: normalized.enabled,
        allow: normalized.allow,
        warningCacheKey: `${cacheKey}::cli-metadata`,
        discoverablePlugins: manifestRegistry.plugins
            .filter((plugin) => !onlyPluginIdSet || onlyPluginIdSet.has(plugin.id))
            .map((plugin) => ({
            id: plugin.id,
            source: plugin.source,
            origin: plugin.origin,
        })),
    });
    const provenance = buildProvenanceIndex({
        config: cfg,
        normalizedLoadPaths: normalized.loadPaths,
        env,
    });
    const manifestByRoot = new Map(manifestRegistry.plugins.map((record) => [record.rootDir, record]));
    const orderedCandidates = [...discovery.candidates].toSorted((left, right) => {
        return compareDuplicateCandidateOrder({
            left,
            right,
            manifestByRoot,
            provenance,
            env,
        });
    });
    const seenIds = new Map();
    const memorySlot = normalized.slots.memory;
    let selectedMemoryPluginId = null;
    const dreamingEngineId = resolveDreamingSidecarEngineId({ cfg, memorySlot });
    for (const candidate of orderedCandidates) {
        const manifestRecord = manifestByRoot.get(candidate.rootDir);
        if (!manifestRecord) {
            continue;
        }
        const pluginId = manifestRecord.id;
        if (!matchesScopedPluginRequest({
            onlyPluginIdSet,
            pluginId,
        })) {
            continue;
        }
        const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: pluginId,
            origin: candidate.origin,
            config: normalized,
            rootConfig: cfg,
            enabledByDefault: manifestRecord.enabledByDefault,
            activationSource,
            autoEnabledReason: formatAutoEnabledActivationReason(autoEnabledReasons[pluginId]),
        });
        const existingOrigin = seenIds.get(pluginId);
        if (existingOrigin) {
            const record = createPluginRecord({
                id: pluginId,
                name: manifestRecord.name ?? pluginId,
                description: manifestRecord.description,
                version: manifestRecord.version,
                format: manifestRecord.format,
                bundleFormat: manifestRecord.bundleFormat,
                bundleCapabilities: manifestRecord.bundleCapabilities,
                source: candidate.source,
                rootDir: candidate.rootDir,
                origin: candidate.origin,
                workspaceDir: candidate.workspaceDir,
                enabled: false,
                activationState,
                configSchema: Boolean(manifestRecord.configSchema),
                contracts: manifestRecord.contracts,
            });
            record.status = "disabled";
            record.error = `overridden by ${existingOrigin} plugin`;
            markPluginActivationDisabled(record, record.error);
            registry.plugins.push(record);
            continue;
        }
        const enableState = (0, config_state_js_1.resolveEffectiveEnableState)({
            id: pluginId,
            origin: candidate.origin,
            config: normalized,
            rootConfig: cfg,
            enabledByDefault: manifestRecord.enabledByDefault,
            activationSource,
        });
        const entry = normalized.entries[pluginId];
        const record = createPluginRecord({
            id: pluginId,
            name: manifestRecord.name ?? pluginId,
            description: manifestRecord.description,
            version: manifestRecord.version,
            format: manifestRecord.format,
            bundleFormat: manifestRecord.bundleFormat,
            bundleCapabilities: manifestRecord.bundleCapabilities,
            source: candidate.source,
            rootDir: candidate.rootDir,
            origin: candidate.origin,
            workspaceDir: candidate.workspaceDir,
            enabled: enableState.enabled,
            activationState,
            configSchema: Boolean(manifestRecord.configSchema),
            contracts: manifestRecord.contracts,
        });
        record.kind = manifestRecord.kind;
        record.configUiHints = manifestRecord.configUiHints;
        record.configJsonSchema = manifestRecord.configSchema;
        const pushPluginLoadError = (message) => {
            record.status = "error";
            record.error = message;
            record.failedAt = new Date();
            record.failurePhase = "validation";
            registry.plugins.push(record);
            seenIds.set(pluginId, candidate.origin);
            registry.diagnostics.push({
                level: "error",
                pluginId: record.id,
                source: record.source,
                message: record.error,
            });
        };
        if (!enableState.enabled) {
            record.status = "disabled";
            record.error = enableState.reason;
            markPluginActivationDisabled(record, enableState.reason);
            registry.plugins.push(record);
            seenIds.set(pluginId, candidate.origin);
            continue;
        }
        if (record.format === "bundle") {
            registry.plugins.push(record);
            seenIds.set(pluginId, candidate.origin);
            continue;
        }
        if (!manifestRecord.configSchema) {
            pushPluginLoadError("missing config schema");
            continue;
        }
        const validatedConfig = validatePluginConfig({
            schema: manifestRecord.configSchema,
            cacheKey: manifestRecord.schemaCacheKey,
            value: entry?.config,
        });
        if (!validatedConfig.ok) {
            logger.error(`[plugins] ${record.id} invalid config: ${validatedConfig.errors?.join(", ")}`);
            pushPluginLoadError(`invalid config: ${validatedConfig.errors?.join(", ")}`);
            continue;
        }
        const pluginRoot = safeRealpathOrResolve(candidate.rootDir);
        const cliMetadataSource = resolveCliMetadataEntrySource(candidate.rootDir);
        const sourceForCliMetadata = candidate.origin === "bundled" ? cliMetadataSource : (cliMetadataSource ?? candidate.source);
        if (!sourceForCliMetadata) {
            record.status = "loaded";
            registry.plugins.push(record);
            seenIds.set(pluginId, candidate.origin);
            continue;
        }
        const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
            absolutePath: sourceForCliMetadata,
            rootPath: pluginRoot,
            boundaryLabel: "plugin root",
            rejectHardlinks: candidate.origin !== "bundled",
            skipLexicalRootCheck: true,
        });
        if (!opened.ok) {
            pushPluginLoadError("plugin entry path escapes plugin root or fails alias checks");
            continue;
        }
        const safeSource = opened.path;
        node_fs_1.default.closeSync(opened.fd);
        const safeImportSource = toSafeImportPath(safeSource);
        let mod = null;
        try {
            mod = profilePluginLoaderSync({
                phase: "cli-metadata",
                pluginId: record.id,
                source: safeSource,
                run: () => getJiti(safeSource)(safeImportSource),
            });
        }
        catch (err) {
            recordPluginError({
                logger,
                registry,
                record,
                seenIds,
                pluginId,
                origin: candidate.origin,
                phase: "load",
                error: err,
                logPrefix: `[plugins] ${record.id} failed to load from ${record.source}: `,
                diagnosticMessagePrefix: "failed to load plugin: ",
            });
            continue;
        }
        const resolved = resolvePluginModuleExport(mod);
        const definition = resolved.definition;
        const register = resolved.register;
        if (definition?.id && definition.id !== record.id) {
            pushPluginLoadError(`plugin id mismatch (config uses "${record.id}", export uses "${definition.id}")`);
            continue;
        }
        record.name = definition?.name ?? record.name;
        record.description = definition?.description ?? record.description;
        record.version = definition?.version ?? record.version;
        const manifestKind = record.kind;
        const exportKind = definition?.kind;
        if (manifestKind && exportKind && !(0, slots_js_1.kindsEqual)(manifestKind, exportKind)) {
            registry.diagnostics.push({
                level: "warn",
                pluginId: record.id,
                source: record.source,
                message: `plugin kind mismatch (manifest uses "${String(manifestKind)}", export uses "${String(exportKind)}")`,
            });
        }
        record.kind = definition?.kind ?? record.kind;
        if (pluginId !== dreamingEngineId) {
            const memoryDecision = (0, config_state_js_1.resolveMemorySlotDecision)({
                id: record.id,
                kind: record.kind,
                slot: memorySlot,
                selectedId: selectedMemoryPluginId,
            });
            if (!memoryDecision.enabled) {
                record.enabled = false;
                record.status = "disabled";
                record.error = memoryDecision.reason;
                markPluginActivationDisabled(record, memoryDecision.reason);
                registry.plugins.push(record);
                seenIds.set(pluginId, candidate.origin);
                continue;
            }
            if (memoryDecision.selected && (0, slots_js_1.hasKind)(record.kind, "memory")) {
                selectedMemoryPluginId = record.id;
                record.memorySlotSelected = true;
            }
        }
        if (typeof register !== "function") {
            logger.error(`[plugins] ${record.id} missing register/activate export`);
            pushPluginLoadError("plugin export missing register/activate");
            continue;
        }
        const api = (0, api_builder_js_1.buildPluginApi)({
            id: record.id,
            name: record.name,
            version: record.version,
            description: record.description,
            source: record.source,
            rootDir: record.rootDir,
            registrationMode: "cli-metadata",
            config: cfg,
            pluginConfig: validatedConfig.value,
            runtime: {},
            logger,
            resolvePath: (input) => (0, utils_js_1.resolveUserPath)(input),
            handlers: {
                registerCli: (registrar, opts) => registerCli(record, registrar, opts),
            },
        });
        const registrySnapshot = snapshotPluginRegistry(registry);
        try {
            runPluginRegisterSync(register, api);
            registry.plugins.push(record);
            seenIds.set(pluginId, candidate.origin);
        }
        catch (err) {
            restorePluginRegistry(registry, registrySnapshot);
            recordPluginError({
                logger,
                registry,
                record,
                seenIds,
                pluginId,
                origin: candidate.origin,
                phase: "register",
                error: err,
                logPrefix: `[plugins] ${record.id} failed during register from ${record.source}: `,
                diagnosticMessagePrefix: "plugin failed during register: ",
            });
        }
    }
    return registry;
}
function safeRealpathOrResolve(value) {
    try {
        return node_fs_1.default.realpathSync(value);
    }
    catch {
        return node_path_1.default.resolve(value);
    }
}
function resolveCliMetadataEntrySource(rootDir) {
    for (const basename of CLI_METADATA_ENTRY_BASENAMES) {
        const candidate = node_path_1.default.join(rootDir, basename);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}
