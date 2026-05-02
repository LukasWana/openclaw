"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pluginCommands = void 0;
exports.isPluginCommandRegistryLocked = isPluginCommandRegistryLocked;
exports.setPluginCommandRegistryLocked = setPluginCommandRegistryLocked;
exports.clearPluginCommands = clearPluginCommands;
exports.clearPluginCommandsForPlugin = clearPluginCommandsForPlugin;
exports.getPluginCommandSpecs = getPluginCommandSpecs;
exports.listProviderPluginCommandSpecs = listProviderPluginCommandSpecs;
const index_js_1 = require("../channels/plugins/index.js");
const global_singleton_js_1 = require("../shared/global-singleton.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const PLUGIN_COMMAND_STATE_KEY = Symbol.for("openclaw.pluginCommandsState");
const getState = () => (0, global_singleton_js_1.resolveGlobalSingleton)(PLUGIN_COMMAND_STATE_KEY, () => ({
    pluginCommands: new Map(),
    registryLocked: false,
}));
const getPluginCommandMap = () => getState().pluginCommands;
exports.pluginCommands = new Proxy(new Map(), {
    get(_target, property) {
        const value = Reflect.get(getPluginCommandMap(), property, getPluginCommandMap());
        return typeof value === "function" ? value.bind(getPluginCommandMap()) : value;
    },
});
function isPluginCommandRegistryLocked() {
    return getState().registryLocked;
}
function setPluginCommandRegistryLocked(locked) {
    getState().registryLocked = locked;
}
function clearPluginCommands() {
    exports.pluginCommands.clear();
}
function clearPluginCommandsForPlugin(pluginId) {
    for (const [key, cmd] of exports.pluginCommands.entries()) {
        if (cmd.pluginId === pluginId) {
            exports.pluginCommands.delete(key);
        }
    }
}
function resolvePluginNativeName(command, provider) {
    const providerName = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider);
    const providerOverride = providerName ? command.nativeNames?.[providerName] : undefined;
    if (typeof providerOverride === "string" && providerOverride.trim()) {
        return providerOverride.trim();
    }
    const defaultOverride = command.nativeNames?.default;
    if (typeof defaultOverride === "string" && defaultOverride.trim()) {
        return defaultOverride.trim();
    }
    return command.name;
}
function getPluginCommandSpecs(provider) {
    const providerName = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(provider);
    if (providerName &&
        (0, index_js_1.getChannelPlugin)(providerName)?.commands?.nativeCommandsAutoEnabled !== true) {
        return [];
    }
    return listProviderPluginCommandSpecs(provider);
}
/** Resolve plugin command specs for a provider's native naming surface without support gating. */
function listProviderPluginCommandSpecs(provider) {
    return Array.from(exports.pluginCommands.values()).map((cmd) => ({
        name: resolvePluginNativeName(cmd, provider),
        description: cmd.description,
        acceptsArgs: cmd.acceptsArgs ?? false,
    }));
}
