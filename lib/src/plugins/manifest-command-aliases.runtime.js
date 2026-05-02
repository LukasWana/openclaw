"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveManifestCommandAliasOwner = resolveManifestCommandAliasOwner;
const manifest_command_aliases_js_1 = require("./manifest-command-aliases.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
function resolveManifestCommandAliasOwner(params) {
    const registry = params.registry ??
        (0, manifest_registry_js_1.loadPluginManifestRegistry)({
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        });
    return (0, manifest_command_aliases_js_1.resolveManifestCommandAliasOwnerInRegistry)({
        command: params.command,
        registry,
    });
}
