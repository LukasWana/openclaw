"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadModelsConfigWithSource = loadModelsConfigWithSource;
exports.loadModelsConfig = loadModelsConfig;
const command_config_resolution_js_1 = require("../../cli/command-config-resolution.js");
const load_config_runtime_js_1 = require("./load-config.runtime.js");
async function loadSourceConfigSnapshot(fallback) {
    try {
        const { snapshot } = await (0, load_config_runtime_js_1.readSourceConfigSnapshotForWrite)();
        if (snapshot.valid) {
            return snapshot.sourceConfig;
        }
    }
    catch {
        // Fall back to runtime-loaded config if source snapshot cannot be read.
    }
    return fallback;
}
async function loadModelsConfigWithSource(params) {
    const runtimeConfig = (0, load_config_runtime_js_1.getRuntimeConfig)();
    const sourceConfig = await loadSourceConfigSnapshot(runtimeConfig);
    const { resolvedConfig, diagnostics } = await (0, command_config_resolution_js_1.resolveCommandConfigWithSecrets)({
        config: runtimeConfig,
        commandName: params.commandName,
        targetIds: (0, load_config_runtime_js_1.getModelsCommandSecretTargetIds)(),
        runtime: params.runtime,
    });
    (0, load_config_runtime_js_1.setRuntimeConfigSnapshot)(resolvedConfig, sourceConfig);
    return {
        sourceConfig,
        resolvedConfig,
        diagnostics,
    };
}
async function loadModelsConfig(params) {
    return (await loadModelsConfigWithSource(params)).resolvedConfig;
}
