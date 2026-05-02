"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayConnectionAuth = resolveGatewayConnectionAuth;
exports.resolveGatewayConnectionAuthFromConfig = resolveGatewayConnectionAuthFromConfig;
const credentials_secret_inputs_js_1 = require("./credentials-secret-inputs.js");
const credentials_js_1 = require("./credentials.js");
function toGatewayCredentialOptions(params) {
    return {
        cfg: params.cfg,
        env: params.env,
        explicitAuth: params.explicitAuth,
        urlOverride: params.urlOverride,
        urlOverrideSource: params.urlOverrideSource,
        modeOverride: params.modeOverride,
        localTokenPrecedence: params.localTokenPrecedence,
        localPasswordPrecedence: params.localPasswordPrecedence,
        remoteTokenPrecedence: params.remoteTokenPrecedence,
        remotePasswordPrecedence: params.remotePasswordPrecedence,
        remoteTokenFallback: params.remoteTokenFallback,
        remotePasswordFallback: params.remotePasswordFallback,
    };
}
async function resolveGatewayConnectionAuth(params) {
    return await (0, credentials_secret_inputs_js_1.resolveGatewayCredentialsWithSecretInputs)({
        config: params.config,
        ...toGatewayCredentialOptions({ ...params, cfg: params.config }),
    });
}
function resolveGatewayConnectionAuthFromConfig(params) {
    return (0, credentials_js_1.resolveGatewayCredentialsFromConfig)(toGatewayCredentialOptions(params));
}
