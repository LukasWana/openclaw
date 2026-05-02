"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCommandConfigWithSecrets = resolveCommandConfigWithSecrets;
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const command_secret_gateway_js_1 = require("./command-secret-gateway.js");
async function resolveCommandConfigWithSecrets(params) {
    const { resolvedConfig, diagnostics } = await (0, command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway)({
        config: params.config,
        commandName: params.commandName,
        targetIds: params.targetIds,
        ...(params.mode ? { mode: params.mode } : {}),
        ...(params.allowedPaths ? { allowedPaths: params.allowedPaths } : {}),
    });
    if (params.runtime) {
        for (const entry of diagnostics) {
            params.runtime.log(`[secrets] ${entry}`);
        }
    }
    const effectiveConfig = params.autoEnable
        ? (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: resolvedConfig,
            env: params.env ?? process.env,
        }).config
        : resolvedConfig;
    return {
        resolvedConfig: resolvedConfig,
        effectiveConfig: effectiveConfig,
        diagnostics,
    };
}
