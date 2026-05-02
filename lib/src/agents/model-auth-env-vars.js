"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_ENV_API_KEY_CANDIDATES = void 0;
exports.resolveProviderEnvApiKeyCandidates = resolveProviderEnvApiKeyCandidates;
exports.listKnownProviderEnvApiKeyNames = listKnownProviderEnvApiKeyNames;
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
function resolveProviderEnvApiKeyCandidates(params) {
    return (0, provider_env_vars_js_1.resolveProviderAuthEnvVarCandidates)(params);
}
exports.PROVIDER_ENV_API_KEY_CANDIDATES = resolveProviderEnvApiKeyCandidates();
function listKnownProviderEnvApiKeyNames() {
    return (0, provider_env_vars_js_1.listKnownProviderAuthEnvVarNames)();
}
