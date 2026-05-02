"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldRequireGatewayTokenForInstall = void 0;
exports.resolveGatewayAuthTokenForService = resolveGatewayAuthTokenForService;
var auth_install_policy_js_1 = require("../gateway/auth-install-policy.js");
Object.defineProperty(exports, "shouldRequireGatewayTokenForInstall", { enumerable: true, get: function () { return auth_install_policy_js_1.shouldRequireGatewayTokenForInstall; } });
const auth_token_resolution_js_1 = require("../gateway/auth-token-resolution.js");
async function resolveGatewayAuthTokenForService(cfg, env) {
    const resolved = await (0, auth_token_resolution_js_1.resolveGatewayAuthToken)({
        cfg,
        env,
        unresolvedReasonStyle: "detailed",
        envFallback: "always",
    });
    if (resolved.token) {
        return { token: resolved.token };
    }
    if (!resolved.secretRefConfigured) {
        return {};
    }
    if (resolved.unresolvedRefReason?.includes("resolved to an empty value")) {
        return { unavailableReason: resolved.unresolvedRefReason };
    }
    return {
        unavailableReason: `gateway.auth.token SecretRef is configured but unresolved (${resolved.unresolvedRefReason ?? "unknown reason"}).`,
    };
}
