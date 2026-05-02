"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildNpmResolutionInstallFields = buildNpmResolutionInstallFields;
exports.recordPluginInstall = recordPluginInstall;
const install_source_utils_js_1 = require("../infra/install-source-utils.js");
function buildNpmResolutionInstallFields(resolution) {
    return (0, install_source_utils_js_1.buildNpmResolutionFields)(resolution);
}
function recordPluginInstall(cfg, update) {
    const { pluginId, ...record } = update;
    const installs = {
        ...cfg.plugins?.installs,
        [pluginId]: {
            ...cfg.plugins?.installs?.[pluginId],
            ...record,
            installedAt: record.installedAt ?? new Date().toISOString(),
        },
    };
    return {
        ...cfg,
        plugins: {
            ...cfg.plugins,
            installs: {
                ...installs,
                [pluginId]: installs[pluginId],
            },
        },
    };
}
