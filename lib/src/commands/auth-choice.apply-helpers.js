"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSecretInputModeForEnvSelection = exports.promptSecretRefForSetup = exports.normalizeTokenProviderInput = exports.normalizeSecretInputModeInput = exports.maybeApplyApiKeyFromOption = exports.ensureApiKeyFromOptionEnvOrPrompt = exports.ensureApiKeyFromEnvOrPrompt = void 0;
exports.createAuthChoiceAgentModelNoter = createAuthChoiceAgentModelNoter;
exports.createAuthChoiceModelStateBridge = createAuthChoiceModelStateBridge;
exports.createAuthChoiceDefaultModelApplier = createAuthChoiceDefaultModelApplier;
exports.createAuthChoiceDefaultModelApplierForMutableState = createAuthChoiceDefaultModelApplierForMutableState;
const auth_choice_default_model_js_1 = require("./auth-choice.default-model.js");
var provider_auth_input_js_1 = require("../plugins/provider-auth-input.js");
Object.defineProperty(exports, "ensureApiKeyFromEnvOrPrompt", { enumerable: true, get: function () { return provider_auth_input_js_1.ensureApiKeyFromEnvOrPrompt; } });
Object.defineProperty(exports, "ensureApiKeyFromOptionEnvOrPrompt", { enumerable: true, get: function () { return provider_auth_input_js_1.ensureApiKeyFromOptionEnvOrPrompt; } });
Object.defineProperty(exports, "maybeApplyApiKeyFromOption", { enumerable: true, get: function () { return provider_auth_input_js_1.maybeApplyApiKeyFromOption; } });
Object.defineProperty(exports, "normalizeSecretInputModeInput", { enumerable: true, get: function () { return provider_auth_input_js_1.normalizeSecretInputModeInput; } });
Object.defineProperty(exports, "normalizeTokenProviderInput", { enumerable: true, get: function () { return provider_auth_input_js_1.normalizeTokenProviderInput; } });
Object.defineProperty(exports, "promptSecretRefForSetup", { enumerable: true, get: function () { return provider_auth_input_js_1.promptSecretRefForSetup; } });
Object.defineProperty(exports, "resolveSecretInputModeForEnvSelection", { enumerable: true, get: function () { return provider_auth_input_js_1.resolveSecretInputModeForEnvSelection; } });
function createAuthChoiceAgentModelNoter(params) {
    return async (model) => {
        if (!params.agentId) {
            return;
        }
        await params.prompter.note(`Default model set to ${model} for agent "${params.agentId}".`, "Model configured");
    };
}
function createAuthChoiceModelStateBridge(bindings) {
    return {
        get config() {
            return bindings.getConfig();
        },
        set config(config) {
            bindings.setConfig(config);
        },
        get agentModelOverride() {
            return bindings.getAgentModelOverride();
        },
        set agentModelOverride(model) {
            bindings.setAgentModelOverride(model);
        },
    };
}
function createAuthChoiceDefaultModelApplier(params, state) {
    const noteAgentModel = createAuthChoiceAgentModelNoter(params);
    return async (options) => {
        const applied = await (0, auth_choice_default_model_js_1.applyDefaultModelChoice)({
            config: state.config,
            setDefaultModel: params.setDefaultModel,
            noteAgentModel,
            prompter: params.prompter,
            ...options,
        });
        state.config = applied.config;
        state.agentModelOverride = applied.agentModelOverride ?? state.agentModelOverride;
    };
}
function createAuthChoiceDefaultModelApplierForMutableState(params, getConfig, setConfig, getAgentModelOverride, setAgentModelOverride) {
    return createAuthChoiceDefaultModelApplier(params, createAuthChoiceModelStateBridge({
        getConfig,
        setConfig,
        getAgentModelOverride,
        setAgentModelOverride,
    }));
}
