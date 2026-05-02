"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.doPluginHttpRoutesOverlap = doPluginHttpRoutesOverlap;
exports.findOverlappingPluginHttpRoute = findOverlappingPluginHttpRoute;
const security_path_js_1 = require("../gateway/security-path.js");
function prefixMatchPath(pathname, prefix) {
    return (pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname.startsWith(`${prefix}%`));
}
function doPluginHttpRoutesOverlap(a, b) {
    const aPath = (0, security_path_js_1.canonicalizePathVariant)(a.path);
    const bPath = (0, security_path_js_1.canonicalizePathVariant)(b.path);
    if (a.match === "exact" && b.match === "exact") {
        return aPath === bPath;
    }
    if (a.match === "prefix" && b.match === "prefix") {
        return prefixMatchPath(aPath, bPath) || prefixMatchPath(bPath, aPath);
    }
    const prefixRoute = a.match === "prefix" ? a : b;
    const exactRoute = a.match === "exact" ? a : b;
    return prefixMatchPath((0, security_path_js_1.canonicalizePathVariant)(exactRoute.path), (0, security_path_js_1.canonicalizePathVariant)(prefixRoute.path));
}
function findOverlappingPluginHttpRoute(routes, candidate) {
    return routes.find((route) => doPluginHttpRoutesOverlap(route, candidate));
}
