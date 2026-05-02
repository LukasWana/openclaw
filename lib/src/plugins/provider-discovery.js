"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePluginDiscoveryProviders = resolvePluginDiscoveryProviders;
exports.groupPluginDiscoveryProvidersByOrder = groupPluginDiscoveryProvidersByOrder;
exports.normalizePluginDiscoveryResult = normalizePluginDiscoveryResult;
exports.runProviderCatalog = runProviderCatalog;
const model_selection_js_1 = require("../agents/model-selection.js");
const DISCOVERY_ORDER = ["simple", "profile", "paired", "late"];
let providerRuntimePromise;
function loadProviderRuntime() {
    providerRuntimePromise ?? (providerRuntimePromise = Promise.resolve().then(() => __importStar(require("./provider-discovery.runtime.js"))));
    return providerRuntimePromise;
}
function resolveProviderCatalogHook(provider) {
    return provider.catalog ?? provider.discovery;
}
async function resolvePluginDiscoveryProviders(params) {
    return (await loadProviderRuntime())
        .resolvePluginDiscoveryProvidersRuntime(params)
        .filter((provider) => resolveProviderCatalogHook(provider));
}
function groupPluginDiscoveryProvidersByOrder(providers) {
    const grouped = {
        simple: [],
        profile: [],
        paired: [],
        late: [],
    };
    for (const provider of providers) {
        const order = resolveProviderCatalogHook(provider)?.order ?? "late";
        grouped[order].push(provider);
    }
    for (const order of DISCOVERY_ORDER) {
        grouped[order].sort((a, b) => a.label.localeCompare(b.label));
    }
    return grouped;
}
function normalizePluginDiscoveryResult(params) {
    const result = params.result;
    if (!result) {
        return {};
    }
    if ("provider" in result) {
        const normalized = {};
        for (const providerId of [
            params.provider.id,
            ...(params.provider.aliases ?? []),
            ...(params.provider.hookAliases ?? []),
        ]) {
            const normalizedKey = (0, model_selection_js_1.normalizeProviderId)(providerId);
            if (!normalizedKey) {
                continue;
            }
            normalized[normalizedKey] = result.provider;
        }
        return normalized;
    }
    const normalized = {};
    for (const [key, value] of Object.entries(result.providers)) {
        const normalizedKey = (0, model_selection_js_1.normalizeProviderId)(key);
        if (!normalizedKey || !value) {
            continue;
        }
        normalized[normalizedKey] = value;
    }
    return normalized;
}
function runProviderCatalog(params) {
    return resolveProviderCatalogHook(params.provider)?.run({
        config: params.config,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
        env: params.env,
        resolveProviderApiKey: params.resolveProviderApiKey,
        resolveProviderAuth: params.resolveProviderAuth,
    });
}
