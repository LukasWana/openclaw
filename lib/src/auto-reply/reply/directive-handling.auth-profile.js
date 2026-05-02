"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProfileOverride = resolveProfileOverride;
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveProfileOverride(params) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(params.rawProfile);
    if (!raw) {
        return {};
    }
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir, {
        allowKeychainPrompt: false,
    });
    const profile = store.profiles[raw];
    if (!profile) {
        return { error: `Auth profile "${raw}" not found.` };
    }
    if (profile.provider !== params.provider) {
        return {
            error: `Auth profile "${raw}" is for ${profile.provider}, not ${params.provider}.`,
        };
    }
    return { profileId: raw };
}
