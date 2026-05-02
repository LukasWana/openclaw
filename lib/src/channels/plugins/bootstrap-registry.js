"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBootstrapChannelPluginIds = listBootstrapChannelPluginIds;
exports.iterateBootstrapChannelPlugins = iterateBootstrapChannelPlugins;
exports.listBootstrapChannelPlugins = listBootstrapChannelPlugins;
exports.getBootstrapChannelPlugin = getBootstrapChannelPlugin;
exports.getBootstrapChannelSecrets = getBootstrapChannelSecrets;
exports.clearBootstrapChannelPluginCache = clearBootstrapChannelPluginCache;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const bundled_ids_js_1 = require("./bundled-ids.js");
const bundled_root_js_1 = require("./bundled-root.js");
const bundled_js_1 = require("./bundled.js");
const cachedBootstrapPluginsByRoot = new Map();
function resolveBootstrapChannelId(id) {
    return (0, string_coerce_js_1.normalizeOptionalString)(id) ?? "";
}
function mergePluginSection(runtimeValue, setupValue) {
    if (runtimeValue &&
        setupValue &&
        typeof runtimeValue === "object" &&
        typeof setupValue === "object") {
        const merged = {
            ...runtimeValue,
        };
        for (const [key, value] of Object.entries(setupValue)) {
            if (value !== undefined) {
                merged[key] = value;
            }
        }
        return {
            ...merged,
        };
    }
    return setupValue ?? runtimeValue;
}
function mergeBootstrapPlugin(runtimePlugin, setupPlugin) {
    return {
        ...runtimePlugin,
        ...setupPlugin,
        meta: mergePluginSection(runtimePlugin.meta, setupPlugin.meta),
        capabilities: mergePluginSection(runtimePlugin.capabilities, setupPlugin.capabilities),
        commands: mergePluginSection(runtimePlugin.commands, setupPlugin.commands),
        doctor: mergePluginSection(runtimePlugin.doctor, setupPlugin.doctor),
        reload: mergePluginSection(runtimePlugin.reload, setupPlugin.reload),
        config: mergePluginSection(runtimePlugin.config, setupPlugin.config),
        setup: mergePluginSection(runtimePlugin.setup, setupPlugin.setup),
        messaging: mergePluginSection(runtimePlugin.messaging, setupPlugin.messaging),
        actions: mergePluginSection(runtimePlugin.actions, setupPlugin.actions),
        secrets: mergePluginSection(runtimePlugin.secrets, setupPlugin.secrets),
    };
}
function buildBootstrapPlugins(cacheKey, env = process.env) {
    return {
        sortedIds: (0, bundled_ids_js_1.listBundledChannelPluginIdsForRoot)(cacheKey, env),
        byId: new Map(),
        secretsById: new Map(),
        missingIds: new Set(),
    };
}
function getBootstrapPlugins(cacheKey = (0, bundled_root_js_1.resolveBundledChannelRootScope)().cacheKey, env = process.env) {
    const cached = cachedBootstrapPluginsByRoot.get(cacheKey);
    if (cached) {
        return cached;
    }
    const created = buildBootstrapPlugins(cacheKey, env);
    cachedBootstrapPluginsByRoot.set(cacheKey, created);
    return created;
}
function resolveActiveBootstrapPlugins() {
    return getBootstrapPlugins((0, bundled_root_js_1.resolveBundledChannelRootScope)().cacheKey);
}
function listBootstrapChannelPluginIds() {
    return resolveActiveBootstrapPlugins().sortedIds;
}
function* iterateBootstrapChannelPlugins() {
    for (const id of listBootstrapChannelPluginIds()) {
        const plugin = getBootstrapChannelPlugin(id);
        if (plugin) {
            yield plugin;
        }
    }
}
function listBootstrapChannelPlugins() {
    return [...iterateBootstrapChannelPlugins()];
}
function getBootstrapChannelPlugin(id) {
    const resolvedId = resolveBootstrapChannelId(id);
    if (!resolvedId) {
        return undefined;
    }
    const registry = resolveActiveBootstrapPlugins();
    const cached = registry.byId.get(resolvedId);
    if (cached) {
        return cached;
    }
    if (registry.missingIds.has(resolvedId)) {
        return undefined;
    }
    const runtimePlugin = (0, bundled_js_1.getBundledChannelPlugin)(resolvedId);
    const setupPlugin = (0, bundled_js_1.getBundledChannelSetupPlugin)(resolvedId);
    const merged = runtimePlugin && setupPlugin
        ? mergeBootstrapPlugin(runtimePlugin, setupPlugin)
        : (setupPlugin ?? runtimePlugin);
    if (!merged) {
        registry.missingIds.add(resolvedId);
        return undefined;
    }
    registry.byId.set(resolvedId, merged);
    return merged;
}
function getBootstrapChannelSecrets(id) {
    const resolvedId = resolveBootstrapChannelId(id);
    if (!resolvedId) {
        return undefined;
    }
    const registry = resolveActiveBootstrapPlugins();
    const cached = registry.secretsById.get(resolvedId);
    if (cached) {
        return cached;
    }
    if (registry.secretsById.has(resolvedId)) {
        return undefined;
    }
    const runtimeSecrets = (0, bundled_js_1.getBundledChannelSecrets)(resolvedId);
    const setupSecrets = (0, bundled_js_1.getBundledChannelSetupSecrets)(resolvedId);
    const merged = mergePluginSection(runtimeSecrets, setupSecrets);
    registry.secretsById.set(resolvedId, merged ?? null);
    return merged;
}
function clearBootstrapChannelPluginCache() {
    cachedBootstrapPluginsByRoot.clear();
}
