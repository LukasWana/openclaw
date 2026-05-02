"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isBundledManifestOwner = isBundledManifestOwner;
exports.hasExplicitManifestOwnerTrust = hasExplicitManifestOwnerTrust;
exports.passesManifestOwnerBasePolicy = passesManifestOwnerBasePolicy;
exports.isActivatedManifestOwner = isActivatedManifestOwner;
const config_state_js_1 = require("./config-state.js");
function isBundledManifestOwner(plugin) {
    return plugin.origin === "bundled";
}
function hasExplicitManifestOwnerTrust(params) {
    return (params.normalizedConfig.allow.includes(params.plugin.id) ||
        params.normalizedConfig.entries[params.plugin.id]?.enabled === true);
}
function passesManifestOwnerBasePolicy(params) {
    if (!params.normalizedConfig.enabled) {
        return false;
    }
    if (params.normalizedConfig.deny.includes(params.plugin.id)) {
        return false;
    }
    if (params.normalizedConfig.entries[params.plugin.id]?.enabled === false &&
        params.allowExplicitlyDisabled !== true) {
        return false;
    }
    if (params.normalizedConfig.allow.length > 0 &&
        !params.normalizedConfig.allow.includes(params.plugin.id)) {
        return false;
    }
    return true;
}
function isActivatedManifestOwner(params) {
    return (0, config_state_js_1.resolveEffectivePluginActivationState)({
        id: params.plugin.id,
        origin: params.plugin.origin,
        config: params.normalizedConfig,
        rootConfig: params.rootConfig,
        enabledByDefault: params.plugin.enabledByDefault,
    }).activated;
}
