"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureRuntimePluginsLoaded = ensureRuntimePluginsLoaded;
const loader_js_1 = require("../plugins/loader.js");
const utils_js_1 = require("../utils.js");
function ensureRuntimePluginsLoaded(params) {
    const workspaceDir = typeof params.workspaceDir === "string" && params.workspaceDir.trim()
        ? (0, utils_js_1.resolveUserPath)(params.workspaceDir)
        : undefined;
    const loadOptions = {
        config: params.config,
        workspaceDir,
        runtimeOptions: params.allowGatewaySubagentBinding
            ? {
                allowGatewaySubagentBinding: true,
            }
            : undefined,
    };
    (0, loader_js_1.resolveRuntimePluginRegistry)(loadOptions);
}
