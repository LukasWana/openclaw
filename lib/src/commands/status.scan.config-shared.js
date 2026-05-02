"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldSkipStatusScanMissingConfigFastPath = shouldSkipStatusScanMissingConfigFastPath;
exports.resolveStatusScanColdStart = resolveStatusScanColdStart;
exports.loadStatusScanCommandConfig = loadStatusScanCommandConfig;
const node_fs_1 = require("node:fs");
const paths_js_1 = require("../config/paths.js");
function shouldSkipStatusScanMissingConfigFastPath(env = process.env) {
    return env.VITEST === "true" || env.VITEST_POOL_ID !== undefined || env.NODE_ENV === "test";
}
function resolveStatusScanColdStart(params) {
    const env = params?.env ?? process.env;
    const skipMissingConfigFastPath = params?.allowMissingConfigFastPath === true && shouldSkipStatusScanMissingConfigFastPath(env);
    return !skipMissingConfigFastPath && !(0, node_fs_1.existsSync)((0, paths_js_1.resolveConfigPath)(env));
}
async function loadStatusScanCommandConfig(params) {
    const env = params.env ?? process.env;
    const coldStart = resolveStatusScanColdStart({
        env,
        allowMissingConfigFastPath: params.allowMissingConfigFastPath,
    });
    const sourceConfig = coldStart && params.allowMissingConfigFastPath === true
        ? {}
        : await params.readBestEffortConfig();
    const { resolvedConfig, diagnostics } = coldStart && params.allowMissingConfigFastPath === true
        ? { resolvedConfig: sourceConfig, diagnostics: [] }
        : await params.resolveConfig(sourceConfig);
    return {
        coldStart,
        sourceConfig,
        resolvedConfig,
        secretDiagnostics: diagnostics,
    };
}
