"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyRuntimeLegacyConfigMigrations = applyRuntimeLegacyConfigMigrations;
const node_util_1 = require("node:util");
const legacy_config_compat_js_1 = require("./legacy-config-compat.js");
const legacy_config_runtime_migrate_js_1 = require("./legacy-config-runtime-migrate.js");
function applyRuntimeLegacyConfigMigrations(raw) {
    if (!raw || typeof raw !== "object") {
        return { next: null, changes: [] };
    }
    const original = raw;
    const migrated = (0, legacy_config_compat_js_1.applyLegacyDoctorMigrations)(original);
    const base = (migrated.next ?? original);
    const normalized = (0, legacy_config_runtime_migrate_js_1.normalizeRuntimeCompatibilityConfigValues)(base);
    const next = normalized.config;
    const changes = [...migrated.changes, ...normalized.changes];
    if (changes.length === 0 || (0, node_util_1.isDeepStrictEqual)(next, original)) {
        return { next: null, changes: [] };
    }
    return { next, changes };
}
