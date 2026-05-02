"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadEmbeddedPiMcpConfig = loadEmbeddedPiMcpConfig;
const mcp_config_js_1 = require("../config/mcp-config.js");
const bundle_mcp_js_1 = require("../plugins/bundle-mcp.js");
function loadEmbeddedPiMcpConfig(params) {
    const bundleMcp = (0, bundle_mcp_js_1.loadEnabledBundleMcpConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
    });
    const configuredMcp = (0, mcp_config_js_1.normalizeConfiguredMcpServers)(params.cfg?.mcp?.servers);
    return {
        // OpenClaw config is the owner-managed layer, so it overrides bundle defaults.
        mcpServers: {
            ...bundleMcp.config.mcpServers,
            ...configuredMcp,
        },
        diagnostics: bundleMcp.diagnostics,
    };
}
