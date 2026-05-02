"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveModelAuthLabel = resolveModelAuthLabel;
const auth_profiles_js_1 = require("./auth-profiles.js");
const model_auth_js_1 = require("./model-auth.js");
const model_selection_js_1 = require("./model-selection.js");
function resolveModelAuthLabel(params) {
    const resolvedProvider = params.provider?.trim();
    if (!resolvedProvider) {
        return undefined;
    }
    const providerKey = (0, model_selection_js_1.normalizeProviderId)(resolvedProvider);
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir, {
        allowKeychainPrompt: false,
    });
    const profileOverride = params.sessionEntry?.authProfileOverride?.trim();
    const order = (0, auth_profiles_js_1.resolveAuthProfileOrder)({
        cfg: params.cfg,
        store,
        provider: providerKey,
        preferredProfile: profileOverride,
    });
    const candidates = [profileOverride, ...order].filter(Boolean);
    for (const profileId of candidates) {
        const profile = store.profiles[profileId];
        if (!profile || (0, model_selection_js_1.normalizeProviderId)(profile.provider) !== providerKey) {
            continue;
        }
        const label = (0, auth_profiles_js_1.resolveAuthProfileDisplayLabel)({
            cfg: params.cfg,
            store,
            profileId,
        });
        if (profile.type === "oauth") {
            return `oauth${label ? ` (${label})` : ""}`;
        }
        if (profile.type === "token") {
            return `token${label ? ` (${label})` : ""}`;
        }
        return `api-key${label ? ` (${label})` : ""}`;
    }
    const envKey = (0, model_auth_js_1.resolveEnvApiKey)(providerKey);
    if (envKey?.apiKey) {
        if (envKey.source.includes("OAUTH_TOKEN")) {
            return `oauth (${envKey.source})`;
        }
        return `api-key (${envKey.source})`;
    }
    const customKey = (0, model_auth_js_1.resolveUsableCustomProviderApiKey)({
        cfg: params.cfg,
        provider: providerKey,
    });
    if (customKey) {
        return `api-key (models.json)`;
    }
    return "unknown";
}
