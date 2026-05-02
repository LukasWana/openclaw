"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRuntimeCliBackends = resolveRuntimeCliBackends;
const node_module_1 = require("node:module");
const require = (0, node_module_1.createRequire)(import.meta.url);
const RUNTIME_MODULE_CANDIDATES = ["./runtime.js", "./runtime.ts"];
let pluginRuntimeModule;
function loadPluginRuntime() {
    if (pluginRuntimeModule) {
        return pluginRuntimeModule;
    }
    for (const candidate of RUNTIME_MODULE_CANDIDATES) {
        try {
            pluginRuntimeModule = require(candidate);
            return pluginRuntimeModule;
        }
        catch {
            // Try source/runtime candidates in order.
        }
    }
    return null;
}
function resolveRuntimeCliBackends() {
    return (loadPluginRuntime()?.getActivePluginRegistry()?.cliBackends ?? []).map((entry) => ({
        ...entry.backend,
        pluginId: entry.pluginId,
    }));
}
