"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizePluginsConfigWithResolver = normalizePluginsConfigWithResolver;
exports.resolvePluginActivationState = resolvePluginActivationState;
exports.hasExplicitPluginConfig = hasExplicitPluginConfig;
exports.resolveEnableState = resolveEnableState;
exports.isBundledChannelEnabledByChannelConfig = isBundledChannelEnabledByChannelConfig;
exports.resolveEffectiveEnableState = resolveEffectiveEnableState;
exports.resolveEffectivePluginActivationState = resolveEffectivePluginActivationState;
exports.resolveMemorySlotDecision = resolveMemorySlotDecision;
const config_activation_shared_js_1 = require("./config-activation-shared.js");
const config_normalization_shared_js_1 = require("./config-normalization-shared.js");
function normalizePluginsConfigWithResolver(config, normalizePluginId = config_normalization_shared_js_1.identityNormalizePluginId) {
    return (0, config_normalization_shared_js_1.normalizePluginsConfigWithResolver)(config, normalizePluginId);
}
function resolveExplicitPluginSelection(params) {
    if (params.config.entries[params.id]?.enabled === true) {
        return { explicitlyEnabled: true, reason: "enabled in config" };
    }
    if (params.origin === "bundled" &&
        isBundledChannelEnabledByChannelConfig(params.rootConfig, params.id)) {
        return { explicitlyEnabled: true, reason: "channel enabled in config" };
    }
    if (params.config.slots.memory === params.id) {
        return { explicitlyEnabled: true, reason: "selected memory slot" };
    }
    if (params.config.slots.contextEngine === params.id) {
        return { explicitlyEnabled: true, reason: "selected context engine slot" };
    }
    if (params.origin !== "bundled" && params.config.allow.includes(params.id)) {
        return { explicitlyEnabled: true, reason: "selected in allowlist" };
    }
    return { explicitlyEnabled: false };
}
function resolvePluginActivationState(params) {
    const explicitSelection = resolveExplicitPluginSelection({
        id: params.id,
        origin: params.origin,
        config: params.sourceConfig ?? params.config,
        rootConfig: params.sourceRootConfig ?? params.rootConfig,
    });
    if (!params.config.enabled) {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: explicitSelection.explicitlyEnabled,
            source: "disabled",
            reason: "plugins disabled",
        };
    }
    if (params.config.deny.includes(params.id)) {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: explicitSelection.explicitlyEnabled,
            source: "disabled",
            reason: "blocked by denylist",
        };
    }
    const entry = params.config.entries[params.id];
    if (entry?.enabled === false) {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: explicitSelection.explicitlyEnabled,
            source: "disabled",
            reason: "disabled in config",
        };
    }
    const explicitlyAllowed = params.config.allow.includes(params.id);
    if (params.origin === "workspace" &&
        !explicitlyAllowed &&
        entry?.enabled !== true &&
        explicitSelection.reason !== "selected context engine slot") {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: explicitSelection.explicitlyEnabled,
            source: "disabled",
            reason: "workspace plugin (disabled by default)",
        };
    }
    if (params.config.slots.memory === params.id) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: true,
            source: "explicit",
            reason: "selected memory slot",
        };
    }
    if (params.config.slots.contextEngine === params.id) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: true,
            source: "explicit",
            reason: "selected context engine slot",
        };
    }
    if (params.config.allow.length > 0 && !explicitlyAllowed) {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: explicitSelection.explicitlyEnabled,
            source: "disabled",
            reason: "not in allowlist",
        };
    }
    if (explicitSelection.explicitlyEnabled) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: true,
            source: "explicit",
            reason: explicitSelection.reason,
        };
    }
    if (params.autoEnabledReason) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: false,
            source: "auto",
            reason: params.autoEnabledReason,
        };
    }
    if (entry?.enabled === true) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: false,
            source: "auto",
            reason: "enabled by effective config",
        };
    }
    if (params.origin === "bundled" &&
        isBundledChannelEnabledByChannelConfig(params.rootConfig, params.id)) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: false,
            source: "auto",
            reason: "channel configured",
        };
    }
    if (params.origin === "bundled" && params.enabledByDefault === true) {
        return {
            enabled: true,
            activated: true,
            explicitlyEnabled: false,
            source: "default",
            reason: "bundled default enablement",
        };
    }
    if (params.origin === "bundled") {
        return {
            enabled: false,
            activated: false,
            explicitlyEnabled: false,
            source: "disabled",
            reason: "bundled (disabled by default)",
        };
    }
    return {
        enabled: true,
        activated: true,
        explicitlyEnabled: explicitSelection.explicitlyEnabled,
        source: "default",
    };
}
function hasExplicitPluginConfig(plugins) {
    return (0, config_normalization_shared_js_1.hasExplicitPluginConfig)(plugins);
}
function resolveEnableState(id, origin, config, enabledByDefault) {
    return (0, config_activation_shared_js_1.resolveEnableStateShared)({ id, origin, config, enabledByDefault }, resolvePluginActivationState);
}
function isBundledChannelEnabledByChannelConfig(cfg, pluginId) {
    return (0, config_normalization_shared_js_1.isBundledChannelEnabledByChannelConfig)(cfg, pluginId);
}
function resolveEffectiveEnableState(params) {
    return (0, config_activation_shared_js_1.resolveEnableStateResult)(params, resolveEffectivePluginActivationState);
}
function resolveEffectivePluginActivationState(params) {
    return resolvePluginActivationState(params);
}
function resolveMemorySlotDecision(params) {
    return (0, config_activation_shared_js_1.resolveMemorySlotDecisionShared)(params);
}
