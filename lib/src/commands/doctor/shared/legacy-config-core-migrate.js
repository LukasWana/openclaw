"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCompatibilityConfigValues = normalizeCompatibilityConfigValues;
const setup_registry_js_1 = require("../../../plugins/setup-registry.js");
const channel_legacy_config_migrate_js_1 = require("./channel-legacy-config-migrate.js");
const legacy_config_core_normalizers_js_1 = require("./legacy-config-core-normalizers.js");
const legacy_web_fetch_migrate_js_1 = require("./legacy-web-fetch-migrate.js");
const legacy_web_search_migrate_js_1 = require("./legacy-web-search-migrate.js");
const legacy_x_search_migrate_js_1 = require("./legacy-x-search-migrate.js");
function normalizeCompatibilityConfigValues(cfg) {
    const changes = [];
    let next = (0, legacy_config_core_normalizers_js_1.seedMissingDefaultAccountsFromSingleAccountBase)(cfg, changes);
    next = (0, legacy_config_core_normalizers_js_1.normalizeLegacyBrowserConfig)(next, changes);
    const setupMigration = (0, setup_registry_js_1.runPluginSetupConfigMigrations)({
        config: next,
    });
    if (setupMigration.changes.length > 0) {
        next = setupMigration.config;
        changes.push(...setupMigration.changes);
    }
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
    const channelMigrations = (0, channel_legacy_config_migrate_js_1.applyChannelDoctorCompatibilityMigrations)(next);
    if (channelMigrations.changes.length > 0) {
        next = channelMigrations.next;
        changes.push(...channelMigrations.changes);
    }
    return { config: next, changes };
}
