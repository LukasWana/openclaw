"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATION_RULES = exports.LEGACY_CONFIG_MIGRATIONS = void 0;
const legacy_config_migrations_audio_js_1 = require("./legacy-config-migrations.audio.js");
const legacy_config_migrations_channels_js_1 = require("./legacy-config-migrations.channels.js");
const legacy_config_migrations_runtime_js_1 = require("./legacy-config-migrations.runtime.js");
const legacy_config_migrations_web_search_js_1 = require("./legacy-config-migrations.web-search.js");
const LEGACY_CONFIG_MIGRATION_SPECS = [
    ...legacy_config_migrations_channels_js_1.LEGACY_CONFIG_MIGRATIONS_CHANNELS,
    ...legacy_config_migrations_audio_js_1.LEGACY_CONFIG_MIGRATIONS_AUDIO,
    ...legacy_config_migrations_runtime_js_1.LEGACY_CONFIG_MIGRATIONS_RUNTIME,
    ...legacy_config_migrations_web_search_js_1.LEGACY_CONFIG_MIGRATIONS_WEB_SEARCH,
];
exports.LEGACY_CONFIG_MIGRATIONS = LEGACY_CONFIG_MIGRATION_SPECS.map(({ legacyRules: _legacyRules, ...migration }) => migration);
exports.LEGACY_CONFIG_MIGRATION_RULES = LEGACY_CONFIG_MIGRATION_SPECS.flatMap((migration) => migration.legacyRules ?? []);
