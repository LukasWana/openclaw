"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolvePluginSetupCliBackendRuntime = resolvePluginSetupCliBackendRuntime;
const node_module_1 = require("node:module");
const provider_id_js_1 = require("../agents/provider-id.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
const setup_descriptors_js_1 = require("./setup-descriptors.js");
const require = (0, node_module_1.createRequire)(import.meta.url);
const SETUP_REGISTRY_RUNTIME_CANDIDATES = ["./setup-registry.js", "./setup-registry.ts"];
let setupRegistryRuntimeModule;
let bundledSetupCliBackendsCache;
exports.__testing = {
    resetRuntimeState() {
        setupRegistryRuntimeModule = undefined;
        bundledSetupCliBackendsCache = undefined;
    },
    setRuntimeModuleForTest(module) {
        setupRegistryRuntimeModule = module;
    },
};
function resolveBundledSetupCliBackends() {
    if (bundledSetupCliBackendsCache) {
        return bundledSetupCliBackendsCache;
    }
    bundledSetupCliBackendsCache = (0, manifest_registry_js_1.loadPluginManifestRegistry)({ cache: true }).plugins.flatMap((plugin) => {
        if (plugin.origin !== "bundled") {
            return [];
        }
        const backendIds = (0, setup_descriptors_js_1.listSetupCliBackendIds)(plugin);
        if (backendIds.length === 0) {
            return [];
        }
        return backendIds.map((backendId) => ({
            pluginId: plugin.id,
            backend: { id: backendId },
        }));
    });
    return bundledSetupCliBackendsCache;
}
function loadSetupRegistryRuntime() {
    if (setupRegistryRuntimeModule !== undefined) {
        return setupRegistryRuntimeModule;
    }
    for (const candidate of SETUP_REGISTRY_RUNTIME_CANDIDATES) {
        try {
            setupRegistryRuntimeModule = require(candidate);
            return setupRegistryRuntimeModule;
        }
        catch {
            // Try source/runtime candidates in order.
        }
    }
    return null;
}
function resolvePluginSetupCliBackendRuntime(params) {
    const normalized = (0, provider_id_js_1.normalizeProviderId)(params.backend);
    const runtime = loadSetupRegistryRuntime();
    if (runtime !== null) {
        return runtime.resolvePluginSetupCliBackend(params);
    }
    return resolveBundledSetupCliBackends().find((entry) => (0, provider_id_js_1.normalizeProviderId)(entry.backend.id) === normalized);
}
