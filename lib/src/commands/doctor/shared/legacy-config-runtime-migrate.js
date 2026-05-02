"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeRuntimeCompatibilityConfigValues = normalizeRuntimeCompatibilityConfigValues;
const legacy_config_core_normalizers_js_1 = require("./legacy-config-core-normalizers.js");
const legacy_web_fetch_migrate_js_1 = require("./legacy-web-fetch-migrate.js");
const legacy_web_search_migrate_js_1 = require("./legacy-web-search-migrate.js");
const legacy_x_search_migrate_js_1 = require("./legacy-x-search-migrate.js");
function normalizeRuntimeCompatibilityConfigValues(cfg) {
    const changes = [];
    let next = (0, legacy_config_core_normalizers_js_1.seedMissingDefaultAccountsFromSingleAccountBase)(cfg, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyBrowserConfig)(next, changes);
    for (const migrate of [
        legacy_web_search_migrate_js_1.migrateLegacyWebSearchConfig,
        legacy_web_fetch_migrate_js_1.migrateLegacyWebFetchConfig,
        legacy_x_search_migrate_js_1.migrateLegacyXSearchConfig,
    ]) {
        const migrated = migrate(next);
        if (migrated.changes.length === 0) {
            continue;
        }
        next = migrated.config;
        changes.push(...migrated.changes);
    }
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyNanoBananaSkill)(next, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyTalkConfig)(next, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyCrossContextMessageConfig)(next, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyMediaProviderOptions)(next, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyMistralModelMaxTokens)(next, changes);
    return { config: next, changes };
}
