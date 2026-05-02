"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configMayNeedPluginAutoEnable = configMayNeedPluginAutoEnable;
exports.resolvePluginAutoEnableCandidateReason = resolvePluginAutoEnableCandidateReason;
exports.resolveConfiguredPluginAutoEnableCandidates = resolveConfiguredPluginAutoEnableCandidates;
exports.resolvePluginAutoEnableManifestRegistry = resolvePluginAutoEnableManifestRegistry;
exports.materializePluginAutoEnableCandidatesInternal = materializePluginAutoEnableCandidatesInternal;
const harness_runtimes_js_1 = require("../agents/harness-runtimes.js");
const provider_id_js_1 = require("../agents/provider-id.js");
const config_presence_js_1 = require("../channels/config-presence.js");
const registry_js_1 = require("../channels/registry.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const providers_js_1 = require("../plugins/providers.js");
const setup_registry_js_1 = require("../plugins/setup-registry.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const channel_configured_js_1 = require("./channel-configured.js");
const plugin_auto_enable_prefer_over_js_1 = require("./plugin-auto-enable.prefer-over.js");
const plugins_allowlist_js_1 = require("./plugins-allowlist.js");
const prototype_keys_js_1 = require("./prototype-keys.js");
const EMPTY_PLUGIN_MANIFEST_REGISTRY = {
    plugins: [],
    diagnostics: [],
};
function resolveAutoEnableProviderPluginIds(registry) {
    const entries = new Map();
    for (const plugin of registry.plugins) {
        for (const providerId of plugin.autoEnableWhenConfiguredProviders ?? []) {
            if (!entries.has(providerId)) {
                entries.set(providerId, plugin.id);
            }
        }
    }
    return Object.fromEntries(entries);
}
function collectModelRefs(cfg) {
    const refs = [];
    const pushModelRef = (value) => {
        if (typeof value === "string" && value.trim()) {
            refs.push(value.trim());
        }
    };
    const collectFromAgent = (agent) => {
        if (!agent) {
            return;
        }
        const model = agent.model;
        if (typeof model === "string") {
            pushModelRef(model);
        }
        else if ((0, utils_js_1.isRecord)(model)) {
            pushModelRef(model.primary);
            const fallbacks = model.fallbacks;
            if (Array.isArray(fallbacks)) {
                for (const entry of fallbacks) {
                    pushModelRef(entry);
                }
            }
        }
        const models = agent.models;
        if ((0, utils_js_1.isRecord)(models)) {
            for (const key of Object.keys(models)) {
                pushModelRef(key);
            }
        }
    };
    collectFromAgent(cfg.agents?.defaults);
    const list = cfg.agents?.list;
    if (Array.isArray(list)) {
        for (const entry of list) {
            if ((0, utils_js_1.isRecord)(entry)) {
                collectFromAgent(entry);
            }
        }
    }
    return refs;
}
function extractProviderFromModelRef(value) {
    const trimmed = value.trim();
    const slash = trimmed.indexOf("/");
    if (slash <= 0) {
        return null;
    }
    return (0, provider_id_js_1.normalizeProviderId)(trimmed.slice(0, slash));
}
function hasConfiguredEmbeddedHarnessRuntime(cfg, env) {
    return (0, harness_runtimes_js_1.collectConfiguredAgentHarnessRuntimes)(cfg, env).length > 0;
}
function resolveAgentHarnessOwnerPluginIds(registry, runtime) {
    const normalizedRuntime = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(runtime);
    if (!normalizedRuntime) {
        return [];
    }
    return registry.plugins
        .filter((plugin) => (plugin.activation?.onAgentHarnesses ?? []).some((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry) === normalizedRuntime))
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function isProviderConfigured(cfg, providerId) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(providerId);
    const profiles = cfg.auth?.profiles;
    if (profiles && typeof profiles === "object") {
        for (const profile of Object.values(profiles)) {
            if (!(0, utils_js_1.isRecord)(profile)) {
                continue;
            }
            const provider = (0, provider_id_js_1.normalizeProviderId)(profile.provider ?? "");
            if (provider === normalized) {
                return true;
            }
        }
    }
    const providerConfig = cfg.models?.providers;
    if (providerConfig && typeof providerConfig === "object") {
        for (const key of Object.keys(providerConfig)) {
            if ((0, provider_id_js_1.normalizeProviderId)(key) === normalized) {
                return true;
            }
        }
    }
    for (const ref of collectModelRefs(cfg)) {
        const provider = extractProviderFromModelRef(ref);
        if (provider && provider === normalized) {
            return true;
        }
    }
    return false;
}
function hasPluginOwnedWebSearchConfig(cfg, pluginId) {
    const pluginConfig = cfg.plugins?.entries?.[pluginId]?.config;
    return (0, utils_js_1.isRecord)(pluginConfig) && (0, utils_js_1.isRecord)(pluginConfig.webSearch);
}
function hasPluginOwnedWebFetchConfig(cfg, pluginId) {
    const pluginConfig = cfg.plugins?.entries?.[pluginId]?.config;
    return (0, utils_js_1.isRecord)(pluginConfig) && (0, utils_js_1.isRecord)(pluginConfig.webFetch);
}
function resolvePluginOwnedToolConfigKeys(plugin) {
    if ((plugin.contracts?.tools?.length ?? 0) === 0) {
        return [];
    }
    const properties = (0, utils_js_1.isRecord)(plugin.configSchema) ? plugin.configSchema.properties : undefined;
    if (!(0, utils_js_1.isRecord)(properties)) {
        return [];
    }
    return Object.keys(properties).filter((key) => key !== "webSearch" && key !== "webFetch");
}
function hasPluginOwnedToolConfig(cfg, plugin) {
    const pluginConfig = cfg.plugins?.entries?.[plugin.id]?.config;
    if (!(0, utils_js_1.isRecord)(pluginConfig)) {
        return false;
    }
    return resolvePluginOwnedToolConfigKeys(plugin).some((key) => pluginConfig[key] !== undefined);
}
function resolveProviderPluginsWithOwnedWebSearch(registry) {
    return registry.plugins
        .filter((plugin) => (plugin.providers?.length ?? 0) > 0)
        .filter((plugin) => (plugin.contracts?.webSearchProviders?.length ?? 0) > 0);
}
function resolveProviderPluginsWithOwnedWebFetch(registry) {
    return registry.plugins.filter((plugin) => (plugin.contracts?.webFetchProviders?.length ?? 0) > 0);
}
function resolvePluginsWithOwnedToolConfig(registry) {
    return registry.plugins.filter((plugin) => (plugin.contracts?.tools?.length ?? 0) > 0);
}
function resolvePluginIdForConfiguredWebFetchProvider(providerId, env) {
    return (0, manifest_registry_js_1.resolveManifestContractOwnerPluginId)({
        contract: "webFetchProviders",
        value: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(providerId) ?? "",
        origin: "bundled",
        env,
    });
}
function buildChannelToPluginIdMap(registry) {
    const map = new Map();
    for (const record of registry.plugins) {
        for (const channelId of record.channels ?? []) {
            if (channelId && !map.has(channelId)) {
                map.set(channelId, record.id);
            }
        }
    }
    return map;
}
function resolvePluginIdForChannel(channelId, channelToPluginId) {
    const builtInId = (0, registry_js_1.normalizeChatChannelId)(channelId);
    if (builtInId) {
        return builtInId;
    }
    return channelToPluginId.get(channelId) ?? channelId;
}
function collectCandidateChannelIds(cfg, env) {
    return (0, config_presence_js_1.listPotentialConfiguredChannelIds)(cfg, env).map((channelId) => (0, registry_js_1.normalizeChatChannelId)(channelId) ?? channelId);
}
function hasConfiguredWebSearchPluginEntry(cfg) {
    const entries = cfg.plugins?.entries;
    return (!!entries &&
        typeof entries === "object" &&
        Object.values(entries).some((entry) => (0, utils_js_1.isRecord)(entry) && (0, utils_js_1.isRecord)(entry.config) && (0, utils_js_1.isRecord)(entry.config.webSearch)));
}
function hasConfiguredWebFetchPluginEntry(cfg) {
    const entries = cfg.plugins?.entries;
    return (!!entries &&
        typeof entries === "object" &&
        Object.values(entries).some((entry) => (0, utils_js_1.isRecord)(entry) && (0, utils_js_1.isRecord)(entry.config) && (0, utils_js_1.isRecord)(entry.config.webFetch)));
}
function hasConfiguredPluginConfigEntry(cfg) {
    const entries = cfg.plugins?.entries;
    return (!!entries &&
        typeof entries === "object" &&
        Object.values(entries).some((entry) => (0, utils_js_1.isRecord)(entry) && (0, utils_js_1.isRecord)(entry.config)));
}
function listContainsNormalized(value, expected) {
    return (Array.isArray(value) &&
        value.some((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry) === expected));
}
function toolPolicyReferencesBrowser(value) {
    return ((0, utils_js_1.isRecord)(value) &&
        (listContainsNormalized(value.allow, "browser") ||
            listContainsNormalized(value.alsoAllow, "browser")));
}
function hasBrowserToolReference(cfg) {
    if (toolPolicyReferencesBrowser(cfg.tools)) {
        return true;
    }
    const agentList = cfg.agents?.list;
    return Array.isArray(agentList)
        ? agentList.some((entry) => (0, utils_js_1.isRecord)(entry) && toolPolicyReferencesBrowser(entry.tools))
        : false;
}
function hasSetupAutoEnableRelevantConfig(cfg) {
    const entries = cfg.plugins?.entries;
    if ((0, utils_js_1.isRecord)(cfg.browser) || (0, utils_js_1.isRecord)(cfg.acp) || hasBrowserToolReference(cfg)) {
        return true;
    }
    if ((0, utils_js_1.isRecord)(entries?.browser) || (0, utils_js_1.isRecord)(entries?.acpx) || (0, utils_js_1.isRecord)(entries?.xai)) {
        return true;
    }
    if ((0, utils_js_1.isRecord)(cfg.tools?.web) && (0, utils_js_1.isRecord)(cfg.tools.web.x_search)) {
        return true;
    }
    return hasConfiguredPluginConfigEntry(cfg);
}
function hasPluginEntries(cfg) {
    const entries = cfg.plugins?.entries;
    return !!entries && typeof entries === "object" && Object.keys(entries).length > 0;
}
function configMayNeedPluginManifestRegistry(cfg, env) {
    const pluginEntries = cfg.plugins?.entries;
    if (Array.isArray(cfg.plugins?.allow) && cfg.plugins.allow.length > 0 && hasPluginEntries(cfg)) {
        return true;
    }
    if (pluginEntries &&
        Object.values(pluginEntries).some((entry) => (0, utils_js_1.isRecord)(entry) && (0, utils_js_1.isRecord)(entry.config))) {
        return true;
    }
    if (cfg.auth?.profiles && Object.keys(cfg.auth.profiles).length > 0) {
        return true;
    }
    if (cfg.models?.providers && Object.keys(cfg.models.providers).length > 0) {
        return true;
    }
    if (collectModelRefs(cfg).length > 0) {
        return true;
    }
    if (hasConfiguredEmbeddedHarnessRuntime(cfg, env)) {
        return true;
    }
    const configuredChannels = cfg.channels;
    if (!configuredChannels || typeof configuredChannels !== "object") {
        return false;
    }
    for (const key of Object.keys(configuredChannels)) {
        if (key === "defaults" || key === "modelByChannel") {
            continue;
        }
        if (!(0, registry_js_1.normalizeChatChannelId)(key)) {
            return true;
        }
    }
    return false;
}
function configMayNeedPluginAutoEnable(cfg, env) {
    if (Array.isArray(cfg.plugins?.allow) && cfg.plugins.allow.length > 0 && hasPluginEntries(cfg)) {
        return true;
    }
    if (hasConfiguredPluginConfigEntry(cfg)) {
        return true;
    }
    if ((0, config_presence_js_1.hasPotentialConfiguredChannels)(cfg, env)) {
        return true;
    }
    if (cfg.auth?.profiles && Object.keys(cfg.auth.profiles).length > 0) {
        return true;
    }
    if (cfg.models?.providers && Object.keys(cfg.models.providers).length > 0) {
        return true;
    }
    if (collectModelRefs(cfg).length > 0) {
        return true;
    }
    if (hasConfiguredEmbeddedHarnessRuntime(cfg, env)) {
        return true;
    }
    if (hasConfiguredWebSearchPluginEntry(cfg) || hasConfiguredWebFetchPluginEntry(cfg)) {
        return true;
    }
    if (!hasSetupAutoEnableRelevantConfig(cfg)) {
        return false;
    }
    return ((0, setup_registry_js_1.resolvePluginSetupAutoEnableReasons)({
        config: cfg,
        env,
    }).length > 0);
}
function resolvePluginAutoEnableCandidateReason(candidate) {
    switch (candidate.kind) {
        case "channel-configured":
            return `${candidate.channelId} configured`;
        case "provider-auth-configured":
            return `${candidate.providerId} auth configured`;
        case "provider-model-configured":
            return `${candidate.modelRef} model configured`;
        case "agent-harness-runtime-configured":
            return `${candidate.runtime} agent harness runtime configured`;
        case "web-fetch-provider-selected":
            return `${candidate.providerId} web fetch provider selected`;
        case "plugin-web-search-configured":
            return `${candidate.pluginId} web search configured`;
        case "plugin-web-fetch-configured":
            return `${candidate.pluginId} web fetch configured`;
        case "plugin-tool-configured":
            return `${candidate.pluginId} tool configured`;
        case "setup-auto-enable":
            return candidate.reason;
    }
    throw new Error("Unsupported plugin auto-enable candidate");
}
function resolveConfiguredPluginAutoEnableCandidates(params) {
    const changes = [];
    const channelToPluginId = buildChannelToPluginIdMap(params.registry);
    for (const channelId of collectCandidateChannelIds(params.config, params.env)) {
        const pluginId = resolvePluginIdForChannel(channelId, channelToPluginId);
        if ((0, channel_configured_js_1.isChannelConfigured)(params.config, channelId, params.env)) {
            changes.push({ pluginId, kind: "channel-configured", channelId });
        }
    }
    for (const [providerId, pluginId] of Object.entries(resolveAutoEnableProviderPluginIds(params.registry))) {
        if (isProviderConfigured(params.config, providerId)) {
            changes.push({ pluginId, kind: "provider-auth-configured", providerId });
        }
    }
    for (const modelRef of collectModelRefs(params.config)) {
        const owningPluginIds = (0, providers_js_1.resolveOwningPluginIdsForModelRef)({
            model: modelRef,
            config: params.config,
            env: params.env,
            manifestRegistry: params.registry,
        });
        if (owningPluginIds?.length === 1) {
            changes.push({
                pluginId: owningPluginIds[0],
                kind: "provider-model-configured",
                modelRef,
            });
        }
    }
    for (const runtime of (0, harness_runtimes_js_1.collectConfiguredAgentHarnessRuntimes)(params.config, params.env)) {
        const pluginIds = resolveAgentHarnessOwnerPluginIds(params.registry, runtime);
        for (const pluginId of pluginIds) {
            changes.push({
                pluginId,
                kind: "agent-harness-runtime-configured",
                runtime,
            });
        }
    }
    const webFetchProvider = typeof params.config.tools?.web?.fetch?.provider === "string"
        ? params.config.tools.web.fetch.provider
        : undefined;
    const webFetchPluginId = resolvePluginIdForConfiguredWebFetchProvider(webFetchProvider, params.env);
    if (webFetchPluginId) {
        changes.push({
            pluginId: webFetchPluginId,
            kind: "web-fetch-provider-selected",
            providerId: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(webFetchProvider) ?? "",
        });
    }
    for (const plugin of resolveProviderPluginsWithOwnedWebSearch(params.registry)) {
        const pluginId = plugin.id;
        if (hasPluginOwnedWebSearchConfig(params.config, pluginId)) {
            changes.push({ pluginId, kind: "plugin-web-search-configured" });
        }
    }
    for (const plugin of resolvePluginsWithOwnedToolConfig(params.registry)) {
        const pluginId = plugin.id;
        if (hasPluginOwnedToolConfig(params.config, plugin)) {
            changes.push({ pluginId, kind: "plugin-tool-configured" });
        }
    }
    for (const plugin of resolveProviderPluginsWithOwnedWebFetch(params.registry)) {
        const pluginId = plugin.id;
        if (hasPluginOwnedWebFetchConfig(params.config, pluginId)) {
            changes.push({ pluginId, kind: "plugin-web-fetch-configured" });
        }
    }
    if (hasSetupAutoEnableRelevantConfig(params.config)) {
        for (const entry of (0, setup_registry_js_1.resolvePluginSetupAutoEnableReasons)({
            config: params.config,
            env: params.env,
        })) {
            changes.push({
                pluginId: entry.pluginId,
                kind: "setup-auto-enable",
                reason: entry.reason,
            });
        }
    }
    return changes;
}
function isPluginExplicitlyDisabled(cfg, pluginId) {
    const builtInChannelId = (0, registry_js_1.normalizeChatChannelId)(pluginId);
    if (builtInChannelId) {
        const channels = cfg.channels;
        const channelConfig = channels?.[builtInChannelId];
        if (channelConfig &&
            typeof channelConfig === "object" &&
            !Array.isArray(channelConfig) &&
            channelConfig.enabled === false) {
            return true;
        }
    }
    return cfg.plugins?.entries?.[pluginId]?.enabled === false;
}
function isPluginDenied(cfg, pluginId) {
    const deny = cfg.plugins?.deny;
    return Array.isArray(deny) && deny.includes(pluginId);
}
function isBuiltInChannelAlreadyEnabled(cfg, channelId) {
    const channels = cfg.channels;
    const channelConfig = channels?.[channelId];
    return (!!channelConfig &&
        typeof channelConfig === "object" &&
        !Array.isArray(channelConfig) &&
        channelConfig.enabled === true);
}
function registerPluginEntry(cfg, pluginId) {
    const builtInChannelId = (0, registry_js_1.normalizeChatChannelId)(pluginId);
    if (builtInChannelId) {
        const channels = cfg.channels;
        const existing = channels?.[builtInChannelId];
        const existingRecord = existing && typeof existing === "object" && !Array.isArray(existing)
            ? existing
            : {};
        return {
            ...cfg,
            channels: {
                ...cfg.channels,
                [builtInChannelId]: {
                    ...existingRecord,
                    enabled: true,
                },
            },
        };
    }
    return {
        ...cfg,
        plugins: {
            ...cfg.plugins,
            entries: {
                ...cfg.plugins?.entries,
                [pluginId]: {
                    ...cfg.plugins?.entries?.[pluginId],
                    enabled: true,
                },
            },
        },
    };
}
function hasMaterialPluginEntryConfig(entry) {
    if (!(0, utils_js_1.isRecord)(entry)) {
        return false;
    }
    return (entry.enabled === true ||
        (0, utils_js_1.isRecord)(entry.config) ||
        (0, utils_js_1.isRecord)(entry.hooks) ||
        (0, utils_js_1.isRecord)(entry.subagent) ||
        entry.apiKey !== undefined ||
        entry.env !== undefined);
}
function isKnownPluginId(pluginId, manifestRegistry) {
    if ((0, registry_js_1.normalizeChatChannelId)(pluginId)) {
        return true;
    }
    return manifestRegistry.plugins.some((plugin) => plugin.id === pluginId);
}
function materializeConfiguredPluginEntryAllowlist(params) {
    let next = params.config;
    const allow = next.plugins?.allow;
    const entries = next.plugins?.entries;
    if (!Array.isArray(allow) || allow.length === 0 || !entries || typeof entries !== "object") {
        return next;
    }
    for (const pluginId of Object.keys(entries).toSorted((left, right) => left.localeCompare(right))) {
        const entry = entries[pluginId];
        if (!hasMaterialPluginEntryConfig(entry) ||
            isPluginDenied(next, pluginId) ||
            isPluginExplicitlyDisabled(next, pluginId) ||
            allow.includes(pluginId) ||
            !isKnownPluginId(pluginId, params.manifestRegistry)) {
            continue;
        }
        next = (0, plugins_allowlist_js_1.ensurePluginAllowlisted)(next, pluginId);
        params.changes.push(`${pluginId} plugin config present, added to plugin allowlist.`);
    }
    return next;
}
function resolveChannelAutoEnableDisplayLabel(entry, manifestRegistry) {
    const builtInChannelId = (0, registry_js_1.normalizeChatChannelId)(entry.channelId);
    if (builtInChannelId) {
        return (0, registry_js_1.getChatChannelMeta)(builtInChannelId).label;
    }
    const plugin = manifestRegistry.plugins.find((record) => record.id === entry.pluginId);
    return plugin?.channelConfigs?.[entry.channelId]?.label ?? plugin?.channelCatalogMeta?.label;
}
function formatAutoEnableChange(entry, manifestRegistry) {
    if (entry.kind === "channel-configured") {
        const label = resolveChannelAutoEnableDisplayLabel(entry, manifestRegistry);
        if (label) {
            return `${label} configured, enabled automatically.`;
        }
    }
    return `${resolvePluginAutoEnableCandidateReason(entry).trim()}, enabled automatically.`;
}
function resolvePluginAutoEnableManifestRegistry(params) {
    return (params.manifestRegistry ??
        (configMayNeedPluginManifestRegistry(params.config, params.env)
            ? (0, manifest_registry_js_1.loadPluginManifestRegistry)({ config: params.config, env: params.env })
            : EMPTY_PLUGIN_MANIFEST_REGISTRY));
}
function materializePluginAutoEnableCandidatesInternal(params) {
    let next = params.config ?? {};
    const changes = [];
    const autoEnabledReasons = new Map();
    if (next.plugins?.enabled === false) {
        return { config: next, changes, autoEnabledReasons: {} };
    }
    const preferOverCache = new Map();
    for (const entry of params.candidates) {
        const builtInChannelId = (0, registry_js_1.normalizeChatChannelId)(entry.pluginId);
        if (isPluginDenied(next, entry.pluginId) || isPluginExplicitlyDisabled(next, entry.pluginId)) {
            continue;
        }
        if ((0, plugin_auto_enable_prefer_over_js_1.shouldSkipPreferredPluginAutoEnable)({
            config: next,
            entry,
            configured: params.candidates,
            env: params.env,
            registry: params.manifestRegistry,
            isPluginDenied,
            isPluginExplicitlyDisabled,
            preferOverCache,
        })) {
            continue;
        }
        const allow = next.plugins?.allow;
        const allowMissing = Array.isArray(allow) && !allow.includes(entry.pluginId);
        const alreadyEnabled = builtInChannelId != null
            ? isBuiltInChannelAlreadyEnabled(next, builtInChannelId)
            : next.plugins?.entries?.[entry.pluginId]?.enabled === true;
        if (alreadyEnabled && !allowMissing) {
            continue;
        }
        next = registerPluginEntry(next, entry.pluginId);
        next = (0, plugins_allowlist_js_1.ensurePluginAllowlisted)(next, entry.pluginId);
        const reason = resolvePluginAutoEnableCandidateReason(entry);
        autoEnabledReasons.set(entry.pluginId, [
            ...(autoEnabledReasons.get(entry.pluginId) ?? []),
            reason,
        ]);
        changes.push(formatAutoEnableChange(entry, params.manifestRegistry));
    }
    next = materializeConfiguredPluginEntryAllowlist({
        config: next,
        changes,
        manifestRegistry: params.manifestRegistry,
    });
    const autoEnabledReasonRecord = Object.create(null);
    for (const [pluginId, reasons] of autoEnabledReasons) {
        if (!(0, prototype_keys_js_1.isBlockedObjectKey)(pluginId)) {
            autoEnabledReasonRecord[pluginId] = [...reasons];
        }
    }
    return { config: next, changes, autoEnabledReasons: autoEnabledReasonRecord };
}
