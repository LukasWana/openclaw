"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCustomProviderId = exports.parseNonInteractiveCustomApiFlags = exports.CustomApiError = exports.buildOpenAiVerificationProbeRequest = exports.buildAnthropicVerificationProbeRequest = exports.applyCustomApiConfig = void 0;
exports.promptCustomApiConfig = promptCustomApiConfig;
const model_selection_js_1 = require("../agents/model-selection.js");
const provider_auth_input_js_1 = require("../plugins/provider-auth-input.js");
const provider_model_defaults_js_1 = require("../plugins/provider-model-defaults.js");
const fetch_timeout_js_1 = require("../utils/fetch-timeout.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
const onboard_custom_config_js_1 = require("./onboard-custom-config.js");
var onboard_custom_config_js_2 = require("./onboard-custom-config.js");
Object.defineProperty(exports, "applyCustomApiConfig", { enumerable: true, get: function () { return onboard_custom_config_js_2.applyCustomApiConfig; } });
Object.defineProperty(exports, "buildAnthropicVerificationProbeRequest", { enumerable: true, get: function () { return onboard_custom_config_js_2.buildAnthropicVerificationProbeRequest; } });
Object.defineProperty(exports, "buildOpenAiVerificationProbeRequest", { enumerable: true, get: function () { return onboard_custom_config_js_2.buildOpenAiVerificationProbeRequest; } });
Object.defineProperty(exports, "CustomApiError", { enumerable: true, get: function () { return onboard_custom_config_js_2.CustomApiError; } });
Object.defineProperty(exports, "parseNonInteractiveCustomApiFlags", { enumerable: true, get: function () { return onboard_custom_config_js_2.parseNonInteractiveCustomApiFlags; } });
Object.defineProperty(exports, "resolveCustomProviderId", { enumerable: true, get: function () { return onboard_custom_config_js_2.resolveCustomProviderId; } });
const VERIFY_TIMEOUT_MS = 30000;
const COMPATIBILITY_OPTIONS = [
    {
        value: "openai",
        label: "OpenAI-compatible",
        hint: "Uses /chat/completions",
    },
    {
        value: "anthropic",
        label: "Anthropic-compatible",
        hint: "Uses /messages",
    },
    {
        value: "unknown",
        label: "Unknown (detect automatically)",
        hint: "Probes OpenAI then Anthropic endpoints",
    },
];
function formatVerificationError(error) {
    if (!error) {
        return "unknown error";
    }
    if (error instanceof Error) {
        return error.message;
    }
    if (typeof error === "string") {
        return error;
    }
    try {
        return JSON.stringify(error);
    }
    catch {
        return "unknown error";
    }
}
async function requestVerification(params) {
    try {
        const res = await (0, fetch_timeout_js_1.fetchWithTimeout)(params.endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...params.headers,
            },
            body: JSON.stringify(params.body),
        }, VERIFY_TIMEOUT_MS);
        return { ok: res.ok, status: res.status };
    }
    catch (error) {
        return { ok: false, error };
    }
}
async function requestOpenAiVerification(params) {
    return await requestVerification((0, onboard_custom_config_js_1.buildOpenAiVerificationProbeRequest)(params));
}
async function requestAnthropicVerification(params) {
    return await requestVerification((0, onboard_custom_config_js_1.buildAnthropicVerificationProbeRequest)(params));
}
async function promptBaseUrlAndKey(params) {
    const baseUrlInput = await params.prompter.text({
        message: "API Base URL",
        initialValue: params.initialBaseUrl ?? provider_model_defaults_js_1.OLLAMA_DEFAULT_BASE_URL,
        placeholder: "https://api.example.com/v1",
        validate: (val) => {
            return URL.canParse(val) ? undefined : "Please enter a valid URL (e.g. http://...)";
        },
    });
    const baseUrl = baseUrlInput.trim();
    const providerHint = (0, onboard_custom_config_js_1.buildEndpointIdFromUrl)(baseUrl) || "custom";
    let apiKeyInput;
    const resolvedApiKey = await (0, provider_auth_input_js_1.ensureApiKeyFromEnvOrPrompt)({
        config: params.config,
        provider: providerHint,
        envLabel: "CUSTOM_API_KEY",
        promptMessage: "API Key (leave blank if not required)",
        normalize: normalize_secret_input_js_1.normalizeSecretInput,
        validate: () => undefined,
        prompter: params.prompter,
        secretInputMode: params.secretInputMode,
        setCredential: async (apiKey) => {
            apiKeyInput = apiKey;
        },
    });
    return {
        baseUrl,
        apiKey: (0, onboard_custom_config_js_1.normalizeOptionalProviderApiKey)(apiKeyInput),
        resolvedApiKey: (0, normalize_secret_input_js_1.normalizeSecretInput)(resolvedApiKey),
    };
}
async function promptCustomApiRetryChoice(prompter) {
    return await prompter.select({
        message: "What would you like to change?",
        options: [
            { value: "baseUrl", label: "Change base URL" },
            { value: "model", label: "Change model" },
            { value: "both", label: "Change base URL and model" },
        ],
    });
}
async function promptCustomApiModelId(prompter) {
    return (await prompter.text({
        message: "Model ID",
        placeholder: "e.g. llama3, claude-3-7-sonnet",
        validate: (val) => (val.trim() ? undefined : "Model ID is required"),
    })).trim();
}
async function applyCustomApiRetryChoice(params) {
    let { baseUrl, apiKey, resolvedApiKey, modelId } = params.current;
    if (params.retryChoice === "baseUrl" || params.retryChoice === "both") {
        const retryInput = await promptBaseUrlAndKey({
            prompter: params.prompter,
            config: params.config,
            secretInputMode: params.secretInputMode,
            initialBaseUrl: baseUrl,
        });
        baseUrl = retryInput.baseUrl;
        apiKey = retryInput.apiKey;
        resolvedApiKey = retryInput.resolvedApiKey;
    }
    if (params.retryChoice === "model" || params.retryChoice === "both") {
        modelId = await promptCustomApiModelId(params.prompter);
    }
    return { baseUrl, apiKey, resolvedApiKey, modelId };
}
async function promptCustomApiConfig(params) {
    const { prompter, runtime, config } = params;
    const baseInput = await promptBaseUrlAndKey({
        prompter,
        config,
        secretInputMode: params.secretInputMode,
    });
    let baseUrl = baseInput.baseUrl;
    let apiKey = baseInput.apiKey;
    let resolvedApiKey = baseInput.resolvedApiKey;
    const compatibilityChoice = await prompter.select({
        message: "Endpoint compatibility",
        options: COMPATIBILITY_OPTIONS.map((option) => ({
            value: option.value,
            label: option.label,
            hint: option.hint,
        })),
    });
    let modelId = await promptCustomApiModelId(prompter);
    let compatibility = compatibilityChoice === "unknown" ? null : compatibilityChoice;
    while (true) {
        let verifiedFromProbe = false;
        if (!compatibility) {
            const probeSpinner = prompter.progress("Detecting endpoint type...");
            const openaiProbe = await requestOpenAiVerification({
                baseUrl,
                apiKey: resolvedApiKey,
                modelId,
            });
            if (openaiProbe.ok) {
                probeSpinner.stop("Detected OpenAI-compatible endpoint.");
                compatibility = "openai";
                verifiedFromProbe = true;
            }
            else {
                const anthropicProbe = await requestAnthropicVerification({
                    baseUrl,
                    apiKey: resolvedApiKey,
                    modelId,
                });
                if (anthropicProbe.ok) {
                    probeSpinner.stop("Detected Anthropic-compatible endpoint.");
                    compatibility = "anthropic";
                    verifiedFromProbe = true;
                }
                else {
                    probeSpinner.stop("Could not detect endpoint type.");
                    await prompter.note("This endpoint did not respond to OpenAI or Anthropic style requests.", "Endpoint detection");
                    const retryChoice = await promptCustomApiRetryChoice(prompter);
                    ({ baseUrl, apiKey, resolvedApiKey, modelId } = await applyCustomApiRetryChoice({
                        prompter,
                        config,
                        secretInputMode: params.secretInputMode,
                        retryChoice,
                        current: { baseUrl, apiKey, resolvedApiKey, modelId },
                    }));
                    continue;
                }
            }
        }
        if (verifiedFromProbe) {
            break;
        }
        const verifySpinner = prompter.progress("Verifying...");
        const result = compatibility === "anthropic"
            ? await requestAnthropicVerification({ baseUrl, apiKey: resolvedApiKey, modelId })
            : await requestOpenAiVerification({ baseUrl, apiKey: resolvedApiKey, modelId });
        if (result.ok) {
            verifySpinner.stop("Verification successful.");
            break;
        }
        if (result.status !== undefined) {
            verifySpinner.stop(`Verification failed: status ${result.status}`);
        }
        else {
            verifySpinner.stop(`Verification failed: ${formatVerificationError(result.error)}`);
        }
        const retryChoice = await promptCustomApiRetryChoice(prompter);
        ({ baseUrl, apiKey, resolvedApiKey, modelId } = await applyCustomApiRetryChoice({
            prompter,
            config,
            secretInputMode: params.secretInputMode,
            retryChoice,
            current: { baseUrl, apiKey, resolvedApiKey, modelId },
        }));
        if (compatibilityChoice === "unknown") {
            compatibility = null;
        }
    }
    const suggestedId = (0, onboard_custom_config_js_1.buildEndpointIdFromUrl)(baseUrl);
    const providerIdInput = await prompter.text({
        message: "Endpoint ID",
        initialValue: suggestedId,
        placeholder: "custom",
        validate: (value) => {
            const normalized = (0, onboard_custom_config_js_1.normalizeEndpointId)(value);
            if (!normalized) {
                return "Endpoint ID is required.";
            }
            return undefined;
        },
    });
    const aliasInput = await prompter.text({
        message: "Model alias (optional)",
        placeholder: "e.g. local, ollama",
        initialValue: "",
        validate: (value) => {
            const resolvedProvider = (0, onboard_custom_config_js_1.resolveCustomProviderId)({
                config,
                baseUrl,
                providerId: providerIdInput,
            });
            const modelRef = (0, model_selection_js_1.modelKey)(resolvedProvider.providerId, modelId);
            return (0, onboard_custom_config_js_1.resolveCustomModelAliasError)({ raw: value, cfg: config, modelRef });
        },
    });
    const resolvedCompatibility = compatibility ?? "openai";
    const result = (0, onboard_custom_config_js_1.applyCustomApiConfig)({
        config,
        baseUrl,
        modelId,
        compatibility: resolvedCompatibility,
        apiKey,
        providerId: providerIdInput,
        alias: aliasInput,
    });
    if (result.providerIdRenamedFrom && result.providerId) {
        await prompter.note(`Endpoint ID "${result.providerIdRenamedFrom}" already exists for a different base URL. Using "${result.providerId}".`, "Endpoint ID");
    }
    runtime.log(`Configured custom provider: ${result.providerId}/${result.modelId}`);
    return result;
}
