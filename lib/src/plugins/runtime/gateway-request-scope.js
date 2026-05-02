"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withPluginRuntimeGatewayRequestScope = withPluginRuntimeGatewayRequestScope;
exports.withPluginRuntimePluginIdScope = withPluginRuntimePluginIdScope;
exports.getPluginRuntimeGatewayRequestScope = getPluginRuntimeGatewayRequestScope;
const node_async_hooks_1 = require("node:async_hooks");
const global_singleton_js_1 = require("../../shared/global-singleton.js");
const PLUGIN_RUNTIME_GATEWAY_REQUEST_SCOPE_KEY = Symbol.for("openclaw.pluginRuntimeGatewayRequestScope");
const pluginRuntimeGatewayRequestScope = (0, global_singleton_js_1.resolveGlobalSingleton)(PLUGIN_RUNTIME_GATEWAY_REQUEST_SCOPE_KEY, () => new node_async_hooks_1.AsyncLocalStorage());
/**
 * Runs plugin gateway handlers with request-scoped context that runtime helpers can read.
 */
function withPluginRuntimeGatewayRequestScope(scope, run) {
    return pluginRuntimeGatewayRequestScope.run(scope, run);
}
/**
 * Runs work under the current gateway request scope while attaching plugin identity.
 */
function withPluginRuntimePluginIdScope(pluginId, run) {
    const current = pluginRuntimeGatewayRequestScope.getStore();
    const scoped = current
        ? { ...current, pluginId }
        : {
            pluginId,
            isWebchatConnect: () => false,
        };
    return pluginRuntimeGatewayRequestScope.run(scoped, run);
}
/**
 * Returns the current plugin gateway request scope when called from a plugin request handler.
 */
function getPluginRuntimeGatewayRequestScope() {
    return pluginRuntimeGatewayRequestScope.getStore();
}
