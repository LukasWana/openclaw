"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChannelCatalogEntries = listChannelCatalogEntries;
const discovery_js_1 = require("./discovery.js");
const manifest_js_1 = require("./manifest.js");
function listChannelCatalogEntries(params = {}) {
    return (0, discovery_js_1.discoverOpenClawPlugins)({
        workspaceDir: params.workspaceDir,
        env: params.env,
    }).candidates.flatMap((candidate) => {
        if (params.origin && candidate.origin !== params.origin) {
            return [];
        }
        const channel = candidate.packageManifest?.channel;
        if (!channel?.id) {
            return [];
        }
        const manifest = (0, manifest_js_1.loadPluginManifest)(candidate.rootDir, candidate.origin !== "bundled");
        if (!manifest.ok) {
            return [];
        }
        return [
            {
                pluginId: manifest.manifest.id,
                origin: candidate.origin,
                packageName: candidate.packageName,
                workspaceDir: candidate.workspaceDir,
                rootDir: candidate.rootDir,
                channel,
                ...(candidate.packageManifest?.install
                    ? { install: candidate.packageManifest.install }
                    : {}),
            },
        ];
    });
}
