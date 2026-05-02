"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prefixMatchPath = prefixMatchPath;
exports.isProtectedPluginRoutePathFromContext = isProtectedPluginRoutePathFromContext;
exports.resolvePluginRoutePathContext = resolvePluginRoutePathContext;
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const security_path_js_1 = require("../../security-path.js");
function normalizeProtectedPrefix(prefix) {
    const collapsed = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(prefix).replace(/\/{2,}/g, "/");
    if (collapsed.length <= 1) {
        return collapsed || "/";
    }
    return collapsed.replace(/\/+$/, "");
}
function prefixMatchPath(pathname, prefix) {
    return (pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname.startsWith(`${prefix}%`));
}
const NORMALIZED_PROTECTED_PLUGIN_ROUTE_PREFIXES = security_path_js_1.PROTECTED_PLUGIN_ROUTE_PREFIXES.map(normalizeProtectedPrefix);
function isProtectedPluginRoutePathFromContext(context) {
    if (context.candidates.some((candidate) => NORMALIZED_PROTECTED_PLUGIN_ROUTE_PREFIXES.some((prefix) => prefixMatchPath(candidate, prefix)))) {
        return true;
    }
    if (!context.malformedEncoding) {
        return false;
    }
    return NORMALIZED_PROTECTED_PLUGIN_ROUTE_PREFIXES.some((prefix) => prefixMatchPath(context.rawNormalizedPath, prefix));
}
function resolvePluginRoutePathContext(pathname) {
    const canonical = (0, security_path_js_1.canonicalizePathForSecurity)(pathname);
    return {
        pathname,
        canonicalPath: canonical.canonicalPath,
        candidates: canonical.candidates,
        malformedEncoding: canonical.malformedEncoding,
        decodePassLimitReached: canonical.decodePassLimitReached,
        rawNormalizedPath: canonical.rawNormalizedPath,
    };
}
