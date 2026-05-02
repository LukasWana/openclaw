"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConfiguredGatewayAuthSecretInput = hasConfiguredGatewayAuthSecretInput;
exports.shouldResolveGatewayAuthSecretRef = shouldResolveGatewayAuthSecretRef;
exports.shouldResolveGatewayTokenSecretRef = shouldResolveGatewayTokenSecretRef;
exports.shouldResolveGatewayPasswordSecretRef = shouldResolveGatewayPasswordSecretRef;
exports.resolveGatewayAuthSecretRefValue = resolveGatewayAuthSecretRefValue;
exports.resolveGatewayTokenSecretRefValue = resolveGatewayTokenSecretRefValue;
exports.resolveGatewayPasswordSecretRefValue = resolveGatewayPasswordSecretRefValue;
exports.resolveGatewayAuthSecretRef = resolveGatewayAuthSecretRef;
exports.resolveGatewayPasswordSecretRef = resolveGatewayPasswordSecretRef;
exports.materializeGatewayAuthSecretRefs = materializeGatewayAuthSecretRefs;
const types_secrets_js_1 = require("../config/types.secrets.js");
const resolve_configured_secret_input_string_js_1 = require("./resolve-configured-secret-input-string.js");
const secret_input_paths_js_1 = require("./secret-input-paths.js");
function hasConfiguredGatewayAuthSecretInput(cfg, path) {
    return (0, types_secrets_js_1.hasConfiguredSecretInput)((0, secret_input_paths_js_1.readGatewaySecretInputValue)(cfg, path), cfg.secrets?.defaults);
}
function shouldResolveGatewayAuthSecretRef(params) {
    const isTokenPath = params.path === "gateway.auth.token";
    const hasPathCandidate = isTokenPath ? params.hasTokenCandidate : params.hasPasswordCandidate;
    if (hasPathCandidate) {
        return false;
    }
    if (params.mode === (isTokenPath ? "token" : "password")) {
        return true;
    }
    if (params.mode === "token" || params.mode === "none" || params.mode === "trusted-proxy") {
        return false;
    }
    if (params.mode === "password") {
        return !isTokenPath;
    }
    return isTokenPath ? !params.hasPasswordCandidate : !params.hasTokenCandidate;
}
function shouldResolveGatewayTokenSecretRef(params) {
    return shouldResolveGatewayAuthSecretRef({
        mode: params.mode,
        path: "gateway.auth.token",
        hasPasswordCandidate: params.hasPasswordCandidate,
        hasTokenCandidate: params.hasTokenCandidate,
    });
}
function shouldResolveGatewayPasswordSecretRef(params) {
    return shouldResolveGatewayAuthSecretRef({
        mode: params.mode,
        path: "gateway.auth.password",
        hasPasswordCandidate: params.hasPasswordCandidate,
        hasTokenCandidate: params.hasTokenCandidate,
    });
}
async function resolveGatewayAuthSecretRefValue(params) {
    if (!params.shouldResolve) {
        return undefined;
    }
    const value = await (0, resolve_configured_secret_input_string_js_1.resolveRequiredConfiguredSecretRefInputString)({
        config: params.cfg,
        env: params.env,
        value: (0, secret_input_paths_js_1.readGatewaySecretInputValue)(params.cfg, params.path),
        path: params.path,
    });
    if (!value) {
        return undefined;
    }
    return value;
}
async function resolveGatewayTokenSecretRefValue(params) {
    return resolveGatewayAuthSecretRefValue({
        cfg: params.cfg,
        env: params.env,
        path: "gateway.auth.token",
        shouldResolve: shouldResolveGatewayTokenSecretRef(params),
    });
}
async function resolveGatewayPasswordSecretRefValue(params) {
    return resolveGatewayAuthSecretRefValue({
        cfg: params.cfg,
        env: params.env,
        path: "gateway.auth.password",
        shouldResolve: shouldResolveGatewayPasswordSecretRef(params),
    });
}
async function resolveGatewayAuthSecretRef(params) {
    var _a;
    const value = await resolveGatewayAuthSecretRefValue(params);
    if (!value) {
        return params.cfg;
    }
    const nextConfig = structuredClone(params.cfg);
    nextConfig.gateway ?? (nextConfig.gateway = {});
    (_a = nextConfig.gateway).auth ?? (_a.auth = {});
    (0, secret_input_paths_js_1.assignResolvedGatewaySecretInput)({
        config: nextConfig,
        path: params.path,
        value,
    });
    return nextConfig;
}
async function resolveGatewayPasswordSecretRef(params) {
    return resolveGatewayAuthSecretRef({
        cfg: params.cfg,
        env: params.env,
        path: "gateway.auth.password",
        shouldResolve: shouldResolveGatewayPasswordSecretRef(params),
    });
}
async function materializeGatewayAuthSecretRefs(params) {
    const cfgWithToken = await resolveGatewayAuthSecretRef({
        cfg: params.cfg,
        env: params.env,
        path: "gateway.auth.token",
        shouldResolve: shouldResolveGatewayTokenSecretRef(params),
    });
    return await resolveGatewayPasswordSecretRef({
        cfg: cfgWithToken,
        env: params.env,
        mode: params.mode,
        hasPasswordCandidate: params.hasPasswordCandidate,
        hasTokenCandidate: params.hasTokenCandidate ||
            hasConfiguredGatewayAuthSecretInput(cfgWithToken, "gateway.auth.token"),
    });
}
