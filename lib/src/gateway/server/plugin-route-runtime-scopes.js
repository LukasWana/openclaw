"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginRouteRuntimeOperatorScopes = resolvePluginRouteRuntimeOperatorScopes;
const http_utils_js_1 = require("../http-utils.js");
const method_scopes_js_1 = require("../method-scopes.js");
function resolvePluginRouteRuntimeOperatorScopes(req, requestAuth, surface = "write-default") {
    if (surface === "trusted-operator") {
        if (!requestAuth.trustDeclaredOperatorScopes) {
            return [...method_scopes_js_1.CLI_DEFAULT_OPERATOR_SCOPES];
        }
        return (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, requestAuth);
    }
    if (requestAuth.authMethod !== "trusted-proxy") {
        return [method_scopes_js_1.WRITE_SCOPE];
    }
    if ((0, http_utils_js_1.getHeader)(req, "x-openclaw-scopes") === undefined) {
        return [method_scopes_js_1.WRITE_SCOPE];
    }
    return (0, http_utils_js_1.resolveTrustedHttpOperatorScopes)(req, requestAuth);
}
