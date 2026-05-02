"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.providerApiKeyAuthRuntime = void 0;
const provider_auth_helpers_js_1 = require("./provider-auth-helpers.js");
const provider_auth_input_js_1 = require("./provider-auth-input.js");
const provider_model_primary_js_1 = require("./provider-model-primary.js");
exports.providerApiKeyAuthRuntime = {
    applyAuthProfileConfig: provider_auth_helpers_js_1.applyAuthProfileConfig,
    applyPrimaryModel: provider_model_primary_js_1.applyPrimaryModel,
    buildApiKeyCredential: provider_auth_helpers_js_1.buildApiKeyCredential,
    ensureApiKeyFromOptionEnvOrPrompt: provider_auth_input_js_1.ensureApiKeyFromOptionEnvOrPrompt,
    normalizeApiKeyInput: provider_auth_input_js_1.normalizeApiKeyInput,
    validateApiKeyInput: provider_auth_input_js_1.validateApiKeyInput,
};
