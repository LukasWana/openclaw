"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelConfiguredBindingProvider = resolveChannelConfiguredBindingProvider;
exports.resolveChannelConfiguredBindingProviderByChannel = resolveChannelConfiguredBindingProviderByChannel;
const registry_js_1 = require("./registry.js");
function resolveChannelConfiguredBindingProvider(plugin) {
    return plugin?.bindings;
}
function resolveChannelConfiguredBindingProviderByChannel(channel) {
    const normalizedChannel = (0, registry_js_1.normalizeChannelId)(channel);
    if (!normalizedChannel) {
        return undefined;
    }
    return resolveChannelConfiguredBindingProvider((0, registry_js_1.getChannelPlugin)(normalizedChannel));
}
