"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayAuthToken = resolveGatewayAuthToken;
const types_secrets_js_1 = require("../config/types.secrets.js");
const credentials_js_1 = require("./credentials.js");
const resolve_configured_secret_input_string_js_1 = require("./resolve-configured-secret-input-string.js");
async function resolveGatewayAuthToken(params) {
    const explicitToken = (0, credentials_js_1.trimToUndefined)(params.explicitToken);
    if (explicitToken) {
        return {
            token: explicitToken,
            source: "explicit",
            secretRefConfigured: false,
        };
    }
    const tokenInput = params.cfg.gateway?.auth?.token;
    const tokenRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: tokenInput,
        defaults: params.cfg.secrets?.defaults,
    }).ref;
    const envFallback = params.envFallback ?? "always";
    const envToken = (0, credentials_js_1.trimToUndefined)(params.env.OPENCLAW_GATEWAY_TOKEN);
    if (!tokenRef) {
        const configToken = (0, credentials_js_1.trimToUndefined)(tokenInput);
        if (configToken) {
            return {
                token: configToken,
                source: "config",
                secretRefConfigured: false,
            };
        }
        if (envFallback !== "never" && envToken) {
            return {
                token: envToken,
                source: "env",
                secretRefConfigured: false,
            };
        }
        return { secretRefConfigured: false };
    }
    const resolved = await (0, resolve_configured_secret_input_string_js_1.resolveConfiguredSecretInputString)({
        config: params.cfg,
        env: params.env,
        value: tokenInput,
        path: "gateway.auth.token",
        unresolvedReasonStyle: params.unresolvedReasonStyle,
    });
    if (resolved.value) {
        return {
            token: resolved.value,
            source: "secretRef",
            secretRefConfigured: true,
        };
    }
    if (envFallback === "always" && envToken) {
        return {
            token: envToken,
            source: "env",
            secretRefConfigured: true,
        };
    }
    return {
        secretRefConfigured: true,
        unresolvedRefReason: resolved.unresolvedRefReason,
    };
}
