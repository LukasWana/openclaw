"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.ensurePluginRegistryLoaded = ensurePluginRegistryLoaded;
const activation_context_js_1 = require("../activation-context.js");
const channel_plugin_ids_js_1 = require("../channel-plugin-ids.js");
const loader_js_1 = require("../loader.js");
const plugin_scope_js_1 = require("../plugin-scope.js");
const runtime_js_1 = require("../runtime.js");
const load_context_js_1 = require("./load-context.js");
let pluginRegistryLoaded = "none";
function scopeRank(scope) {
    switch (scope) {
        case "none":
            return 0;
        case "configured-channels":
            return 1;
        case "channels":
            return 2;
        case "all":
            return 3;
    }
    throw new Error("Unsupported plugin registry scope");
}
function activeRegistrySatisfiesScope(scope, active, expectedChannelPluginIds, requestedPluginIds) {
    if (!active) {
        return false;
    }
    if (requestedPluginIds !== undefined) {
        if (requestedPluginIds.length === 0) {
            return false;
        }
        const activePluginIds = new Set(active.plugins.filter((plugin) => plugin.status === "loaded").map((plugin) => plugin.id));
        return requestedPluginIds.every((pluginId) => activePluginIds.has(pluginId));
    }
    const activeChannelPluginIds = new Set(active.channels.map((entry) => entry.plugin.id));
    switch (scope) {
        case "configured-channels":
        case "channels":
            return (active.channels.length > 0 &&
                expectedChannelPluginIds.every((pluginId) => activeChannelPluginIds.has(pluginId)));
        case "all":
            return false;
    }
    throw new Error("Unsupported plugin registry scope");
}
function shouldForwardChannelScope(params) {
    return !params.scopedLoad && params.scope === "configured-channels";
}
function ensurePluginRegistryLoaded(options) {
    const scope = options?.scope ?? "all";
    const requestedPluginIds = (0, plugin_scope_js_1.normalizePluginIdScope)(options?.onlyPluginIds);
    const scopedLoad = (0, plugin_scope_js_1.hasExplicitPluginIdScope)(requestedPluginIds);
    const context = (0, load_context_js_1.resolvePluginRuntimeLoadContext)(options);
    const expectedChannelPluginIds = scopedLoad
        ? (requestedPluginIds ?? [])
        : scope === "configured-channels"
            ? (0, channel_plugin_ids_js_1.resolveConfiguredChannelPluginIds)({
                config: context.config,
                activationSourceConfig: context.activationSourceConfig,
                workspaceDir: context.workspaceDir,
                env: context.env,
            })
            : scope === "channels"
                ? (0, channel_plugin_ids_js_1.resolveChannelPluginIds)({
                    config: context.config,
                    workspaceDir: context.workspaceDir,
                    env: context.env,
                })
                : [];
    const active = (0, runtime_js_1.getActivePluginRegistry)();
    if (!scopedLoad &&
        scopeRank(pluginRegistryLoaded) >= scopeRank(scope) &&
        activeRegistrySatisfiesScope(scope, active, expectedChannelPluginIds, undefined)) {
        return;
    }
    if ((pluginRegistryLoaded === "none" || scopedLoad) &&
        activeRegistrySatisfiesScope(scope, active, expectedChannelPluginIds, requestedPluginIds)) {
        if (!scopedLoad) {
            pluginRegistryLoaded = scope;
        }
        return;
    }
    const scopedConfig = !scopedLoad && scope === "configured-channels" && expectedChannelPluginIds.length > 0
        ? ((0, activation_context_js_1.withActivatedPluginIds)({
            config: context.config,
            pluginIds: expectedChannelPluginIds,
        }) ?? context.config)
        : context.config;
    const scopedActivationSourceConfig = !scopedLoad && scope === "configured-channels" && expectedChannelPluginIds.length > 0
        ? ((0, activation_context_js_1.withActivatedPluginIds)({
            config: context.activationSourceConfig,
            pluginIds: expectedChannelPluginIds,
        }) ?? context.activationSourceConfig)
        : context.activationSourceConfig;
    (0, loader_js_1.loadOpenClawPlugins)((0, load_context_js_1.buildPluginRuntimeLoadOptionsFromValues)({
        ...context,
        config: scopedConfig,
        activationSourceConfig: scopedActivationSourceConfig,
    }, {
        throwOnLoadError: true,
        ...((0, plugin_scope_js_1.hasExplicitPluginIdScope)(requestedPluginIds) ||
            shouldForwardChannelScope({ scope, scopedLoad }) ||
            (0, plugin_scope_js_1.hasNonEmptyPluginIdScope)(expectedChannelPluginIds)
            ? { onlyPluginIds: expectedChannelPluginIds }
            : {}),
    }));
    if (!scopedLoad) {
        pluginRegistryLoaded = scope;
    }
}
exports.__testing = {
    resetPluginRegistryLoadedForTests() {
        pluginRegistryLoaded = "none";
    },
};
