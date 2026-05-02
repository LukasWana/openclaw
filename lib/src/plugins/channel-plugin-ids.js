"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveScopedChannelPluginIds = resolveScopedChannelPluginIds;
exports.resolveDiscoverableScopedChannelPluginIds = resolveDiscoverableScopedChannelPluginIds;
exports.resolveChannelPluginIds = resolveChannelPluginIds;
exports.resolveConfiguredChannelPluginIds = resolveConfiguredChannelPluginIds;
exports.resolveConfiguredDeferredChannelPluginIds = resolveConfiguredDeferredChannelPluginIds;
exports.resolveGatewayStartupPluginIds = resolveGatewayStartupPluginIds;
const harness_runtimes_js_1 = require("../agents/harness-runtimes.js");
const config_presence_js_1 = require("../channels/config-presence.js");
const dreaming_js_1 = require("../memory-host-sdk/dreaming.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const activation_planner_js_1 = require("./activation-planner.js");
const config_state_js_1 = require("./config-state.js");
const manifest_owner_policy_js_1 = require("./manifest-owner-policy.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const slots_js_1 = require("./slots.js");
function hasRuntimeContractSurface(plugin) {
    return Boolean(plugin.providers.length > 0 ||
        plugin.cliBackends.length > 0 ||
        plugin.contracts?.speechProviders?.length ||
        plugin.contracts?.mediaUnderstandingProviders?.length ||
        plugin.contracts?.imageGenerationProviders?.length ||
        plugin.contracts?.videoGenerationProviders?.length ||
        plugin.contracts?.musicGenerationProviders?.length ||
        plugin.contracts?.webFetchProviders?.length ||
        plugin.contracts?.webSearchProviders?.length ||
        plugin.contracts?.memoryEmbeddingProviders?.length ||
        (0, slots_js_1.hasKind)(plugin.kind, "memory"));
}
function isGatewayStartupMemoryPlugin(plugin) {
    return (0, slots_js_1.hasKind)(plugin.kind, "memory");
}
function isGatewayStartupSidecar(plugin) {
    return plugin.channels.length === 0 && !hasRuntimeContractSurface(plugin);
}
function dedupeSortedPluginIds(values) {
    return [...new Set(values)].toSorted((left, right) => left.localeCompare(right));
}
function normalizeChannelIds(channelIds) {
    return Array.from(new Set([...channelIds]
        .map((channelId) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channelId))
        .filter((channelId) => Boolean(channelId)))).toSorted((left, right) => left.localeCompare(right));
}
function isChannelPluginEligibleForScopedOwnership(params) {
    if (!(0, manifest_owner_policy_js_1.passesManifestOwnerBasePolicy)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
    })) {
        return false;
    }
    if ((0, manifest_owner_policy_js_1.isBundledManifestOwner)(params.plugin)) {
        return true;
    }
    if (params.plugin.origin === "global" || params.plugin.origin === "config") {
        return (0, manifest_owner_policy_js_1.hasExplicitManifestOwnerTrust)({
            plugin: params.plugin,
            normalizedConfig: params.normalizedConfig,
        });
    }
    return (0, manifest_owner_policy_js_1.isActivatedManifestOwner)({
        plugin: params.plugin,
        normalizedConfig: params.normalizedConfig,
        rootConfig: params.rootConfig,
    });
}
function resolveScopedChannelOwnerPluginIds(params) {
    const channelIds = normalizeChannelIds(params.channelIds);
    if (channelIds.length === 0) {
        return [];
    }
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        cache: params.cache,
    });
    const trustConfig = params.activationSourceConfig ?? params.config;
    const normalizedConfig = (0, config_state_js_1.normalizePluginsConfig)(trustConfig.plugins);
    const candidateIds = dedupeSortedPluginIds(channelIds.flatMap((channelId) => {
        return (0, activation_planner_js_1.resolveManifestActivationPluginIds)({
            trigger: {
                kind: "channel",
                channel: channelId,
            },
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            cache: params.cache,
        });
    }));
    if (candidateIds.length === 0) {
        return [];
    }
    const candidateIdSet = new Set(candidateIds);
    return registry.plugins
        .filter((plugin) => {
        if (!candidateIdSet.has(plugin.id)) {
            return false;
        }
        return isChannelPluginEligibleForScopedOwnership({
            plugin,
            normalizedConfig,
            rootConfig: trustConfig,
        });
    })
        .map((plugin) => plugin.id)
        .toSorted((left, right) => left.localeCompare(right));
}
function resolveScopedChannelPluginIds(params) {
    return resolveScopedChannelOwnerPluginIds(params);
}
function resolveDiscoverableScopedChannelPluginIds(params) {
    return resolveScopedChannelOwnerPluginIds(params);
}
function resolveGatewayStartupDreamingPluginIds(config) {
    const dreamingConfig = (0, dreaming_js_1.resolveMemoryDreamingConfig)({
        pluginConfig: (0, dreaming_js_1.resolveMemoryDreamingPluginConfig)(config),
        cfg: config,
    });
    if (!dreamingConfig.enabled) {
        return new Set();
    }
    return new Set(["memory-core", (0, dreaming_js_1.resolveMemoryDreamingPluginId)(config)]);
}
function resolveExplicitMemorySlotStartupPluginId(config) {
    const configuredSlot = config.plugins?.slots?.memory?.trim();
    if (!configuredSlot || configuredSlot.toLowerCase() === "none") {
        return undefined;
    }
    return (0, config_state_js_1.normalizePluginId)(configuredSlot);
}
function shouldConsiderForGatewayStartup(params) {
    if (isGatewayStartupSidecar(params.plugin)) {
        return true;
    }
    if (!isGatewayStartupMemoryPlugin(params.plugin)) {
        return false;
    }
    if (params.startupDreamingPluginIds.has(params.plugin.id)) {
        return true;
    }
    return params.explicitMemorySlotStartupPluginId === params.plugin.id;
}
function resolveChannelPluginIds(params) {
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => plugin.channels.length > 0)
        .map((plugin) => plugin.id);
}
function resolveConfiguredChannelPluginIds(params) {
    const configuredChannelIds = new Set((0, config_presence_js_1.listPotentialConfiguredChannelIds)(params.config, params.env).map((id) => id.trim()));
    if (configuredChannelIds.size === 0) {
        return [];
    }
    return resolveScopedChannelPluginIds({
        ...params,
        channelIds: [...configuredChannelIds],
    });
}
function resolveConfiguredDeferredChannelPluginIds(params) {
    const configuredChannelIds = new Set((0, config_presence_js_1.listPotentialConfiguredChannelIds)(params.config, params.env).map((id) => id.trim()));
    if (configuredChannelIds.size === 0) {
        return [];
    }
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => plugin.channels.some((channelId) => configuredChannelIds.has(channelId)) &&
        plugin.startupDeferConfiguredChannelFullLoadUntilAfterListen === true)
        .map((plugin) => plugin.id);
}
function resolveGatewayStartupPluginIds(params) {
    const configuredChannelIds = new Set((0, config_presence_js_1.listPotentialConfiguredChannelIds)(params.config, params.env).map((id) => id.trim()));
    const pluginsConfig = (0, config_state_js_1.normalizePluginsConfig)(params.config.plugins);
    // Startup must classify allowlist exceptions against the raw config snapshot,
    // not the auto-enabled effective snapshot, or configured-only channels can be
    // misclassified as explicit enablement.
    const activationSource = (0, config_state_js_1.createPluginActivationSource)({
        config: params.activationSourceConfig ?? params.config,
    });
    const requiredAgentHarnessPluginIds = new Set((0, harness_runtimes_js_1.collectConfiguredAgentHarnessRuntimes)(params.activationSourceConfig ?? params.config, params.env).flatMap((runtime) => (0, activation_planner_js_1.resolveManifestActivationPluginIds)({
        trigger: {
            kind: "agentHarness",
            runtime,
        },
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        cache: true,
    })));
    const startupDreamingPluginIds = resolveGatewayStartupDreamingPluginIds(params.config);
    const explicitMemorySlotStartupPluginId = resolveExplicitMemorySlotStartupPluginId(params.activationSourceConfig ?? params.config);
    return (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((plugin) => {
        if (plugin.channels.some((channelId) => configuredChannelIds.has(channelId))) {
            return true;
        }
        if (requiredAgentHarnessPluginIds.has(plugin.id)) {
            const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
                id: plugin.id,
                origin: plugin.origin,
                config: pluginsConfig,
                rootConfig: params.config,
                enabledByDefault: plugin.enabledByDefault,
                activationSource,
            });
            return activationState.enabled;
        }
        if (!shouldConsiderForGatewayStartup({
            plugin,
            startupDreamingPluginIds,
            explicitMemorySlotStartupPluginId,
        })) {
            return false;
        }
        const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: plugin.id,
            origin: plugin.origin,
            config: pluginsConfig,
            rootConfig: params.config,
            enabledByDefault: plugin.enabledByDefault,
            activationSource,
        });
        if (!activationState.enabled) {
            return false;
        }
        if (plugin.origin !== "bundled") {
            return activationState.explicitlyEnabled;
        }
        return activationState.source === "explicit" || activationState.source === "default";
    })
        .map((plugin) => plugin.id);
}
