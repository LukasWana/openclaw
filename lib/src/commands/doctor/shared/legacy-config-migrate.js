"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLegacyDoctorMigrations = void 0;
exports.migrateLegacyConfig = migrateLegacyConfig;
const validation_js_1 = require("../../../config/validation.js");
const legacy_config_compat_js_1 = require("./legacy-config-compat.js");
var legacy_config_compat_js_2 = require("./legacy-config-compat.js");
Object.defineProperty(exports, "applyLegacyDoctorMigrations", { enumerable: true, get: function () { return legacy_config_compat_js_2.applyLegacyDoctorMigrations; } });
function migrateLegacyConfig(raw) {
    const { next, changes } = (0, legacy_config_compat_js_1.applyLegacyDoctorMigrations)(raw);
    if (!next) {
        return { config: null, changes: [] };
    }
    const validated = (0, validation_js_1.validateConfigObjectWithPlugins)(next);
    if (!validated.ok) {
        changes.push("Migration applied, but config still invalid; fix remaining issues manually.");
        return { config: null, changes };
    }
    return { config: validated.config, changes };
}
