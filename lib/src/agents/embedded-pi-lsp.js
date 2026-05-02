"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadEmbeddedPiLspConfig = loadEmbeddedPiLspConfig;
const bundle_lsp_js_1 = require("../plugins/bundle-lsp.js");
function loadEmbeddedPiLspConfig(params) {
    const bundleLsp = (0, bundle_lsp_js_1.loadEnabledBundleLspConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
    });
    // User-configured LSP servers could override bundle defaults here in the future.
    return {
        lspServers: { ...bundleLsp.config.lspServers },
        diagnostics: bundleLsp.diagnostics,
    };
}
