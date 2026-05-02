"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareGatewayPluginBootstrap = prepareGatewayPluginBootstrap;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const subagent_registry_js_1 = require("../agents/subagent-registry.js");
const lifecycle_startup_js_1 = require("../channels/plugins/lifecycle-startup.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const channel_plugin_ids_js_1 = require("../plugins/channel-plugin-ids.js");
const registry_js_1 = require("../plugins/registry.js");
const runtime_js_1 = require("../plugins/runtime.js");
const server_methods_list_js_1 = require("./server-methods-list.js");
const server_methods_js_1 = require("./server-methods.js");
const server_plugin_bootstrap_js_1 = require("./server-plugin-bootstrap.js");
const server_startup_session_migration_js_1 = require("./server-startup-session-migration.js");
async function prepareGatewayPluginBootstrap(params) {
    const startupMaintenanceConfig = params.cfgAtStart.channels === undefined && params.startupRuntimeConfig.channels !== undefined
        ? {
            ...params.cfgAtStart,
            channels: params.startupRuntimeConfig.channels,
        }
        : params.cfgAtStart;
    if (!params.minimalTestGateway) {
        await (0, lifecycle_startup_js_1.runChannelPluginStartupMaintenance)({
            cfg: startupMaintenanceConfig,
            env: process.env,
            log: params.log,
        });
        await (0, server_startup_session_migration_js_1.runStartupSessionMigration)({
            cfg: params.cfgAtStart,
            env: process.env,
            log: params.log,
        });
    }
    (0, subagent_registry_js_1.initSubagentRegistry)();
    const gatewayPluginConfigAtStart = params.minimalTestGateway
        ? params.cfgAtStart
        : (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: params.cfgAtStart,
            env: process.env,
        }).config;
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(gatewayPluginConfigAtStart);
    const defaultWorkspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(gatewayPluginConfigAtStart, defaultAgentId);
    const deferredConfiguredChannelPluginIds = params.minimalTestGateway
        ? []
        : (0, channel_plugin_ids_js_1.resolveConfiguredDeferredChannelPluginIds)({
            config: gatewayPluginConfigAtStart,
            workspaceDir: defaultWorkspaceDir,
            env: process.env,
        });
    const startupPluginIds = params.minimalTestGateway
        ? []
        : (0, channel_plugin_ids_js_1.resolveGatewayStartupPluginIds)({
            config: gatewayPluginConfigAtStart,
            activationSourceConfig: params.cfgAtStart,
            workspaceDir: defaultWorkspaceDir,
            env: process.env,
        });
    const baseMethods = (0, server_methods_list_js_1.listGatewayMethods)();
    const emptyPluginRegistry = (0, registry_js_1.createEmptyPluginRegistry)();
    let pluginRegistry = emptyPluginRegistry;
    let baseGatewayMethods = baseMethods;
    if (!params.minimalTestGateway) {
        ({ pluginRegistry, gatewayMethods: baseGatewayMethods } = (0, server_plugin_bootstrap_js_1.loadGatewayStartupPlugins)({
            cfg: gatewayPluginConfigAtStart,
            activationSourceConfig: params.cfgAtStart,
            workspaceDir: defaultWorkspaceDir,
            log: params.log,
            coreGatewayHandlers: server_methods_js_1.coreGatewayHandlers,
            baseMethods,
            pluginIds: startupPluginIds,
            preferSetupRuntimeForChannelPlugins: deferredConfiguredChannelPluginIds.length > 0,
            suppressPluginInfoLogs: deferredConfiguredChannelPluginIds.length > 0,
        }));
    }
    else {
        pluginRegistry = (0, runtime_js_1.getActivePluginRegistry)() ?? emptyPluginRegistry;
        (0, runtime_js_1.setActivePluginRegistry)(pluginRegistry);
    }
    return {
        gatewayPluginConfigAtStart,
        defaultWorkspaceDir,
        deferredConfiguredChannelPluginIds,
        startupPluginIds,
        baseMethods,
        pluginRegistry,
        baseGatewayMethods,
    };
}
