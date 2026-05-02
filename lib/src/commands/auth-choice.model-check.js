"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.warnIfModelConfigLooksOff = warnIfModelConfigLooksOff;
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const provider_auth_guidance_js_1 = require("./provider-auth-guidance.js");
async function warnIfModelConfigLooksOff(config, prompter, options) {
    const ref = (0, model_selection_js_1.resolveDefaultModelForAgent)({
        cfg: config,
        agentId: options?.agentId,
    });
    const warnings = [];
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({
        config,
        useCache: false,
    });
    if (catalog.length > 0) {
        const known = catalog.some((entry) => entry.provider === ref.provider && entry.id === ref.model);
        if (!known) {
            warnings.push(`Model not found: ${ref.provider}/${ref.model}. Update agents.defaults.model or run /models list.`);
        }
    }
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(options?.agentDir);
    const hasProfile = (0, auth_profiles_js_1.listProfilesForProvider)(store, ref.provider).length > 0;
    const envKey = (0, model_auth_js_1.resolveEnvApiKey)(ref.provider);
    const hasCustomKey = (0, model_auth_js_1.hasUsableCustomProviderApiKey)(config, ref.provider);
    if (!hasProfile && !envKey && !hasCustomKey) {
        warnings.push(`No auth configured for provider "${ref.provider}". The agent may fail until credentials are added. ${(0, provider_auth_guidance_js_1.buildProviderAuthRecoveryHint)({
            provider: ref.provider,
            config,
            includeEnvVar: true,
        })}`);
    }
    if (warnings.length > 0) {
        await prompter.note(warnings.join("\n"), "Model check");
    }
}
