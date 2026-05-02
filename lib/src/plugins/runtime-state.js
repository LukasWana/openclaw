"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLUGIN_REGISTRY_STATE = void 0;
exports.getPluginRegistryState = getPluginRegistryState;
exports.getActivePluginChannelRegistryFromState = getActivePluginChannelRegistryFromState;
exports.getActivePluginRegistryWorkspaceDirFromState = getActivePluginRegistryWorkspaceDirFromState;
exports.PLUGIN_REGISTRY_STATE = Symbol.for("openclaw.pluginRegistryState");
function getPluginRegistryState() {
    return globalThis[exports.PLUGIN_REGISTRY_STATE];
}
function getActivePluginChannelRegistryFromState() {
    const state = getPluginRegistryState();
    return state?.channel.registry ?? state?.activeRegistry ?? null;
}
function getActivePluginRegistryWorkspaceDirFromState() {
    const state = getPluginRegistryState();
    return state?.workspaceDir ?? undefined;
}
