"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawPluginToolsForOptions = resolveOpenClawPluginToolsForOptions;
const tools_js_1 = require("../plugins/tools.js");
const runtime_js_1 = require("../secrets/runtime.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const openclaw_tools_plugin_context_js_1 = require("./openclaw-tools.plugin-context.js");
const plugin_tool_delivery_defaults_js_1 = require("./plugin-tool-delivery-defaults.js");
function resolveOpenClawPluginToolsForOptions(params) {
    if (params.options?.disablePluginTools) {
        return [];
    }
    const runtimeSnapshot = (0, runtime_js_1.getActiveSecretsRuntimeSnapshot)();
    const deliveryContext = (0, delivery_context_js_1.normalizeDeliveryContext)({
        channel: params.options?.agentChannel,
        to: params.options?.agentTo,
        accountId: params.options?.agentAccountId,
        threadId: params.options?.agentThreadId,
    });
    const pluginTools = (0, tools_js_1.resolvePluginTools)({
        ...(0, openclaw_tools_plugin_context_js_1.resolveOpenClawPluginToolInputs)({
            options: params.options,
            resolvedConfig: params.resolvedConfig,
            runtimeConfig: runtimeSnapshot?.config,
        }),
        existingToolNames: params.existingToolNames ?? new Set(),
        toolAllowlist: params.options?.pluginToolAllowlist,
    });
    return (0, plugin_tool_delivery_defaults_js_1.applyPluginToolDeliveryDefaults)({
        tools: pluginTools,
        deliveryContext,
    });
}
