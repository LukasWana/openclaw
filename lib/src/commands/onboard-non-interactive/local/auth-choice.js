"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyNonInteractiveAuthChoice = applyNonInteractiveAuthChoice;
const errors_js_1 = require("../../../infra/errors.js");
const provider_auth_choices_js_1 = require("../../../plugins/provider-auth-choices.js");
const ref_contract_js_1 = require("../../../secrets/ref-contract.js");
const auth_choice_legacy_js_1 = require("../../auth-choice-legacy.js");
const auth_choice_apply_helpers_js_1 = require("../../auth-choice.apply-helpers.js");
const auth_choice_apply_api_providers_js_1 = require("../../auth-choice.apply.api-providers.js");
const onboard_custom_config_js_1 = require("../../onboard-custom-config.js");
const api_keys_js_1 = require("../api-keys.js");
const auth_choice_plugin_providers_js_1 = require("./auth-choice.plugin-providers.js");
async function applyNonInteractiveAuthChoice(params) {
    const { opts, runtime, baseConfig } = params;
    const authChoice = (0, auth_choice_apply_api_providers_js_1.normalizeApiKeyTokenProviderAuthChoice)({
        authChoice: params.authChoice,
        tokenProvider: opts.tokenProvider,
        config: params.nextConfig,
        env: process.env,
    });
    let nextConfig = params.nextConfig;
    const requestedSecretInputMode = (0, auth_choice_apply_helpers_js_1.normalizeSecretInputModeInput)(opts.secretInputMode);
    if (opts.secretInputMode && !requestedSecretInputMode) {
        runtime.error('Invalid --secret-input-mode. Use "plaintext" or "ref".');
        runtime.exit(1);
        return null;
    }
    const toStoredSecretInput = (resolved) => {
        const storePlaintextSecret = requestedSecretInputMode !== "ref"; // pragma: allowlist secret
        if (storePlaintextSecret) {
            return resolved.key;
        }
        if (resolved.source !== "env") {
            return resolved.key;
        }
        if (!resolved.envVarName) {
            runtime.error([
                `Unable to determine which environment variable to store as a ref for provider "${authChoice}".`,
                "Set an explicit provider env var and retry, or use --secret-input-mode plaintext.",
            ].join("\n"));
            runtime.exit(1);
            return null;
        }
        return {
            source: "env",
            provider: (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(baseConfig, "env", {
                preferFirstProviderForSource: true,
            }),
            id: resolved.envVarName,
        };
    };
    const resolveApiKey = (input) => (0, api_keys_js_1.resolveNonInteractiveApiKey)({
        ...input,
        secretInputMode: requestedSecretInputMode,
    });
    const toApiKeyCredential = (params) => {
        const storeSecretRef = requestedSecretInputMode === "ref" && params.resolved.source === "env"; // pragma: allowlist secret
        if (storeSecretRef) {
            if (!params.resolved.envVarName) {
                runtime.error([
                    `--secret-input-mode ref requires an explicit environment variable for provider "${params.provider}".`,
                    "Set the provider API key env var and retry, or use --secret-input-mode plaintext.",
                ].join("\n"));
                runtime.exit(1);
                return null;
            }
            return {
                type: "api_key",
                provider: params.provider,
                keyRef: {
                    source: "env",
                    provider: (0, ref_contract_js_1.resolveDefaultSecretProviderAlias)(baseConfig, "env", {
                        preferFirstProviderForSource: true,
                    }),
                    id: params.resolved.envVarName,
                },
                ...(params.email ? { email: params.email } : {}),
                ...(params.metadata ? { metadata: params.metadata } : {}),
            };
        }
        return {
            type: "api_key",
            provider: params.provider,
            key: params.resolved.key,
            ...(params.email ? { email: params.email } : {}),
            ...(params.metadata ? { metadata: params.metadata } : {}),
        };
    };
    if ((0, auth_choice_legacy_js_1.isDeprecatedAuthChoice)(authChoice, { config: nextConfig, env: process.env })) {
        runtime.error((0, auth_choice_legacy_js_1.formatDeprecatedNonInteractiveAuthChoiceError)(authChoice, {
            config: nextConfig,
            env: process.env,
        }));
        runtime.exit(1);
        return null;
    }
    const pluginProviderChoice = await (0, auth_choice_plugin_providers_js_1.applyNonInteractivePluginProviderChoice)({
        nextConfig,
        authChoice,
        opts,
        runtime,
        baseConfig,
        resolveApiKey: (input) => resolveApiKey({
            ...input,
            cfg: baseConfig,
            runtime,
        }),
        toApiKeyCredential,
    });
    if (pluginProviderChoice !== undefined) {
        return pluginProviderChoice;
    }
    if (authChoice === "setup-token" || authChoice === "token") {
        runtime.error([
            `Auth choice "${params.authChoice}" was not matched to a provider setup flow.`,
            'For Anthropic legacy token auth, use "--auth-choice setup-token --token-provider anthropic --token <token>" or pass "--auth-choice token --token-provider anthropic".',
        ].join("\n"));
        runtime.exit(1);
        return null;
    }
    const deprecatedChoice = (0, provider_auth_choices_js_1.resolveManifestDeprecatedProviderAuthChoice)(authChoice, {
        config: nextConfig,
        env: process.env,
    });
    if (deprecatedChoice) {
        runtime.error(`"${authChoice}" is no longer supported. Use --auth-choice ${deprecatedChoice.choiceId} instead.`);
        runtime.exit(1);
        return null;
    }
    if (authChoice === "custom-api-key") {
        try {
            const customAuth = (0, onboard_custom_config_js_1.parseNonInteractiveCustomApiFlags)({
                baseUrl: opts.customBaseUrl,
                modelId: opts.customModelId,
                compatibility: opts.customCompatibility,
                apiKey: opts.customApiKey,
                providerId: opts.customProviderId,
            });
            const resolvedProviderId = (0, onboard_custom_config_js_1.resolveCustomProviderId)({
                config: nextConfig,
                baseUrl: customAuth.baseUrl,
                providerId: customAuth.providerId,
            });
            const resolvedCustomApiKey = await resolveApiKey({
                provider: resolvedProviderId.providerId,
                cfg: baseConfig,
                flagValue: customAuth.apiKey,
                flagName: "--custom-api-key",
                envVar: "CUSTOM_API_KEY",
                envVarName: "CUSTOM_API_KEY",
                runtime,
                required: false,
            });
            let customApiKeyInput;
            if (resolvedCustomApiKey) {
                const storeCustomApiKeyAsRef = requestedSecretInputMode === "ref"; // pragma: allowlist secret
                if (storeCustomApiKeyAsRef) {
                    const stored = toStoredSecretInput(resolvedCustomApiKey);
                    if (!stored) {
                        return null;
                    }
                    customApiKeyInput = stored;
                }
                else {
                    customApiKeyInput = resolvedCustomApiKey.key;
                }
            }
            const result = (0, onboard_custom_config_js_1.applyCustomApiConfig)({
                config: nextConfig,
                baseUrl: customAuth.baseUrl,
                modelId: customAuth.modelId,
                compatibility: customAuth.compatibility,
                apiKey: customApiKeyInput,
                providerId: customAuth.providerId,
            });
            if (result.providerIdRenamedFrom && result.providerId) {
                runtime.log(`Custom provider ID "${result.providerIdRenamedFrom}" already exists for a different base URL. Using "${result.providerId}".`);
            }
            return result.config;
        }
        catch (err) {
            if (err instanceof onboard_custom_config_js_1.CustomApiError) {
                switch (err.code) {
                    case "missing_required":
                    case "invalid_compatibility":
                        runtime.error(err.message);
                        break;
                    default:
                        runtime.error(`Invalid custom provider config: ${err.message}`);
                        break;
                }
                runtime.exit(1);
                return null;
            }
            const reason = (0, errors_js_1.formatErrorMessage)(err);
            runtime.error(`Invalid custom provider config: ${reason}`);
            runtime.exit(1);
            return null;
        }
    }
    if (authChoice === "oauth" ||
        authChoice === "chutes" ||
        authChoice === "minimax-global-oauth" ||
        authChoice === "minimax-cn-oauth") {
        runtime.error(authChoice === "oauth"
            ? 'Auth choice "oauth" is no longer supported directly. Use "--auth-choice setup-token --token-provider anthropic" for Anthropic legacy token auth, or a provider-specific OAuth choice.'
            : "OAuth requires interactive mode.");
        runtime.exit(1);
        return null;
    }
    return nextConfig;
}
