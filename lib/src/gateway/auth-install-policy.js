"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldRequireGatewayTokenForInstall = shouldRequireGatewayTokenForInstall;
const state_dir_dotenv_js_1 = require("../config/state-dir-dotenv.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function hasExplicitGatewayInstallAuthMode(mode) {
    if (mode === "token") {
        return true;
    }
    if (mode === "password" || mode === "none" || mode === "trusted-proxy") {
        return false;
    }
    return undefined;
}
function hasConfiguredGatewayPasswordForInstall(cfg) {
    return (0, types_secrets_js_1.hasConfiguredSecretInput)(cfg.gateway?.auth?.password, cfg.secrets?.defaults);
}
function hasDurableGatewayPasswordEnvForInstall(cfg, env) {
    const durableServiceEnv = (0, state_dir_dotenv_js_1.collectDurableServiceEnvVars)({ env, config: cfg });
    return Boolean((0, string_coerce_js_1.normalizeOptionalString)(durableServiceEnv.OPENCLAW_GATEWAY_PASSWORD) ||
        (0, string_coerce_js_1.normalizeOptionalString)(durableServiceEnv.CLAWDBOT_GATEWAY_PASSWORD));
}
function shouldRequireGatewayTokenForInstall(cfg, env) {
    const explicitModeDecision = hasExplicitGatewayInstallAuthMode(cfg.gateway?.auth?.mode);
    if (explicitModeDecision !== undefined) {
        return explicitModeDecision;
    }
    if (hasConfiguredGatewayPasswordForInstall(cfg)) {
        return false;
    }
    // Service install should only infer password mode from durable sources that
    // survive outside the invoking shell.
    if (hasDurableGatewayPasswordEnvForInstall(cfg, env)) {
        return false;
    }
    return true;
}
