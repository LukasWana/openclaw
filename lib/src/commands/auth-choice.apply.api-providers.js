"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeApiKeyTokenProviderAuthChoice = normalizeApiKeyTokenProviderAuthChoice;
exports.applyAuthChoiceApiProviders = applyAuthChoiceApiProviders;
const provider_auth_choice_helpers_js_1 = require("../plugins/provider-auth-choice-helpers.js");
const provider_auth_choice_runtime_js_1 = require("../plugins/provider-auth-choice.runtime.js");
const auth_choice_apply_helpers_js_1 = require("./auth-choice.apply-helpers.js");
function resolveProviderAuthChoiceByKind(params) {
    const provider = (0, provider_auth_choice_helpers_js_1.resolveProviderMatch)((0, provider_auth_choice_runtime_js_1.resolvePluginProviders)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
    }), params.providerId);
    const choiceId = provider?.auth.find((method) => method.kind === params.kind)?.wizard?.choiceId;
    return choiceId;
}
function normalizeApiKeyTokenProviderAuthChoice(params) {
    if (!params.tokenProvider) {
        return params.authChoice;
    }
    const normalizedTokenProvider = (0, auth_choice_apply_helpers_js_1.normalizeTokenProviderInput)(params.tokenProvider);
    if (!normalizedTokenProvider) {
        return params.authChoice;
    }
    if (params.authChoice === "token" || params.authChoice === "setup-token") {
        return (resolveProviderAuthChoiceByKind({
            providerId: normalizedTokenProvider,
            kind: "token",
            config: params.config,
            workspaceDir: params.workspaceDir,
            env: params.env,
        }) ?? params.authChoice);
    }
    if (params.authChoice !== "apiKey") {
        return params.authChoice;
    }
    return (resolveProviderAuthChoiceByKind({
        providerId: normalizedTokenProvider,
        kind: "api_key",
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    }) ?? params.authChoice);
}
async function applyAuthChoiceApiProviders(_params) {
    return null;
}
