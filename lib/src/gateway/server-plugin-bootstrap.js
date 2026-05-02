"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareGatewayPluginLoad = prepareGatewayPluginLoad;
exports.loadGatewayStartupPlugins = loadGatewayStartupPlugins;
exports.reloadDeferredGatewayPlugins = reloadDeferredGatewayPlugins;
const binding_registry_js_1 = require("../channels/plugins/binding-registry.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const runtime_js_1 = require("../plugins/runtime.js");
const index_js_1 = require("../plugins/runtime/index.js");
const server_plugins_js_1 = require("./server-plugins.js");
function installGatewayPluginRuntimeEnvironment(cfg) {
    (0, server_plugins_js_1.setPluginSubagentOverridePolicies)(cfg);
    (0, index_js_1.setGatewaySubagentRuntime)((0, server_plugins_js_1.createGatewaySubagentRuntime)());
}
function logGatewayPluginDiagnostics(params) {
    for (const diag of params.diagnostics) {
        const details = [
            diag.pluginId ? `plugin=${diag.pluginId}` : null,
            diag.source ? `source=${diag.source}` : null,
        ]
            .filter((entry) => Boolean(entry))
            .join(", ");
        const message = details
            ? `[plugins] ${diag.message} (${details})`
            : `[plugins] ${diag.message}`;
        if (diag.level === "error") {
            params.log.error(message);
        }
        else {
            params.log.info(message);
        }
    }
}
function prepareGatewayPluginLoad(params) {
    const activationSourceConfig = params.activationSourceConfig ?? params.cfg;
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: activationSourceConfig,
        env: process.env,
    });
    const resolvedConfig = autoEnabled.config;
    installGatewayPluginRuntimeEnvironment(resolvedConfig);
    const loaded = (0, server_plugins_js_1.loadGatewayPlugins)({
        cfg: resolvedConfig,
        activationSourceConfig,
        autoEnabledReasons: autoEnabled.autoEnabledReasons,
        workspaceDir: params.workspaceDir,
        log: params.log,
        coreGatewayHandlers: params.coreGatewayHandlers,
        baseMethods: params.baseMethods,
        pluginIds: params.pluginIds,
        preferSetupRuntimeForChannelPlugins: params.preferSetupRuntimeForChannelPlugins,
        suppressPluginInfoLogs: params.suppressPluginInfoLogs,
    });
    params.beforePrimeRegistry?.(loaded.pluginRegistry);
    (0, binding_registry_js_1.primeConfiguredBindingRegistry)({ cfg: resolvedConfig });
    if ((params.logDiagnostics ?? true) && loaded.pluginRegistry.diagnostics.length > 0) {
        logGatewayPluginDiagnostics({
            diagnostics: loaded.pluginRegistry.diagnostics,
            log: params.log,
        });
    }
    return loaded;
}
function loadGatewayStartupPlugins(params) {
    return prepareGatewayPluginLoad({
        ...params,
        beforePrimeRegistry: runtime_js_1.pinActivePluginChannelRegistry,
    });
}
function reloadDeferredGatewayPlugins(params) {
    return prepareGatewayPluginLoad({
        ...params,
        beforePrimeRegistry: runtime_js_1.pinActivePluginChannelRegistry,
    });
}
