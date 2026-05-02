"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_WEB_SEARCH = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const legacy_web_search_migrate_js_1 = require("./legacy-web-search-migrate.js");
const LEGACY_WEB_SEARCH_RULES = [
    {
        path: ["tools", "web", "search"],
        message: 'tools.web.search provider-owned config moved to plugins.entries.<plugin>.config.webSearch. Run "openclaw doctor --fix".',
        match: (_value, root) => (0, legacy_web_search_migrate_js_1.listLegacyWebSearchConfigPaths)(root).length > 0,
        requireSourceLiteral: true,
    },
];
function replaceRootRecord(target, replacement) {
    for (const key of Object.keys(target)) {
        delete target[key];
    }
    Object.assign(target, replacement);
}
exports.LEGACY_CONFIG_MIGRATIONS_WEB_SEARCH = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "tools.web.search-provider-config->plugins.entries",
        describe: "Move legacy tools.web.search provider-owned config into plugins.entries.<plugin>.config.webSearch",
        legacyRules: LEGACY_WEB_SEARCH_RULES,
        apply: (raw, changes) => {
            const migrated = (0, legacy_web_search_migrate_js_1.migrateLegacyWebSearchConfig)(raw);
            if (migrated.changes.length === 0) {
                return;
            }
            replaceRootRecord(raw, migrated.config);
            changes.push(...migrated.changes);
        },
    }),
];
