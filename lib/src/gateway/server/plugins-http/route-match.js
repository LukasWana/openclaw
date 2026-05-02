"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.doesPluginRouteMatchPath = doesPluginRouteMatchPath;
exports.findMatchingPluginHttpRoutes = findMatchingPluginHttpRoutes;
exports.findRegisteredPluginHttpRoute = findRegisteredPluginHttpRoute;
exports.isRegisteredPluginHttpRoutePath = isRegisteredPluginHttpRoutePath;
const security_path_js_1 = require("../../security-path.js");
const path_context_js_1 = require("./path-context.js");
function doesPluginRouteMatchPath(route, context) {
    const routeCanonicalPath = (0, security_path_js_1.canonicalizePathVariant)(route.path);
    if (route.match === "prefix") {
        return context.candidates.some((candidate) => (0, path_context_js_1.prefixMatchPath)(candidate, routeCanonicalPath));
    }
    return context.candidates.some((candidate) => candidate === routeCanonicalPath);
}
function findMatchingPluginHttpRoutes(registry, context) {
    const routes = registry.httpRoutes ?? [];
    if (routes.length === 0) {
        return [];
    }
    const exactMatches = [];
    const prefixMatches = [];
    for (const route of routes) {
        if (!doesPluginRouteMatchPath(route, context)) {
            continue;
        }
        if (route.match === "prefix") {
            prefixMatches.push(route);
        }
        else {
            exactMatches.push(route);
        }
    }
    exactMatches.sort((a, b) => b.path.length - a.path.length);
    prefixMatches.sort((a, b) => b.path.length - a.path.length);
    return [...exactMatches, ...prefixMatches];
}
function findRegisteredPluginHttpRoute(registry, pathname) {
    const pathContext = (0, path_context_js_1.resolvePluginRoutePathContext)(pathname);
    return findMatchingPluginHttpRoutes(registry, pathContext)[0];
}
function isRegisteredPluginHttpRoutePath(registry, pathname) {
    return findRegisteredPluginHttpRoute(registry, pathname) !== undefined;
}
