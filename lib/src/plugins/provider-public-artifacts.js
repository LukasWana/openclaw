"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearBundledProviderPolicySurfaceCache = clearBundledProviderPolicySurfaceCache;
exports.resolveBundledProviderPolicySurface = resolveBundledProviderPolicySurface;
const provider_id_js_1 = require("../agents/provider-id.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
const public_surface_loader_js_1 = require("./public-surface-loader.js");
const PROVIDER_POLICY_ARTIFACT_CANDIDATES = ["provider-policy-api.js"];
const bundledProviderPolicySurfaceCache = new Map();
function buildProviderPolicySurfaceCacheKey(providerId) {
    const bundledPluginsDir = (0, bundled_dir_js_1.resolveBundledPluginsDir)();
    return `${providerId}::${bundledPluginsDir ?? "<default>"}`;
}
function hasProviderPolicyHook(mod) {
    return (typeof mod.normalizeConfig === "function" ||
        typeof mod.applyConfigDefaults === "function" ||
        typeof mod.resolveConfigApiKey === "function");
}
function tryLoadBundledProviderPolicySurface(pluginId) {
    for (const artifactBasename of PROVIDER_POLICY_ARTIFACT_CANDIDATES) {
        try {
            const mod = (0, public_surface_loader_js_1.loadBundledPluginPublicArtifactModuleSync)({
                dirName: pluginId,
                artifactBasename,
            });
            if (hasProviderPolicyHook(mod)) {
                return mod;
            }
        }
        catch (error) {
            if (error instanceof Error &&
                error.message.startsWith("Unable to resolve bundled plugin public surface ")) {
                continue;
            }
            throw error;
        }
    }
    return null;
}
function clearBundledProviderPolicySurfaceCache() {
    bundledProviderPolicySurfaceCache.clear();
}
function resolveBundledProviderPolicySurface(providerId) {
    const normalizedProviderId = (0, provider_id_js_1.normalizeProviderId)(providerId);
    if (!normalizedProviderId) {
        return null;
    }
    const cacheKey = buildProviderPolicySurfaceCacheKey(normalizedProviderId);
    if (bundledProviderPolicySurfaceCache.has(cacheKey)) {
        return bundledProviderPolicySurfaceCache.get(cacheKey) ?? null;
    }
    const surface = tryLoadBundledProviderPolicySurface(normalizedProviderId);
    if (surface) {
        bundledProviderPolicySurfaceCache.set(cacheKey, surface);
        return surface;
    }
    bundledProviderPolicySurfaceCache.set(cacheKey, null);
    return null;
}
