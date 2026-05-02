"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChatCommands = getChatCommands;
exports.getNativeCommandSurfaces = getNativeCommandSurfaces;
const registry_loaded_js_1 = require("../channels/plugins/registry-loaded.js");
const runtime_channel_state_js_1 = require("../plugins/runtime-channel-state.js");
const commands_registry_shared_js_1 = require("./commands-registry.shared.js");
function supportsNativeCommands(plugin) {
    return plugin.capabilities?.nativeCommands === true;
}
function defineDockCommand(plugin) {
    return (0, commands_registry_shared_js_1.defineChatCommand)({
        key: `dock:${plugin.id}`,
        nativeName: `dock_${plugin.id}`,
        description: `Switch to ${plugin.id} for replies.`,
        textAliases: [`/dock-${plugin.id}`, `/dock_${plugin.id}`],
        category: "docks",
    });
}
let cachedCommands = null;
let cachedRegistryVersion = -1;
let cachedNativeCommandSurfaces = null;
let cachedNativeRegistryVersion = -1;
function buildChatCommands() {
    const commands = [
        ...(0, commands_registry_shared_js_1.buildBuiltinChatCommands)(),
        ...(0, registry_loaded_js_1.listLoadedChannelPlugins)()
            .filter(supportsNativeCommands)
            .map((plugin) => defineDockCommand(plugin)),
    ];
    (0, commands_registry_shared_js_1.assertCommandRegistry)(commands);
    return commands;
}
function getChatCommands() {
    const registryVersion = (0, runtime_channel_state_js_1.getActivePluginChannelRegistryVersionFromState)();
    if (cachedCommands && registryVersion === cachedRegistryVersion) {
        return cachedCommands;
    }
    const commands = buildChatCommands();
    cachedCommands = commands;
    cachedRegistryVersion = registryVersion;
    cachedNativeCommandSurfaces = null;
    return commands;
}
function getNativeCommandSurfaces() {
    const registryVersion = (0, runtime_channel_state_js_1.getActivePluginChannelRegistryVersionFromState)();
    if (cachedNativeCommandSurfaces && registryVersion === cachedNativeRegistryVersion) {
        return cachedNativeCommandSurfaces;
    }
    cachedNativeCommandSurfaces = new Set((0, registry_loaded_js_1.listLoadedChannelPlugins)()
        .filter(supportsNativeCommands)
        .map((plugin) => plugin.id));
    cachedNativeRegistryVersion = registryVersion;
    return cachedNativeCommandSurfaces;
}
