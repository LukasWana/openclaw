"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveManifestActivationPluginIds = resolveManifestActivationPluginIds;
const provider_id_js_1 = require("../agents/provider-id.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const plugin_scope_js_1 = require("./plugin-scope.js");
function resolveManifestActivationPluginIds(params) {
    const onlyPluginIdSet = (0, plugin_scope_js_1.createPluginIdScopeSet)((0, plugin_scope_js_1.normalizePluginIdScope)(params.onlyPluginIds));
    return [
        ...new Set((0, manifest_registry_js_1.loadPluginManifestRegistry)({
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
            cache: params.cache,
        })
            .plugins.filter((plugin) => (!params.origin || plugin.origin === params.origin) &&
            (!onlyPluginIdSet || onlyPluginIdSet.has(plugin.id)) &&
            matchesManifestActivationTrigger(plugin, params.trigger))
            .map((plugin) => plugin.id)),
    ].toSorted((left, right) => left.localeCompare(right));
}
function matchesManifestActivationTrigger(plugin, trigger) {
    switch (trigger.kind) {
        case "command":
            return listActivationCommandIds(plugin).includes(normalizeCommandId(trigger.command));
        case "provider":
            return listActivationProviderIds(plugin).includes((0, provider_id_js_1.normalizeProviderId)(trigger.provider));
        case "agentHarness":
            return listActivationAgentHarnessIds(plugin).includes(normalizeCommandId(trigger.runtime));
        case "channel":
            return listActivationChannelIds(plugin).includes(normalizeCommandId(trigger.channel));
        case "route":
            return listActivationRouteIds(plugin).includes(normalizeCommandId(trigger.route));
        case "capability":
            return hasActivationCapability(plugin, trigger.capability);
    }
    const unreachableTrigger = trigger;
    return unreachableTrigger;
}
function listActivationAgentHarnessIds(plugin) {
    return [...(plugin.activation?.onAgentHarnesses ?? [])].map(normalizeCommandId).filter(Boolean);
}
function listActivationCommandIds(plugin) {
    return [
        ...(plugin.activation?.onCommands ?? []),
        ...(plugin.commandAliases ?? []).flatMap((alias) => alias.cliCommand ?? alias.name),
    ]
        .map(normalizeCommandId)
        .filter(Boolean);
}
function listActivationProviderIds(plugin) {
    return [
        ...(plugin.activation?.onProviders ?? []),
        ...plugin.providers,
        ...(plugin.setup?.providers?.map((provider) => provider.id) ?? []),
    ]
        .map((value) => (0, provider_id_js_1.normalizeProviderId)(value))
        .filter(Boolean);
}
function listActivationChannelIds(plugin) {
    return [...(plugin.activation?.onChannels ?? []), ...plugin.channels]
        .map(normalizeCommandId)
        .filter(Boolean);
}
function listActivationRouteIds(plugin) {
    return (plugin.activation?.onRoutes ?? []).map(normalizeCommandId).filter(Boolean);
}
function hasActivationCapability(plugin, capability) {
    if (plugin.activation?.onCapabilities?.includes(capability)) {
        return true;
    }
    switch (capability) {
        case "provider":
            return listActivationProviderIds(plugin).length > 0;
        case "channel":
            return listActivationChannelIds(plugin).length > 0;
        case "tool":
            return (plugin.contracts?.tools?.length ?? 0) > 0;
        case "hook":
            return plugin.hooks.length > 0;
    }
    const unreachableCapability = capability;
    return unreachableCapability;
}
function normalizeCommandId(value) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? "";
}
