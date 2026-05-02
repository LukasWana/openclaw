"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trimToUndefined = void 0;
exports.trimCredentialToUndefined = trimCredentialToUndefined;
exports.hasGatewayTokenEnvCandidate = hasGatewayTokenEnvCandidate;
exports.hasGatewayPasswordEnvCandidate = hasGatewayPasswordEnvCandidate;
exports.createGatewayCredentialPlan = createGatewayCredentialPlan;
const env_substitution_js_1 = require("../config/env-substitution.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.trimToUndefined = string_coerce_js_1.normalizeOptionalString;
/**
 * Like trimToUndefined but also rejects unresolved env var placeholders (e.g. `${VAR}`).
 * This prevents literal placeholder strings like `${OPENCLAW_GATEWAY_TOKEN}` from being
 * accepted as valid credentials when the referenced env var is missing.
 * Note: legitimate credential values containing literal `${UPPER_CASE}` patterns will
 * also be rejected, but this is an extremely unlikely edge case.
 */
function trimCredentialToUndefined(value) {
    const trimmed = (0, exports.trimToUndefined)(value);
    if (trimmed && (0, env_substitution_js_1.containsEnvVarReference)(trimmed)) {
        return undefined;
    }
    return trimmed;
}
function hasGatewayTokenEnvCandidate(env = process.env) {
    return Boolean((0, exports.trimToUndefined)(env.OPENCLAW_GATEWAY_TOKEN));
}
function hasGatewayPasswordEnvCandidate(env = process.env) {
    return Boolean((0, exports.trimToUndefined)(env.OPENCLAW_GATEWAY_PASSWORD));
}
function resolveConfiguredGatewayCredentialInput(params) {
    const ref = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.value,
        defaults: params.defaults,
    }).ref;
    return {
        path: params.path,
        configured: (0, types_secrets_js_1.hasConfiguredSecretInput)(params.value, params.defaults),
        value: ref ? undefined : (0, exports.trimToUndefined)(params.value),
        refPath: ref ? params.path : undefined,
        hasSecretRef: ref !== null,
    };
}
function createGatewayCredentialPlan(params) {
    const env = params.env ?? process.env;
    const gateway = params.config.gateway;
    const remote = gateway?.remote;
    const defaults = params.defaults ?? params.config.secrets?.defaults;
    const authMode = gateway?.auth?.mode;
    const envToken = (0, exports.trimToUndefined)(env.OPENCLAW_GATEWAY_TOKEN);
    const envPassword = (0, exports.trimToUndefined)(env.OPENCLAW_GATEWAY_PASSWORD);
    const localToken = resolveConfiguredGatewayCredentialInput({
        value: gateway?.auth?.token,
        defaults,
        path: "gateway.auth.token",
    });
    const localPassword = resolveConfiguredGatewayCredentialInput({
        value: gateway?.auth?.password,
        defaults,
        path: "gateway.auth.password",
    });
    const remoteToken = resolveConfiguredGatewayCredentialInput({
        value: remote?.token,
        defaults,
        path: "gateway.remote.token",
    });
    const remotePassword = resolveConfiguredGatewayCredentialInput({
        value: remote?.password,
        defaults,
        path: "gateway.remote.password",
    });
    const localTokenCanWin = authMode !== "password" && authMode !== "none" && authMode !== "trusted-proxy";
    const tokenCanWin = Boolean(envToken || localToken.configured || remoteToken.configured);
    const passwordCanWin = authMode === "password" ||
        (authMode !== "token" && authMode !== "none" && authMode !== "trusted-proxy" && !tokenCanWin);
    const localTokenSurfaceActive = localTokenCanWin &&
        !envToken &&
        (authMode === "token" ||
            (authMode === undefined && !(envPassword || localPassword.configured)));
    const remoteMode = gateway?.mode === "remote";
    const remoteUrlConfigured = Boolean((0, exports.trimToUndefined)(remote?.url));
    const tailscaleRemoteExposure = gateway?.tailscale?.mode === "serve" || gateway?.tailscale?.mode === "funnel";
    const remoteConfiguredSurface = remoteMode || remoteUrlConfigured || tailscaleRemoteExposure;
    const remoteTokenFallbackActive = localTokenCanWin && !envToken && !localToken.configured;
    const remotePasswordFallbackActive = !envPassword && !localPassword.configured && passwordCanWin;
    return {
        configuredMode: gateway?.mode === "remote" ? "remote" : "local",
        authMode,
        envToken,
        envPassword,
        localToken,
        localPassword,
        remoteToken,
        remotePassword,
        localTokenCanWin,
        localPasswordCanWin: passwordCanWin,
        localTokenSurfaceActive,
        tokenCanWin,
        passwordCanWin,
        remoteMode,
        remoteUrlConfigured,
        tailscaleRemoteExposure,
        remoteConfiguredSurface,
        remoteTokenFallbackActive,
        remoteTokenActive: remoteConfiguredSurface || remoteTokenFallbackActive,
        remotePasswordFallbackActive,
        remotePasswordActive: remoteConfiguredSurface || remotePasswordFallbackActive,
    };
}
