"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadPluginMetadataRegistrySnapshot = loadPluginMetadataRegistrySnapshot;
const loader_js_1 = require("../loader.js");
const plugin_scope_js_1 = require("../plugin-scope.js");
const load_context_js_1 = require("./load-context.js");
function loadPluginMetadataRegistrySnapshot(options) {
    const context = (0, load_context_js_1.resolvePluginRuntimeLoadContext)(options);
    return (0, loader_js_1.loadOpenClawPlugins)((0, load_context_js_1.buildPluginRuntimeLoadOptions)(context, {
        throwOnLoadError: true,
        cache: false,
        activate: false,
        mode: "validate",
        loadModules: options?.loadModules,
        ...((0, plugin_scope_js_1.hasExplicitPluginIdScope)(options?.onlyPluginIds)
            ? { onlyPluginIds: options?.onlyPluginIds }
            : {}),
    }));
}
