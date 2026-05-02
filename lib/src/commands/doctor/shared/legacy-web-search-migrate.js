"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLegacyWebSearchConfigPaths = listLegacyWebSearchConfigPaths;
exports.normalizeLegacyWebSearchConfig = normalizeLegacyWebSearchConfig;
exports.migrateLegacyWebSearchConfig = migrateLegacyWebSearchConfig;
exports.resolvePluginWebSearchConfig = resolvePluginWebSearchConfig;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const manifest_registry_js_1 = require("../../../plugins/manifest-registry.js");
const legacy_config_record_shared_js_1 = require("./legacy-config-record-shared.js");
const MODERN_SCOPED_WEB_SEARCH_KEYS = new Set(["openaiCodex"]);
// Tavily only ever used the plugin-owned config path, so there is no legacy
// `tools.web.search.tavily.*` shape to migrate.
const NON_MIGRATED_LEGACY_WEB_SEARCH_PROVIDER_IDS = new Set(["tavily"]);
const LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID = "brave";
let legacyWebSearchProviderIdsCache;
let legacyWebSearchProviderIdSetCache;
function getLegacyWebSearchProviderIds() {
    legacyWebSearchProviderIdsCache ?? (legacyWebSearchProviderIdsCache = (0, manifest_registry_js_1.loadPluginManifestRegistry)({ cache: true })
        .plugins.filter((plugin) => plugin.origin === "bundled")
        .flatMap((plugin) => plugin.contracts?.webSearchProviders ?? [])
        .filter((providerId) => !NON_MIGRATED_LEGACY_WEB_SEARCH_PROVIDER_IDS.has(providerId))
        .toSorted((left, right) => left.localeCompare(right)));
    return legacyWebSearchProviderIdsCache;
}
function getLegacyWebSearchProviderIdSet() {
    legacyWebSearchProviderIdSetCache ?? (legacyWebSearchProviderIdSetCache = new Set(getLegacyWebSearchProviderIds()));
    return legacyWebSearchProviderIdSetCache;
}
function resolveLegacySearchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return undefined;
    }
    const tools = (0, legacy_config_record_shared_js_1.isRecord)(raw.tools) ? raw.tools : undefined;
    const web = (0, legacy_config_record_shared_js_1.isRecord)(tools?.web) ? tools.web : undefined;
    return (0, legacy_config_record_shared_js_1.isRecord)(web?.search) ? web.search : undefined;
}
function copyLegacyProviderConfig(search, providerKey) {
    const current = search[providerKey];
    return (0, legacy_config_record_shared_js_1.isRecord)(current) ? (0, legacy_config_record_shared_js_1.cloneRecord)(current) : undefined;
}
function hasMappedLegacyWebSearchConfig(raw) {
    const search = resolveLegacySearchConfig(raw);
    if (!search) {
        return false;
    }
    if ((0, legacy_config_record_shared_js_1.hasOwnKey)(search, "apiKey")) {
        return true;
    }
    return getLegacyWebSearchProviderIds().some((providerId) => (0, legacy_config_record_shared_js_1.isRecord)(search[providerId]));
}
function resolveLegacyGlobalWebSearchMigration(search) {
    const legacyProviderConfig = copyLegacyProviderConfig(search, LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID);
    const payload = legacyProviderConfig ?? {};
    const hasLegacyApiKey = (0, legacy_config_record_shared_js_1.hasOwnKey)(search, "apiKey");
    if (hasLegacyApiKey) {
        payload.apiKey = search.apiKey;
    }
    if (Object.keys(payload).length === 0) {
        return null;
    }
    const pluginId = (0, manifest_registry_js_1.resolveManifestContractOwnerPluginId)({
        contract: "webSearchProviders",
        value: LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID,
        origin: "bundled",
    }) ?? LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID;
    return {
        pluginId,
        payload,
        legacyPath: hasLegacyApiKey
            ? "tools.web.search.apiKey"
            : `tools.web.search.${LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID}`,
        targetPath: hasLegacyApiKey && !legacyProviderConfig
            ? `plugins.entries.${pluginId}.config.webSearch.apiKey`
            : `plugins.entries.${pluginId}.config.webSearch`,
    };
}
function migratePluginWebSearchConfig(params) {
    const plugins = (0, legacy_config_record_shared_js_1.ensureRecord)(params.root, "plugins");
    const entries = (0, legacy_config_record_shared_js_1.ensureRecord)(plugins, "entries");
    const entry = (0, legacy_config_record_shared_js_1.ensureRecord)(entries, params.pluginId);
    const config = (0, legacy_config_record_shared_js_1.ensureRecord)(entry, "config");
    const hadEnabled = entry.enabled !== undefined;
    const existing = (0, legacy_config_record_shared_js_1.isRecord)(config.webSearch) ? (0, legacy_config_record_shared_js_1.cloneRecord)(config.webSearch) : undefined;
    if (!hadEnabled) {
        entry.enabled = true;
    }
    if (!existing) {
        config.webSearch = (0, legacy_config_record_shared_js_1.cloneRecord)(params.payload);
        params.changes.push(`Moved ${params.legacyPath} → ${params.targetPath}.`);
        return;
    }
    const merged = (0, legacy_config_record_shared_js_1.cloneRecord)(existing);
    (0, legacy_shared_js_1.mergeMissing)(merged, params.payload);
    const changed = JSON.stringify(merged) !== JSON.stringify(existing) || !hadEnabled;
    config.webSearch = merged;
    if (changed) {
        params.changes.push(`Merged ${params.legacyPath} → ${params.targetPath} (filled missing fields from legacy; kept explicit plugin config values).`);
        return;
    }
    params.changes.push(`Removed ${params.legacyPath} (${params.targetPath} already set).`);
}
function listLegacyWebSearchConfigPaths(raw) {
    const search = resolveLegacySearchConfig(raw);
    if (!search) {
        return [];
    }
    const paths = [];
    if ("apiKey" in search) {
        paths.push("tools.web.search.apiKey");
    }
    for (const providerId of getLegacyWebSearchProviderIds()) {
        const scoped = search[providerId];
        if ((0, legacy_config_record_shared_js_1.isRecord)(scoped)) {
            for (const key of Object.keys(scoped)) {
                paths.push(`tools.web.search.${providerId}.${key}`);
            }
        }
    }
    return paths;
}
function normalizeLegacyWebSearchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return raw;
    }
    const search = resolveLegacySearchConfig(raw);
    if (!search) {
        return raw;
    }
    return normalizeLegacyWebSearchConfigRecord(raw).config;
}
function migrateLegacyWebSearchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return { config: raw, changes: [] };
    }
    if (!hasMappedLegacyWebSearchConfig(raw)) {
        return { config: raw, changes: [] };
    }
    return normalizeLegacyWebSearchConfigRecord(raw);
}
function normalizeLegacyWebSearchConfigRecord(raw) {
    const nextRoot = (0, legacy_config_record_shared_js_1.cloneRecord)(raw);
    const tools = (0, legacy_config_record_shared_js_1.ensureRecord)(nextRoot, "tools");
    const web = (0, legacy_config_record_shared_js_1.ensureRecord)(tools, "web");
    const search = resolveLegacySearchConfig(nextRoot);
    if (!search) {
        return { config: raw, changes: [] };
    }
    const nextSearch = {};
    const changes = [];
    for (const [key, value] of Object.entries(search)) {
        if (key === "apiKey") {
            continue;
        }
        if (getLegacyWebSearchProviderIdSet().has(key) && (0, legacy_config_record_shared_js_1.isRecord)(value)) {
            continue;
        }
        if (MODERN_SCOPED_WEB_SEARCH_KEYS.has(key) || !(0, legacy_config_record_shared_js_1.isRecord)(value)) {
            nextSearch[key] = value;
        }
    }
    web.search = nextSearch;
    const globalSearchMigration = resolveLegacyGlobalWebSearchMigration(search);
    if (globalSearchMigration) {
        migratePluginWebSearchConfig({
            root: nextRoot,
            legacyPath: globalSearchMigration.legacyPath,
            targetPath: globalSearchMigration.targetPath,
            pluginId: globalSearchMigration.pluginId,
            payload: globalSearchMigration.payload,
            changes,
        });
    }
    for (const providerId of getLegacyWebSearchProviderIds()) {
        if (providerId === LEGACY_GLOBAL_WEB_SEARCH_PROVIDER_ID) {
            continue;
        }
        const scoped = copyLegacyProviderConfig(search, providerId);
        if (!scoped || Object.keys(scoped).length === 0) {
            continue;
        }
        const pluginId = (0, manifest_registry_js_1.resolveManifestContractOwnerPluginId)({
            contract: "webSearchProviders",
            value: providerId,
            origin: "bundled",
        });
        if (!pluginId) {
            continue;
        }
        migratePluginWebSearchConfig({
            root: nextRoot,
            legacyPath: `tools.web.search.${providerId}`,
            targetPath: `plugins.entries.${pluginId}.config.webSearch`,
            pluginId,
            payload: scoped,
            changes,
        });
    }
    return { config: nextRoot, changes };
}
function resolvePluginWebSearchConfig(config, pluginId) {
    const pluginConfig = config?.plugins?.entries?.[pluginId]?.config;
    if (!(0, legacy_config_record_shared_js_1.isRecord)(pluginConfig)) {
        return undefined;
    }
    const webSearch = pluginConfig.webSearch;
    return (0, legacy_config_record_shared_js_1.isRecord)(webSearch) ? webSearch : undefined;
}
