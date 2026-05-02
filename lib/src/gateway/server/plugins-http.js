"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldEnforceGatewayAuthForPluginPath = exports.isRegisteredPluginHttpRoutePath = exports.findRegisteredPluginHttpRoute = exports.resolvePluginRoutePathContext = exports.isProtectedPluginRoutePathFromContext = void 0;
exports.createGatewayPluginRequestHandler = createGatewayPluginRequestHandler;
const runtime_js_1 = require("../../plugins/runtime.js");
const gateway_request_scope_js_1 = require("../../plugins/runtime/gateway-request-scope.js");
const client_info_js_1 = require("../protocol/client-info.js");
const index_js_1 = require("../protocol/index.js");
const plugin_route_runtime_scopes_js_1 = require("./plugin-route-runtime-scopes.js");
const path_context_js_1 = require("./plugins-http/path-context.js");
const route_auth_js_1 = require("./plugins-http/route-auth.js");
const route_match_js_1 = require("./plugins-http/route-match.js");
var path_context_js_2 = require("./plugins-http/path-context.js");
Object.defineProperty(exports, "isProtectedPluginRoutePathFromContext", { enumerable: true, get: function () { return path_context_js_2.isProtectedPluginRoutePathFromContext; } });
Object.defineProperty(exports, "resolvePluginRoutePathContext", { enumerable: true, get: function () { return path_context_js_2.resolvePluginRoutePathContext; } });
var route_match_js_2 = require("./plugins-http/route-match.js");
Object.defineProperty(exports, "findRegisteredPluginHttpRoute", { enumerable: true, get: function () { return route_match_js_2.findRegisteredPluginHttpRoute; } });
Object.defineProperty(exports, "isRegisteredPluginHttpRoutePath", { enumerable: true, get: function () { return route_match_js_2.isRegisteredPluginHttpRoutePath; } });
var route_auth_js_2 = require("./plugins-http/route-auth.js");
Object.defineProperty(exports, "shouldEnforceGatewayAuthForPluginPath", { enumerable: true, get: function () { return route_auth_js_2.shouldEnforceGatewayAuthForPluginPath; } });
function createPluginRouteRuntimeClient(scopes) {
    return {
        connect: {
            minProtocol: index_js_1.PROTOCOL_VERSION,
            maxProtocol: index_js_1.PROTOCOL_VERSION,
            client: {
                id: client_info_js_1.GATEWAY_CLIENT_IDS.GATEWAY_CLIENT,
                version: "internal",
                platform: "node",
                mode: client_info_js_1.GATEWAY_CLIENT_MODES.BACKEND,
            },
            role: "operator",
            scopes: [...scopes],
        },
    };
}
function createGatewayPluginRequestHandler(params) {
    const { log } = params;
    return async (req, res, providedPathContext, dispatchContext) => {
        const registry = (0, runtime_js_1.resolveActivePluginHttpRouteRegistry)(params.registry);
        const routes = registry.httpRoutes ?? [];
        if (routes.length === 0) {
            return false;
        }
        const pathContext = providedPathContext ??
            (() => {
                const url = new URL(req.url ?? "/", "http://localhost");
                return (0, path_context_js_1.resolvePluginRoutePathContext)(url.pathname);
            })();
        const matchedRoutes = (0, route_match_js_1.findMatchingPluginHttpRoutes)(registry, pathContext);
        if (matchedRoutes.length === 0) {
            return false;
        }
        const requiresGatewayAuth = (0, route_auth_js_1.matchedPluginRoutesRequireGatewayAuth)(matchedRoutes);
        if (requiresGatewayAuth && dispatchContext?.gatewayAuthSatisfied !== true) {
            log.warn(`plugin http route blocked without gateway auth (${pathContext.canonicalPath})`);
            return false;
        }
        const gatewayRequestAuth = dispatchContext?.gatewayRequestAuth;
        const gatewayRequestOperatorScopes = dispatchContext?.gatewayRequestOperatorScopes;
        // Fail closed before invoking any handlers when matched gateway routes are
        // missing the runtime auth/scope context they require.
        for (const route of matchedRoutes) {
            if (route.auth !== "gateway") {
                continue;
            }
            if (route.gatewayRuntimeScopeSurface === "trusted-operator") {
                if (!gatewayRequestAuth) {
                    log.warn(`plugin http route blocked without caller auth context (${pathContext.canonicalPath})`);
                    return false;
                }
                continue;
            }
            if (gatewayRequestOperatorScopes === undefined) {
                log.warn(`plugin http route blocked without caller scope context (${pathContext.canonicalPath})`);
                return false;
            }
        }
        for (const route of matchedRoutes) {
            let runtimeScopes = [];
            if (route.auth === "gateway") {
                if (route.gatewayRuntimeScopeSurface === "trusted-operator") {
                    runtimeScopes = (0, plugin_route_runtime_scopes_js_1.resolvePluginRouteRuntimeOperatorScopes)(req, gatewayRequestAuth, "trusted-operator");
                }
                else {
                    runtimeScopes = gatewayRequestOperatorScopes;
                }
            }
            const runtimeClient = createPluginRouteRuntimeClient(runtimeScopes);
            try {
                const handled = await (0, gateway_request_scope_js_1.withPluginRuntimeGatewayRequestScope)({
                    client: runtimeClient,
                    isWebchatConnect: () => false,
                }, async () => route.handler(req, res));
                if (handled !== false) {
                    return true;
                }
            }
            catch (err) {
                log.warn(`plugin http route failed (${route.pluginId ?? "unknown"}): ${String(err)}`);
                if (!res.headersSent) {
                    res.statusCode = 500;
                    res.setHeader("Content-Type", "text/plain; charset=utf-8");
                    res.end("Internal Server Error");
                }
                return true;
            }
        }
        return false;
    };
}
