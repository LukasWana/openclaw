"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelPluginMetadata = listBundledChannelPluginMetadata;
exports.resolveBundledChannelGeneratedPath = resolveBundledChannelGeneratedPath;
exports.resolveBundledChannelWorkspacePath = resolveBundledChannelWorkspacePath;
const bundled_plugin_metadata_js_1 = require("./bundled-plugin-metadata.js");
function listBundledChannelPluginMetadata(params) {
    return (0, bundled_plugin_metadata_js_1.listBundledPluginMetadata)(params);
}
function resolveBundledChannelGeneratedPath(rootDir, entry, pluginDirName, scanDir) {
    return (0, bundled_plugin_metadata_js_1.resolveBundledPluginGeneratedPath)(rootDir, entry, pluginDirName, scanDir);
}
function resolveBundledChannelWorkspacePath(params) {
    return (0, bundled_plugin_metadata_js_1.resolveBundledPluginWorkspaceSourcePath)(params);
}
