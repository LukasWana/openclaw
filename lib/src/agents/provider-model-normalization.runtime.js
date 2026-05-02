"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProviderModelIdWithRuntime = normalizeProviderModelIdWithRuntime;
const node_module_1 = require("node:module");
const require = (0, node_module_1.createRequire)(import.meta.url);
const PROVIDER_RUNTIME_CANDIDATES = [
    "../plugins/provider-runtime.js",
    "../plugins/provider-runtime.ts",
];
let providerRuntimeModule;
function loadProviderRuntime() {
    if (providerRuntimeModule) {
        return providerRuntimeModule;
    }
    for (const candidate of PROVIDER_RUNTIME_CANDIDATES) {
        try {
            providerRuntimeModule = require(candidate);
            return providerRuntimeModule;
        }
        catch {
            // Try source/runtime candidates in order.
        }
    }
    return null;
}
function normalizeProviderModelIdWithRuntime(params) {
    return loadProviderRuntime()?.normalizeProviderModelIdWithPlugin(params);
}
