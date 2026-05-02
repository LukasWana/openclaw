"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectPluginAutoEnableCandidates = detectPluginAutoEnableCandidates;
const plugin_auto_enable_shared_js_1 = require("./plugin-auto-enable.shared.js");
function detectPluginAutoEnableCandidates(params) {
    const env = params.env ?? process.env;
    const config = params.config ?? {};
    if (!(0, plugin_auto_enable_shared_js_1.configMayNeedPluginAutoEnable)(config, env)) {
        return [];
    }
    const registry = (0, plugin_auto_enable_shared_js_1.resolvePluginAutoEnableManifestRegistry)({
        config,
        env,
        manifestRegistry: params.manifestRegistry,
    });
    return (0, plugin_auto_enable_shared_js_1.resolveConfiguredPluginAutoEnableCandidates)({
        config,
        env,
        registry,
    });
}
