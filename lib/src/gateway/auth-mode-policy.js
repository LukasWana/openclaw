"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPLICIT_GATEWAY_AUTH_MODE_REQUIRED_ERROR = void 0;
exports.hasAmbiguousGatewayAuthModeConfig = hasAmbiguousGatewayAuthModeConfig;
exports.assertExplicitGatewayAuthModeWhenBothConfigured = assertExplicitGatewayAuthModeWhenBothConfigured;
const types_secrets_js_1 = require("../config/types.secrets.js");
exports.EXPLICIT_GATEWAY_AUTH_MODE_REQUIRED_ERROR = "Invalid config: gateway.auth.token and gateway.auth.password are both configured, but gateway.auth.mode is unset. Set gateway.auth.mode to token or password.";
function hasAmbiguousGatewayAuthModeConfig(cfg) {
    const auth = cfg.gateway?.auth;
    if (!auth) {
        return false;
    }
    if (typeof auth.mode === "string" && auth.mode.trim().length > 0) {
        return false;
    }
    const defaults = cfg.secrets?.defaults;
    const tokenConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(auth.token, defaults);
    const passwordConfigured = (0, types_secrets_js_1.hasConfiguredSecretInput)(auth.password, defaults);
    return tokenConfigured && passwordConfigured;
}
function assertExplicitGatewayAuthModeWhenBothConfigured(cfg) {
    if (!hasAmbiguousGatewayAuthModeConfig(cfg)) {
        return;
    }
    throw new Error(exports.EXPLICIT_GATEWAY_AUTH_MODE_REQUIRED_ERROR);
}
