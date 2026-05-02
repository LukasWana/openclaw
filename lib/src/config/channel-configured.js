"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isChannelConfigured = isChannelConfigured;
const bootstrap_registry_js_1 = require("../channels/plugins/bootstrap-registry.js");
const configured_state_js_1 = require("../channels/plugins/configured-state.js");
const persisted_auth_state_js_1 = require("../channels/plugins/persisted-auth-state.js");
const channel_configured_shared_js_1 = require("./channel-configured-shared.js");
function isChannelConfigured(cfg, channelId, env = process.env) {
    if ((0, channel_configured_shared_js_1.hasMeaningfulChannelConfigShallow)((0, channel_configured_shared_js_1.resolveChannelConfigRecord)(cfg, channelId))) {
        return true;
    }
    if ((0, configured_state_js_1.hasBundledChannelConfiguredState)({ channelId, cfg, env })) {
        return true;
    }
    const pluginPersistedAuthState = (0, persisted_auth_state_js_1.hasBundledChannelPersistedAuthState)({ channelId, cfg, env });
    if (pluginPersistedAuthState) {
        return true;
    }
    const plugin = (0, bootstrap_registry_js_1.getBootstrapChannelPlugin)(channelId);
    return Boolean(plugin?.config?.hasConfiguredState?.({ cfg, env }));
}
