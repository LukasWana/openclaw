"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchedPluginRoutesRequireGatewayAuth = matchedPluginRoutesRequireGatewayAuth;
exports.shouldEnforceGatewayAuthForPluginPath = shouldEnforceGatewayAuthForPluginPath;
const path_context_js_1 = require("./path-context.js");
const route_match_js_1 = require("./route-match.js");
function matchedPluginRoutesRequireGatewayAuth(routes) {
    return routes.some((route) => route.auth === "gateway");
}
function shouldEnforceGatewayAuthForPluginPath(registry, pathnameOrContext) {
    const pathContext = typeof pathnameOrContext === "string"
        ? (0, path_context_js_1.resolvePluginRoutePathContext)(pathnameOrContext)
        : pathnameOrContext;
    if (pathContext.malformedEncoding || pathContext.decodePassLimitReached) {
        return true;
    }
    if ((0, path_context_js_1.isProtectedPluginRoutePathFromContext)(pathContext)) {
        return true;
    }
    return matchedPluginRoutesRequireGatewayAuth((0, route_match_js_1.findMatchingPluginHttpRoutes)(registry, pathContext));
}
