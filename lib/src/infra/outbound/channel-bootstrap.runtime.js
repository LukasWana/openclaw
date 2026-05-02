"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetOutboundChannelBootstrapStateForTests = resetOutboundChannelBootstrapStateForTests;
exports.bootstrapOutboundChannelPlugin = bootstrapOutboundChannelPlugin;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const loader_js_1 = require("../../plugins/loader.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const bootstrapAttempts = new Set();
function resetOutboundChannelBootstrapStateForTests() {
    bootstrapAttempts.clear();
}
function bootstrapOutboundChannelPlugin(params) {
    const cfg = params.cfg;
    if (!cfg) {
        return;
    }
    const activeChannelRegistry = (0, runtime_js_1.getActivePluginChannelRegistry)();
    const activeHasRequestedChannel = activeChannelRegistry?.channels?.some((entry) => entry?.plugin?.id === params.channel);
    if (activeHasRequestedChannel) {
        return;
    }
    const attemptKey = `${(0, runtime_js_1.getActivePluginChannelRegistryVersion)()}:${params.channel}`;
    if (bootstrapAttempts.has(attemptKey)) {
        return;
    }
    bootstrapAttempts.add(attemptKey);
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({ config: cfg });
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(autoEnabled.config);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(autoEnabled.config, defaultAgentId);
    try {
        (0, loader_js_1.resolveRuntimePluginRegistry)({
            config: autoEnabled.config,
            activationSourceConfig: cfg,
            autoEnabledReasons: autoEnabled.autoEnabledReasons,
            workspaceDir,
            runtimeOptions: {
                allowGatewaySubagentBinding: true,
            },
        });
    }
    catch {
        bootstrapAttempts.delete(attemptKey);
    }
}
