"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledWebSearchProvidersFromPublicArtifacts = resolveBundledWebSearchProvidersFromPublicArtifacts;
exports.resolveBundledWebFetchProvidersFromPublicArtifacts = resolveBundledWebFetchProvidersFromPublicArtifacts;
const node_path_1 = __importDefault(require("node:path"));
const manifest_registry_js_1 = require("./manifest-registry.js");
const web_fetch_providers_shared_js_1 = require("./web-fetch-providers.shared.js");
const web_provider_public_artifacts_explicit_js_1 = require("./web-provider-public-artifacts.explicit.js");
const web_provider_resolution_shared_js_1 = require("./web-provider-resolution-shared.js");
const web_search_providers_shared_js_1 = require("./web-search-providers.shared.js");
function resolveBundledCandidatePluginIds(params) {
    if (params.onlyPluginIds && params.onlyPluginIds.length > 0) {
        return [...new Set(params.onlyPluginIds)].toSorted((left, right) => left.localeCompare(right));
    }
    const resolvedConfig = params.contract === "webSearchProviders"
        ? (0, web_search_providers_shared_js_1.resolveBundledWebSearchResolutionConfig)(params).config
        : (0, web_fetch_providers_shared_js_1.resolveBundledWebFetchResolutionConfig)(params).config;
    return ((0, web_provider_resolution_shared_js_1.resolveManifestDeclaredWebProviderCandidatePluginIds)({
        contract: params.contract,
        configKey: params.configKey,
        config: resolvedConfig,
        workspaceDir: params.workspaceDir,
        env: params.env,
        onlyPluginIds: params.onlyPluginIds,
        origin: "bundled",
    }) ?? []);
}
function resolveBundledManifestRecordsByPluginId(params) {
    const allowedPluginIds = new Set(params.onlyPluginIds);
    return new Map((0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    })
        .plugins.filter((record) => record.origin === "bundled" && allowedPluginIds.has(record.id))
        .map((record) => [record.id, record]));
}
function resolveBundledWebSearchProvidersFromPublicArtifacts(params) {
    const pluginIds = resolveBundledCandidatePluginIds({
        contract: "webSearchProviders",
        configKey: "webSearch",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        bundledAllowlistCompat: params.bundledAllowlistCompat,
        onlyPluginIds: params.onlyPluginIds,
    });
    if (pluginIds.length === 0) {
        return [];
    }
    const directProviders = (0, web_provider_public_artifacts_explicit_js_1.resolveBundledExplicitWebSearchProvidersFromPublicArtifacts)({
        onlyPluginIds: pluginIds,
    });
    if (directProviders) {
        return directProviders;
    }
    const recordsByPluginId = resolveBundledManifestRecordsByPluginId({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        onlyPluginIds: pluginIds,
    });
    const providers = [];
    for (const pluginId of pluginIds) {
        const record = recordsByPluginId.get(pluginId);
        if (!record) {
            return null;
        }
        const loadedProviders = (0, web_provider_public_artifacts_explicit_js_1.loadBundledWebSearchProviderEntriesFromDir)({
            dirName: node_path_1.default.basename(record.rootDir),
            pluginId,
        });
        if (!loadedProviders) {
            return null;
        }
        providers.push(...loadedProviders);
    }
    return providers;
}
function resolveBundledWebFetchProvidersFromPublicArtifacts(params) {
    const pluginIds = resolveBundledCandidatePluginIds({
        contract: "webFetchProviders",
        configKey: "webFetch",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        bundledAllowlistCompat: params.bundledAllowlistCompat,
        onlyPluginIds: params.onlyPluginIds,
    });
    if (pluginIds.length === 0) {
        return [];
    }
    const directProviders = (0, web_provider_public_artifacts_explicit_js_1.resolveBundledExplicitWebFetchProvidersFromPublicArtifacts)({
        onlyPluginIds: pluginIds,
    });
    if (directProviders) {
        return directProviders;
    }
    const recordsByPluginId = resolveBundledManifestRecordsByPluginId({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        onlyPluginIds: pluginIds,
    });
    const providers = [];
    for (const pluginId of pluginIds) {
        const record = recordsByPluginId.get(pluginId);
        if (!record) {
            return null;
        }
        const loadedProviders = (0, web_provider_public_artifacts_explicit_js_1.loadBundledWebFetchProviderEntriesFromDir)({
            dirName: node_path_1.default.basename(record.rootDir),
            pluginId,
        });
        if (!loadedProviders) {
            return null;
        }
        providers.push(...loadedProviders);
    }
    return providers;
}
