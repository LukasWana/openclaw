"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRuntimeTextTransforms = resolveRuntimeTextTransforms;
const node_module_1 = require("node:module");
const plugin_text_transforms_js_1 = require("../agents/plugin-text-transforms.js");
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
function resolveRuntimeTextTransforms() {
    const registry = loadPluginRuntime()?.getActivePluginRegistry();
    const pluginTextTransforms = Array.isArray(registry?.textTransforms)
        ? registry.textTransforms.map((entry) => entry.transforms)
        : [];
    return (0, plugin_text_transforms_js_1.mergePluginTextTransforms)(...pluginTextTransforms);
}
