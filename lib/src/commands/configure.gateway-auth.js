"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGatewayAuthConfig = buildGatewayAuthConfig;
exports.promptAuthConfig = promptAuthConfig;
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const workspace_js_1 = require("../agents/workspace.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const provider_wizard_js_1 = require("../plugins/provider-wizard.js");
const providers_runtime_js_1 = require("../plugins/providers.runtime.js");
const auth_choice_prompt_js_1 = require("./auth-choice-prompt.js");
const auth_choice_js_1 = require("./auth-choice.js");
const model_picker_js_1 = require("./model-picker.js");
const onboard_custom_js_1 = require("./onboard-custom.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
/** Reject undefined, empty, and common JS string-coercion artifacts for token auth. */
function sanitizeTokenValue(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") {
        return undefined;
    }
    return trimmed;
}
function resolveProviderChoiceModelAllowlist(params) {
    const providers = (0, providers_runtime_js_1.resolvePluginProviders)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
    });
    return (0, provider_wizard_js_1.resolveProviderPluginChoice)({
        providers,
        choice: params.authChoice,
    })?.wizard?.modelAllowlist;
}
function buildGatewayAuthConfig(params) {
    const allowTailscale = params.existing?.allowTailscale;
    const base = {};
    if (typeof allowTailscale === "boolean") {
        base.allowTailscale = allowTailscale;
    }
    if (params.mode === "token") {
        if ((0, types_secrets_js_1.isSecretRef)(params.token)) {
            return { ...base, mode: "token", token: params.token };
        }
        // Keep token mode always valid: treat empty/undefined/"undefined"/"null" as missing and generate a token.
        const token = sanitizeTokenValue(params.token) ?? (0, onboard_helpers_js_1.randomToken)();
        return { ...base, mode: "token", token };
    }
    if (params.mode === "password") {
        const password = params.password?.trim();
        return { ...base, mode: "password", ...(password && { password }) };
    }
    if (params.mode === "trusted-proxy") {
        if (!params.trustedProxy) {
            throw new Error("trustedProxy config is required when mode is trusted-proxy");
        }
        return { ...base, mode: "trusted-proxy", trustedProxy: params.trustedProxy };
    }
    return base;
}
async function promptAuthConfig(cfg, runtime, prompter) {
    const authChoice = await (0, auth_choice_prompt_js_1.promptAuthChoiceGrouped)({
        prompter,
        store: (0, auth_profiles_js_1.ensureAuthProfileStore)(undefined, {
            allowKeychainPrompt: false,
        }),
        includeSkip: true,
        config: cfg,
    });
    let next = cfg;
    const preferredProvider = authChoice === "skip"
        ? undefined
        : await (0, auth_choice_js_1.resolvePreferredProviderForAuthChoice)({
            choice: authChoice,
            config: cfg,
        });
    if (authChoice === "custom-api-key") {
        const customResult = await (0, onboard_custom_js_1.promptCustomApiConfig)({ prompter, runtime, config: next });
        next = customResult.config;
    }
    else if (authChoice !== "skip") {
        const applied = await (0, auth_choice_js_1.applyAuthChoice)({
            authChoice,
            config: next,
            prompter,
            runtime,
            setDefaultModel: true,
        });
        next = applied.config;
    }
    else {
        const modelSelection = await (0, model_picker_js_1.promptDefaultModel)({
            config: next,
            prompter,
            allowKeep: true,
            ignoreAllowlist: true,
            includeProviderPluginSetups: true,
            preferredProvider,
            workspaceDir: (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)(),
            runtime,
        });
        if (modelSelection.config) {
            next = modelSelection.config;
        }
        if (modelSelection.model) {
            next = (0, model_picker_js_1.applyPrimaryModel)(next, modelSelection.model);
        }
    }
    if (authChoice !== "custom-api-key") {
        const modelAllowlist = resolveProviderChoiceModelAllowlist({
            authChoice,
            config: next,
            workspaceDir: (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)(),
            env: process.env,
        });
        const allowlistSelection = await (0, model_picker_js_1.promptModelAllowlist)({
            config: next,
            prompter,
            allowedKeys: modelAllowlist?.allowedKeys,
            initialSelections: modelAllowlist?.initialSelections,
            message: modelAllowlist?.message,
            preferredProvider,
        });
        if (allowlistSelection.models) {
            next = (0, model_picker_js_1.applyModelAllowlist)(next, allowlistSelection.models);
            next = (0, model_picker_js_1.applyModelFallbacksFromSelection)(next, allowlistSelection.models);
        }
    }
    return next;
}
