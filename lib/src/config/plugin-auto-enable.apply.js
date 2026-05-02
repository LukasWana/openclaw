"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.materializePluginAutoEnableCandidates = materializePluginAutoEnableCandidates;
exports.applyPluginAutoEnable = applyPluginAutoEnable;
const plugin_auto_enable_detect_js_1 = require("./plugin-auto-enable.detect.js");
const plugin_auto_enable_shared_js_1 = require("./plugin-auto-enable.shared.js");
function materializePluginAutoEnableCandidates(params) {
    const env = params.env ?? process.env;
    const config = params.config ?? {};
    const manifestRegistry = (0, plugin_auto_enable_shared_js_1.resolvePluginAutoEnableManifestRegistry)({
        config,
        env,
        manifestRegistry: params.manifestRegistry,
    });
    return (0, plugin_auto_enable_shared_js_1.materializePluginAutoEnableCandidatesInternal)({
        config,
        candidates: params.candidates,
        env,
        manifestRegistry,
    });
}
function applyPluginAutoEnable(params) {
    const candidates = (0, plugin_auto_enable_detect_js_1.detectPluginAutoEnableCandidates)(params);
    return materializePluginAutoEnableCandidates({
        config: params.config,
        candidates,
        env: params.env,
        manifestRegistry: params.manifestRegistry,
    });
}
