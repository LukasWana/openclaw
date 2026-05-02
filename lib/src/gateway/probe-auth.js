"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayProbeTarget = void 0;
exports.resolveGatewayProbeAuth = resolveGatewayProbeAuth;
exports.resolveGatewayProbeAuthWithSecretInputs = resolveGatewayProbeAuthWithSecretInputs;
exports.resolveGatewayProbeAuthSafeWithSecretInputs = resolveGatewayProbeAuthSafeWithSecretInputs;
exports.resolveGatewayProbeAuthSafe = resolveGatewayProbeAuthSafe;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const credentials_secret_inputs_js_1 = require("./credentials-secret-inputs.js");
const credentials_js_1 = require("./credentials.js");
var probe_target_js_1 = require("./probe-target.js");
Object.defineProperty(exports, "resolveGatewayProbeTarget", { enumerable: true, get: function () { return probe_target_js_1.resolveGatewayProbeTarget; } });
function buildGatewayProbeCredentialPolicy(params) {
    return {
        config: params.cfg,
        cfg: params.cfg,
        env: params.env,
        explicitAuth: params.explicitAuth,
        modeOverride: params.mode,
        mode: params.mode,
        remoteTokenFallback: "remote-only",
    };
}
function resolveExplicitProbeAuth(explicitAuth) {
    const token = (0, string_coerce_js_1.normalizeOptionalString)(explicitAuth?.token);
    const password = (0, string_coerce_js_1.normalizeOptionalString)(explicitAuth?.password);
    return { token, password };
}
function hasExplicitProbeAuth(auth) {
    return Boolean(auth.token || auth.password);
}
function buildUnresolvedProbeAuthWarning(path) {
    return `${path} SecretRef is unresolved in this command path; probing without configured auth credentials.`;
}
function resolveGatewayProbeWarning(error) {
    if (!(0, credentials_js_1.isGatewaySecretRefUnavailableError)(error)) {
        throw error;
    }
    return buildUnresolvedProbeAuthWarning(error.path);
}
function resolveGatewayProbeAuth(params) {
    const policy = buildGatewayProbeCredentialPolicy(params);
    return (0, credentials_js_1.resolveGatewayProbeCredentialsFromConfig)(policy);
}
async function resolveGatewayProbeAuthWithSecretInputs(params) {
    const policy = buildGatewayProbeCredentialPolicy(params);
    return await (0, credentials_secret_inputs_js_1.resolveGatewayCredentialsWithSecretInputs)({
        config: policy.config,
        env: policy.env,
        explicitAuth: policy.explicitAuth,
        modeOverride: policy.modeOverride,
        remoteTokenFallback: policy.remoteTokenFallback,
    });
}
async function resolveGatewayProbeAuthSafeWithSecretInputs(params) {
    const explicitAuth = resolveExplicitProbeAuth(params.explicitAuth);
    if (hasExplicitProbeAuth(explicitAuth)) {
        return {
            auth: explicitAuth,
        };
    }
    try {
        const auth = await resolveGatewayProbeAuthWithSecretInputs(params);
        return { auth };
    }
    catch (error) {
        return {
            auth: {},
            warning: resolveGatewayProbeWarning(error),
        };
    }
}
function resolveGatewayProbeAuthSafe(params) {
    const explicitAuth = resolveExplicitProbeAuth(params.explicitAuth);
    if (hasExplicitProbeAuth(explicitAuth)) {
        return {
            auth: explicitAuth,
        };
    }
    try {
        return { auth: resolveGatewayProbeAuth(params) };
    }
    catch (error) {
        return {
            auth: {},
            warning: resolveGatewayProbeWarning(error),
        };
    }
}
