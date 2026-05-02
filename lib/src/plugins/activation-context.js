"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withActivatedPluginIds = withActivatedPluginIds;
exports.applyPluginCompatibilityOverrides = applyPluginCompatibilityOverrides;
exports.resolvePluginActivationSnapshot = resolvePluginActivationSnapshot;
exports.resolvePluginActivationInputs = resolvePluginActivationInputs;
exports.resolveBundledPluginCompatibleActivationInputs = resolveBundledPluginCompatibleActivationInputs;
exports.resolveBundledPluginCompatibleLoadValues = resolveBundledPluginCompatibleLoadValues;
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const bundled_compat_js_1 = require("./bundled-compat.js");
const config_state_js_1 = require("./config-state.js");
function withActivatedPluginIds(params) {
    if (params.pluginIds.length === 0) {
        return params.config;
    }
    const allow = new Set(params.config?.plugins?.allow ?? []);
    const entries = {
        ...params.config?.plugins?.entries,
    };
    for (const pluginId of params.pluginIds) {
        const normalized = pluginId.trim();
        if (!normalized) {
            continue;
        }
        allow.add(normalized);
        const existingEntry = entries[normalized];
        entries[normalized] = {
            ...existingEntry,
            enabled: existingEntry?.enabled !== false || params.overrideExplicitDisable === true,
        };
    }
    const forcePluginsEnabled = params.overrideGlobalDisable === true && params.config?.plugins?.enabled === false;
    return {
        ...params.config,
        plugins: {
            ...params.config?.plugins,
            ...(forcePluginsEnabled ? { enabled: true } : {}),
            ...(allow.size > 0 ? { allow: [...allow] } : {}),
            entries,
        },
    };
}
function applyPluginCompatibilityOverrides(params) {
    const allowlistCompat = params.compat?.allowlistPluginIds?.length
        ? (0, bundled_compat_js_1.withBundledPluginAllowlistCompat)({
            config: params.config,
            pluginIds: params.compat.allowlistPluginIds,
        })
        : params.config;
    const enablementCompat = params.compat?.enablementPluginIds?.length
        ? (0, bundled_compat_js_1.withBundledPluginEnablementCompat)({
            config: allowlistCompat,
            pluginIds: params.compat.enablementPluginIds,
        })
        : allowlistCompat;
    const vitestCompat = params.compat?.vitestPluginIds?.length
        ? (0, bundled_compat_js_1.withBundledPluginVitestCompat)({
            config: enablementCompat,
            pluginIds: params.compat.vitestPluginIds,
            env: params.env,
        })
        : enablementCompat;
    return vitestCompat;
}
function resolvePluginActivationSnapshot(params) {
    const env = params.env ?? process.env;
    const rawConfig = params.rawConfig ?? params.resolvedConfig;
    let resolvedConfig = params.resolvedConfig ?? params.rawConfig;
    let autoEnabledReasons = params.autoEnabledReasons;
    if (params.applyAutoEnable && rawConfig !== undefined) {
        const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: rawConfig,
            env,
        });
        resolvedConfig = autoEnabled.config;
        autoEnabledReasons = autoEnabled.autoEnabledReasons;
    }
    return {
        rawConfig,
        config: resolvedConfig,
        normalized: (0, config_state_js_1.normalizePluginsConfig)(resolvedConfig?.plugins),
        activationSourceConfig: rawConfig,
        activationSource: (0, config_state_js_1.createPluginActivationSource)({
            config: rawConfig,
        }),
        autoEnabledReasons: autoEnabledReasons ?? {},
    };
}
function resolvePluginActivationInputs(params) {
    const env = params.env ?? process.env;
    const snapshot = resolvePluginActivationSnapshot({
        rawConfig: params.rawConfig,
        resolvedConfig: params.resolvedConfig,
        autoEnabledReasons: params.autoEnabledReasons,
        env,
        applyAutoEnable: params.applyAutoEnable,
    });
    const config = applyPluginCompatibilityOverrides({
        config: snapshot.config,
        compat: params.compat,
        env,
    });
    return {
        rawConfig: snapshot.rawConfig,
        config,
        normalized: (0, config_state_js_1.normalizePluginsConfig)(config?.plugins),
        activationSourceConfig: snapshot.activationSourceConfig,
        activationSource: snapshot.activationSource,
        autoEnabledReasons: snapshot.autoEnabledReasons,
    };
}
function resolveBundledPluginCompatibleActivationInputs(params) {
    const snapshot = resolvePluginActivationSnapshot({
        rawConfig: params.rawConfig,
        resolvedConfig: params.resolvedConfig,
        autoEnabledReasons: params.autoEnabledReasons,
        env: params.env,
        applyAutoEnable: params.applyAutoEnable,
    });
    const allowlistCompatEnabled = params.compatMode.allowlist === true;
    const shouldResolveCompatPluginIds = allowlistCompatEnabled ||
        params.compatMode.enablement === "always" ||
        (params.compatMode.enablement === "allowlist" && allowlistCompatEnabled) ||
        params.compatMode.vitest === true;
    const compatPluginIds = shouldResolveCompatPluginIds
        ? params.resolveCompatPluginIds({
            config: snapshot.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            onlyPluginIds: params.onlyPluginIds,
        })
        : [];
    const activation = resolvePluginActivationInputs({
        rawConfig: snapshot.rawConfig,
        resolvedConfig: snapshot.config,
        autoEnabledReasons: snapshot.autoEnabledReasons,
        env: params.env,
        compat: {
            allowlistPluginIds: allowlistCompatEnabled ? compatPluginIds : undefined,
            enablementPluginIds: params.compatMode.enablement === "always" ||
                (params.compatMode.enablement === "allowlist" && allowlistCompatEnabled)
                ? compatPluginIds
                : undefined,
            vitestPluginIds: params.compatMode.vitest ? compatPluginIds : undefined,
        },
    });
    return {
        ...activation,
        compatPluginIds,
    };
}
function resolveBundledPluginCompatibleLoadValues(params) {
    const env = params.env ?? process.env;
    const rawConfig = params.rawConfig ?? params.resolvedConfig;
    let resolvedConfig = params.resolvedConfig ?? params.rawConfig;
    let autoEnabledReasons = params.autoEnabledReasons ?? {};
    if (params.applyAutoEnable && rawConfig !== undefined) {
        const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: rawConfig,
            env,
        });
        resolvedConfig = autoEnabled.config;
        autoEnabledReasons = autoEnabled.autoEnabledReasons;
    }
    const allowlistCompatEnabled = params.compatMode.allowlist === true;
    const shouldResolveCompatPluginIds = allowlistCompatEnabled ||
        params.compatMode.enablement === "always" ||
        (params.compatMode.enablement === "allowlist" && allowlistCompatEnabled) ||
        params.compatMode.vitest === true;
    const compatPluginIds = shouldResolveCompatPluginIds
        ? params.resolveCompatPluginIds({
            config: resolvedConfig,
            workspaceDir: params.workspaceDir,
            env,
            onlyPluginIds: params.onlyPluginIds,
        })
        : [];
    const config = applyPluginCompatibilityOverrides({
        config: resolvedConfig,
        compat: {
            allowlistPluginIds: allowlistCompatEnabled ? compatPluginIds : undefined,
            enablementPluginIds: params.compatMode.enablement === "always" ||
                (params.compatMode.enablement === "allowlist" && allowlistCompatEnabled)
                ? compatPluginIds
                : undefined,
            vitestPluginIds: params.compatMode.vitest ? compatPluginIds : undefined,
        },
        env,
    });
    return {
        rawConfig,
        config,
        activationSourceConfig: rawConfig,
        autoEnabledReasons,
        compatPluginIds,
    };
}
