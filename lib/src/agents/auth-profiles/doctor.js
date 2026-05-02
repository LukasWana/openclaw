"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatAuthDoctorHint = formatAuthDoctorHint;
const provider_runtime_runtime_js_1 = require("../../plugins/provider-runtime.runtime.js");
const provider_id_js_1 = require("../provider-id.js");
/**
 * Migration hints for deprecated/removed OAuth providers.
 * Users with stale credentials should be guided to migrate.
 */
const DEPRECATED_PROVIDER_MIGRATION_HINTS = {
    "qwen-portal": "Qwen OAuth via portal.qwen.ai has been deprecated. Please migrate to Qwen Cloud Coding Plan. Run: openclaw onboard --auth-choice qwen-api-key (or qwen-api-key-cn for the China endpoint). Legacy modelstudio auth-choice ids still work.",
};
async function formatAuthDoctorHint(params) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    // Check for deprecated provider migration hints first
    const migrationHint = DEPRECATED_PROVIDER_MIGRATION_HINTS[normalizedProvider];
    if (migrationHint) {
        return migrationHint;
    }
    const pluginHint = await (0, provider_runtime_runtime_js_1.buildProviderAuthDoctorHintWithPlugin)({
        provider: normalizedProvider,
        context: {
            config: params.cfg,
            store: params.store,
            provider: normalizedProvider,
            profileId: params.profileId,
        },
    });
    if (typeof pluginHint === "string" && pluginHint.trim()) {
        return pluginHint;
    }
    return "";
}
