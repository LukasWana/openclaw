"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLegacyXSearchConfigPaths = listLegacyXSearchConfigPaths;
exports.migrateLegacyXSearchConfig = migrateLegacyXSearchConfig;
const legacy_config_record_shared_js_1 = require("./legacy-config-record-shared.js");
const XAI_PLUGIN_ID = "xai";
const X_SEARCH_LEGACY_PATH = "tools.web.x_search";
const XAI_WEB_SEARCH_PLUGIN_KEY_PATH = `plugins.entries.${XAI_PLUGIN_ID}.config.webSearch.apiKey`;
function cloneRecord(value) {
    if (!value) {
        return value;
    }
    return { ...value };
}
function ensureRecord(target, key) {
    const current = target[key];
    if ((0, legacy_config_record_shared_js_1.isRecord)(current)) {
        return current;
    }
    const next = {};
    target[key] = next;
    return next;
}
function resolveLegacyXSearchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return undefined;
    }
    const tools = (0, legacy_config_record_shared_js_1.isRecord)(raw.tools) ? raw.tools : undefined;
    const web = (0, legacy_config_record_shared_js_1.isRecord)(tools?.web) ? tools.web : undefined;
    return (0, legacy_config_record_shared_js_1.isRecord)(web?.x_search) ? web.x_search : undefined;
}
function resolveLegacyXSearchAuth(legacy) {
    return legacy.apiKey;
}
function listLegacyXSearchConfigPaths(raw) {
    const legacy = resolveLegacyXSearchConfig(raw);
    if (!legacy || !Object.prototype.hasOwnProperty.call(legacy, "apiKey")) {
        return [];
    }
    return [`${X_SEARCH_LEGACY_PATH}.apiKey`];
}
function migrateLegacyXSearchConfig(raw) {
    if (!(0, legacy_config_record_shared_js_1.isRecord)(raw)) {
        return { config: raw, changes: [] };
    }
    const legacy = resolveLegacyXSearchConfig(raw);
    if (!legacy || !Object.prototype.hasOwnProperty.call(legacy, "apiKey")) {
        return { config: raw, changes: [] };
    }
    const nextRoot = structuredClone(raw);
    const tools = ensureRecord(nextRoot, "tools");
    const web = ensureRecord(tools, "web");
    const nextLegacy = cloneRecord(legacy) ?? {};
    delete nextLegacy.apiKey;
    if (Object.keys(nextLegacy).length === 0) {
        delete web.x_search;
    }
    else {
        web.x_search = nextLegacy;
    }
    const plugins = ensureRecord(nextRoot, "plugins");
    const entries = ensureRecord(plugins, "entries");
    const entry = ensureRecord(entries, XAI_PLUGIN_ID);
    const hadEnabled = entry.enabled !== undefined;
    if (!hadEnabled) {
        entry.enabled = true;
    }
    const config = ensureRecord(entry, "config");
    const auth = resolveLegacyXSearchAuth(legacy);
    const changes = [];
    if (auth !== undefined) {
        const existingWebSearch = (0, legacy_config_record_shared_js_1.isRecord)(config.webSearch)
            ? cloneRecord(config.webSearch)
            : undefined;
        if (!existingWebSearch) {
            config.webSearch = { apiKey: auth };
            changes.push(`Moved ${X_SEARCH_LEGACY_PATH}.apiKey → ${XAI_WEB_SEARCH_PLUGIN_KEY_PATH}.`);
        }
        else if (!Object.prototype.hasOwnProperty.call(existingWebSearch, "apiKey")) {
            existingWebSearch.apiKey = auth;
            config.webSearch = existingWebSearch;
            changes.push(`Merged ${X_SEARCH_LEGACY_PATH}.apiKey → ${XAI_WEB_SEARCH_PLUGIN_KEY_PATH} (filled missing plugin auth).`);
        }
        else {
            changes.push(`Removed ${X_SEARCH_LEGACY_PATH}.apiKey (${XAI_WEB_SEARCH_PLUGIN_KEY_PATH} already set).`);
        }
    }
    if (auth !== undefined && Object.keys(nextLegacy).length === 0 && !hadEnabled) {
        changes.push(`Removed empty ${X_SEARCH_LEGACY_PATH}.`);
    }
    return {
        config: nextRoot,
        changes,
    };
}
