"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayTokenForDriftCheck = resolveGatewayTokenForDriftCheck;
const auth_token_resolution_js_1 = require("../../gateway/auth-token-resolution.js");
const credential_planner_js_1 = require("../../gateway/credential-planner.js");
const credentials_js_1 = require("../../gateway/credentials.js");
function authModeDisablesToken(mode) {
    return mode === "password" || mode === "none" || mode === "trusted-proxy";
}
function isPasswordFallbackActive(params) {
    const plan = (0, credential_planner_js_1.createGatewayCredentialPlan)({
        config: params.cfg,
        env: params.env,
    });
    if (plan.authMode !== undefined) {
        return false;
    }
    return plan.passwordCanWin && !plan.tokenCanWin;
}
async function resolveGatewayTokenForDriftCheck(params) {
    const env = params.env ?? process.env;
    const mode = params.cfg.gateway?.auth?.mode;
    if (authModeDisablesToken(mode)) {
        return undefined;
    }
    if (isPasswordFallbackActive({ cfg: params.cfg, env })) {
        return undefined;
    }
    const resolved = await (0, auth_token_resolution_js_1.resolveGatewayAuthToken)({
        cfg: params.cfg,
        env,
        envFallback: "never",
        unresolvedReasonStyle: "detailed",
    });
    if (resolved.token) {
        return resolved.token;
    }
    if (!resolved.secretRefConfigured) {
        return undefined;
    }
    throw new credentials_js_1.GatewaySecretRefUnavailableError("gateway.auth.token");
}
