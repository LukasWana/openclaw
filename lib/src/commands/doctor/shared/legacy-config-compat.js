"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLegacyDoctorMigrations = applyLegacyDoctorMigrations;
const channel_legacy_config_migrate_js_1 = require("./channel-legacy-config-migrate.js");
const legacy_config_migrations_js_1 = require("./legacy-config-migrations.js");
function applyLegacyDoctorMigrations(raw) {
    if (!raw || typeof raw !== "object") {
        return { next: null, changes: [] };
    }
    const original = raw;
    const next = structuredClone(original);
    const changes = [];
    for (const migration of legacy_config_migrations_js_1.LEGACY_CONFIG_MIGRATIONS) {
        migration.apply(next, changes);
    }
    const compat = (0, channel_legacy_config_migrate_js_1.applyChannelDoctorCompatibilityMigrations)(next);
    changes.push(...compat.changes);
    if (changes.length === 0) {
        return { next: null, changes: [] };
    }
    return { next: compat.next, changes };
}
