"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateApiKeyInput = exports.resolveSecretInputModeForEnvSelection = exports.resolveRefFallbackInput = exports.promptSecretRefForSetup = exports.extractEnvVarFromSourceLabel = void 0;
exports.normalizeApiKeyInput = normalizeApiKeyInput;
exports.formatApiKeyPreview = formatApiKeyPreview;
exports.normalizeTokenProviderInput = normalizeTokenProviderInput;
exports.normalizeSecretInputModeInput = normalizeSecretInputModeInput;
exports.maybeApplyApiKeyFromOption = maybeApplyApiKeyFromOption;
exports.ensureApiKeyFromOptionEnvOrPrompt = ensureApiKeyFromOptionEnvOrPrompt;
exports.ensureApiKeyFromEnvOrPrompt = ensureApiKeyFromEnvOrPrompt;
const model_auth_env_js_1 = require("../agents/model-auth-env.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_auth_mode_js_1 = require("./provider-auth-mode.js");
const provider_auth_ref_js_1 = require("./provider-auth-ref.js");
var provider_auth_ref_js_2 = require("./provider-auth-ref.js");
Object.defineProperty(exports, "extractEnvVarFromSourceLabel", { enumerable: true, get: function () { return provider_auth_ref_js_2.extractEnvVarFromSourceLabel; } });
Object.defineProperty(exports, "promptSecretRefForSetup", { enumerable: true, get: function () { return provider_auth_ref_js_2.promptSecretRefForSetup; } });
Object.defineProperty(exports, "resolveRefFallbackInput", { enumerable: true, get: function () { return provider_auth_ref_js_2.resolveRefFallbackInput; } });
var provider_auth_mode_js_2 = require("./provider-auth-mode.js");
Object.defineProperty(exports, "resolveSecretInputModeForEnvSelection", { enumerable: true, get: function () { return provider_auth_mode_js_2.resolveSecretInputModeForEnvSelection; } });
const DEFAULT_KEY_PREVIEW = { head: 4, tail: 4 };
function normalizeApiKeyInput(raw) {
    const trimmed = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(raw) ?? "";
    if (!trimmed) {
        return "";
    }
    const assignmentMatch = trimmed.match(/^(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=\s*(.+)$/);
    const valuePart = assignmentMatch ? assignmentMatch[1].trim() : trimmed;
    const unquoted = valuePart.length >= 2 &&
        ((valuePart.startsWith('"') && valuePart.endsWith('"')) ||
            (valuePart.startsWith("'") && valuePart.endsWith("'")) ||
            (valuePart.startsWith("`") && valuePart.endsWith("`")))
        ? valuePart.slice(1, -1)
        : valuePart;
    const withoutSemicolon = unquoted.endsWith(";") ? unquoted.slice(0, -1) : unquoted;
    return withoutSemicolon.trim();
}
const validateApiKeyInput = (value) => normalizeApiKeyInput(value).length > 0 ? undefined : "Required";
exports.validateApiKeyInput = validateApiKeyInput;
function formatApiKeyPreview(raw, opts = {}) {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "…";
    }
    const head = opts.head ?? DEFAULT_KEY_PREVIEW.head;
    const tail = opts.tail ?? DEFAULT_KEY_PREVIEW.tail;
    if (trimmed.length <= head + tail) {
        const shortHead = Math.min(2, trimmed.length);
        const shortTail = Math.min(2, trimmed.length - shortHead);
        if (shortTail <= 0) {
            return `${trimmed.slice(0, shortHead)}…`;
        }
        return `${trimmed.slice(0, shortHead)}…${trimmed.slice(-shortTail)}`;
    }
    return `${trimmed.slice(0, head)}…${trimmed.slice(-tail)}`;
}
function normalizeTokenProviderInput(tokenProvider) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokenProvider);
}
function normalizeSecretInputModeInput(secretInputMode) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(secretInputMode);
    if (normalized === "plaintext" || normalized === "ref") {
        return normalized;
    }
    return undefined;
}
async function maybeApplyApiKeyFromOption(params) {
    const tokenProvider = normalizeTokenProviderInput(params.tokenProvider);
    const expectedProviders = params.expectedProviders
        .map((provider) => normalizeTokenProviderInput(provider))
        .filter((provider) => Boolean(provider));
    if (!params.token || !tokenProvider || !expectedProviders.includes(tokenProvider)) {
        return undefined;
    }
    const apiKey = params.normalize(params.token);
    await params.setCredential(apiKey, params.secretInputMode);
    return apiKey;
}
async function ensureApiKeyFromOptionEnvOrPrompt(params) {
    const optionApiKey = await maybeApplyApiKeyFromOption({
        token: params.token,
        tokenProvider: params.tokenProvider,
        secretInputMode: params.secretInputMode,
        expectedProviders: params.expectedProviders,
        normalize: params.normalize,
        setCredential: params.setCredential,
    });
    if (optionApiKey) {
        return optionApiKey;
    }
    if (params.noteMessage) {
        await params.prompter.note(params.noteMessage, params.noteTitle);
    }
    return await ensureApiKeyFromEnvOrPrompt({
        config: params.config,
        env: params.env,
        provider: params.provider,
        envLabel: params.envLabel,
        promptMessage: params.promptMessage,
        normalize: params.normalize,
        validate: params.validate,
        prompter: params.prompter,
        secretInputMode: params.secretInputMode,
        setCredential: params.setCredential,
    });
}
async function ensureApiKeyFromEnvOrPrompt(params) {
    const selectedMode = await (0, provider_auth_mode_js_1.resolveSecretInputModeForEnvSelection)({
        prompter: params.prompter,
        explicitMode: params.secretInputMode,
    });
    const env = params.env ?? process.env;
    const envKey = (0, model_auth_env_js_1.resolveEnvApiKey)(params.provider, env);
    if (selectedMode === "ref") {
        if (typeof params.prompter.select !== "function") {
            const fallback = (0, provider_auth_ref_js_1.resolveRefFallbackInput)({
                config: params.config,
                provider: params.provider,
                preferredEnvVar: envKey?.source ? (0, provider_auth_ref_js_1.extractEnvVarFromSourceLabel)(envKey.source) : undefined,
                env,
            });
            await params.setCredential(fallback.ref, selectedMode);
            return fallback.resolvedValue;
        }
        const resolved = await (0, provider_auth_ref_js_1.promptSecretRefForSetup)({
            provider: params.provider,
            config: params.config,
            prompter: params.prompter,
            preferredEnvVar: envKey?.source ? (0, provider_auth_ref_js_1.extractEnvVarFromSourceLabel)(envKey.source) : undefined,
            env,
        });
        await params.setCredential(resolved.ref, selectedMode);
        return resolved.resolvedValue;
    }
    if (envKey && selectedMode === "plaintext") {
        const useExisting = await params.prompter.confirm({
            message: `Use existing ${params.envLabel} (${envKey.source}, ${formatApiKeyPreview(envKey.apiKey)})?`,
            initialValue: true,
        });
        if (useExisting) {
            await params.setCredential(envKey.apiKey, selectedMode);
            return envKey.apiKey;
        }
    }
    const key = await params.prompter.text({
        message: params.promptMessage,
        validate: params.validate,
    });
    const apiKey = params.normalize(key ?? "");
    await params.setCredential(apiKey, selectedMode);
    return apiKey;
}
