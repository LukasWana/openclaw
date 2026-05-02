"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectConfigAssignments = collectConfigAssignments;
const runtime_config_collectors_channels_js_1 = require("./runtime-config-collectors-channels.js");
const runtime_config_collectors_core_js_1 = require("./runtime-config-collectors-core.js");
const runtime_config_collectors_plugins_js_1 = require("./runtime-config-collectors-plugins.js");
function collectConfigAssignments(params) {
    const defaults = params.context.sourceConfig.secrets?.defaults;
    (0, runtime_config_collectors_core_js_1.collectCoreConfigAssignments)({
        config: params.config,
        defaults,
        context: params.context,
    });
    (0, runtime_config_collectors_channels_js_1.collectChannelConfigAssignments)({
        config: params.config,
        defaults,
        context: params.context,
    });
    (0, runtime_config_collectors_plugins_js_1.collectPluginConfigAssignments)({
        config: params.config,
        defaults,
        context: params.context,
        loadablePluginOrigins: params.loadablePluginOrigins,
    });
}
