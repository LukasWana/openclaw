"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_PROVIDERS = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const legacy_x_search_migrate_js_1 = require("./legacy-x-search-migrate.js");
const X_SEARCH_RULE = {
    path: ["tools", "web", "x_search", "apiKey"],
    message: 'tools.web.x_search.apiKey moved to the xAI plugin; use plugins.entries.xai.config.webSearch.apiKey instead. Run "openclaw doctor --fix".',
};
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME_PROVIDERS = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "tools.web.x_search.apiKey->plugins.entries.xai.config.webSearch.apiKey",
        describe: "Move legacy x_search auth into the xAI plugin webSearch config",
        legacyRules: [X_SEARCH_RULE],
        apply: (raw, changes) => {
            const migrated = (0, legacy_x_search_migrate_js_1.migrateLegacyXSearchConfig)(raw);
            if (!migrated.changes.length) {
                return;
            }
            for (const key of Object.keys(raw)) {
                delete raw[key];
            }
            Object.assign(raw, migrated.config);
            changes.push(...migrated.changes);
        },
    }),
];
