"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLegacyWebFetchConfigPaths = listLegacyWebFetchConfigPaths;
exports.normalizeLegacyWebFetchConfig = normalizeLegacyWebFetchConfig;
exports.migrateLegacyWebFetchConfig = migrateLegacyWebFetchConfig;
exports.resolvePluginWebFetchConfig = resolvePluginWebFetchConfig;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const legacy_config_record_shared_js_1 = require("./legacy-config-record-shared.js");
const DANGEROUS_RECORD_KEYS = new Set(["__proto__", "prototype", "constructor"]);
function resolveLegacyFetchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return undefined;
    }
    const tools = (0, legacy_config_record_shared_js_1.isRecord)(raw.tools) ? raw.tools : undefined;
    const web = (0, legacy_config_record_shared_js_1.isRecord)(tools?.web) ? tools.web : undefined;
    return (0, legacy_config_record_shared_js_1.isRecord)(web?.fetch) ? web.fetch : undefined;
}
function copyLegacyFirecrawlFetchConfig(fetch) {
    const current = fetch.firecrawl;
    if (!(0, legacy_config_record_shared_js_1.isRecord)(current)) {
        return undefined;
    }
    const next = (0, legacy_config_record_shared_js_1.cloneRecord)(current);
    delete next.enabled;
    return next;
}
function hasMappedLegacyWebFetchConfig(raw) {
    const fetch = resolveLegacyFetchConfig(raw);
    if (!fetch) {
        return false;
    }
    return (0, legacy_config_record_shared_js_1.isRecord)(fetch.firecrawl);
}
function migratePluginWebFetchConfig(params) {
    const plugins = (0, legacy_config_record_shared_js_1.ensureRecord)(params.root, "plugins");
    const entries = (0, legacy_config_record_shared_js_1.ensureRecord)(plugins, "entries");
    const entry = (0, legacy_config_record_shared_js_1.ensureRecord)(entries, "firecrawl");
    const config = (0, legacy_config_record_shared_js_1.ensureRecord)(entry, "config");
    const hadEnabled = entry.enabled !== undefined;
    const existing = (0, legacy_config_record_shared_js_1.isRecord)(config.webFetch) ? (0, legacy_config_record_shared_js_1.cloneRecord)(config.webFetch) : undefined;
    if (!hadEnabled) {
        entry.enabled = true;
    }
    if (!existing) {
        config.webFetch = (0, legacy_config_record_shared_js_1.cloneRecord)(params.payload);
        params.changes.push("Moved tools.web.fetch.firecrawl → plugins.entries.firecrawl.config.webFetch.");
        return;
    }
    const merged = (0, legacy_config_record_shared_js_1.cloneRecord)(existing);
    (0, legacy_shared_js_1.mergeMissing)(merged, params.payload);
    const changed = JSON.stringify(merged) !== JSON.stringify(existing) || !hadEnabled;
    config.webFetch = merged;
    if (changed) {
        params.changes.push("Merged tools.web.fetch.firecrawl → plugins.entries.firecrawl.config.webFetch (filled missing fields from legacy; kept explicit plugin config values).");
        return;
    }
    params.changes.push("Removed tools.web.fetch.firecrawl (plugins.entries.firecrawl.config.webFetch already set).");
}
function listLegacyWebFetchConfigPaths(raw) {
    const fetch = resolveLegacyFetchConfig(raw);
    const firecrawl = fetch ? copyLegacyFirecrawlFetchConfig(fetch) : undefined;
    if (!firecrawl) {
        return [];
    }
    return Object.keys(firecrawl).map((key) => `tools.web.fetch.firecrawl.${key}`);
}
function normalizeLegacyWebFetchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return raw;
    }
    const fetch = resolveLegacyFetchConfig(raw);
    if (!fetch) {
        return raw;
    }
    return normalizeLegacyWebFetchConfigRecord(raw).config;
}
function migrateLegacyWebFetchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw) || !hasMappedLegacyWebFetchConfig(raw)) {
        return { config: raw, changes: [] };
    }
    return normalizeLegacyWebFetchConfigRecord(raw);
}
function normalizeLegacyWebFetchConfigRecord(raw) {
    const nextRoot = structuredClone(raw);
    const tools = (0, legacy_config_record_shared_js_1.ensureRecord)(nextRoot, "tools");
    const web = (0, legacy_config_record_shared_js_1.ensureRecord)(tools, "web");
    const fetch = resolveLegacyFetchConfig(nextRoot);
    if (!fetch) {
        return { config: raw, changes: [] };
    }
    const nextFetch = {};
    for (const [key, value] of Object.entries(fetch)) {
        if (key === "firecrawl" && (0, legacy_config_record_shared_js_1.isRecord)(value)) {
            continue;
        }
        if (DANGEROUS_RECORD_KEYS.has(key)) {
            continue;
        }
        nextFetch[key] = value;
    }
    web.fetch = nextFetch;
    const firecrawl = copyLegacyFirecrawlFetchConfig(fetch);
    const changes = [];
    if (firecrawl && Object.keys(firecrawl).length > 0) {
        migratePluginWebFetchConfig({
            root: nextRoot,
            payload: firecrawl,
            changes,
        });
    }
    else if ((0, legacy_config_record_shared_js_1.hasOwnKey)(fetch, "firecrawl")) {
        changes.push("Removed empty tools.web.fetch.firecrawl.");
    }
    return { config: nextRoot, changes };
}
function resolvePluginWebFetchConfig(config, pluginId) {
    const pluginConfig = config?.plugins?.entries?.[pluginId]?.config;
    if (!(0, legacy_config_record_shared_js_1.isRecord)(pluginConfig)) {
        return undefined;
    }
    return (0, legacy_config_record_shared_js_1.isRecord)(pluginConfig.webFetch) ? pluginConfig.webFetch : undefined;
}
