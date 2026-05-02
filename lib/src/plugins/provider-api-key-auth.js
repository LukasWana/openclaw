"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProviderApiKeyAuthMethod = createProviderApiKeyAuthMethod;
const profiles_js_1 = require("../agents/auth-profiles/profiles.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
const loadProviderApiKeyAuthRuntime = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./provider-api-key-auth.runtime.js"))), ({ providerApiKeyAuthRuntime }) => providerApiKeyAuthRuntime);
function resolveStringOption(opts, optionKey) {
    return (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(opts?.[optionKey]);
}
function resolveProfileId(params) {
    return (0, string_coerce_js_1.normalizeOptionalString)(params.profileId) || `${params.providerId}:default`;
}
function resolveProfileIds(params) {
    const explicit = Array.from(new Set((0, string_normalization_js_1.normalizeStringEntries)(params.profileIds ?? [])));
    if (explicit.length > 0) {
        return explicit;
    }
    return [resolveProfileId(params)];
}
async function applyApiKeyConfig(params) {
    const { applyAuthProfileConfig, applyPrimaryModel } = await loadProviderApiKeyAuthRuntime();
    let next = params.ctx.config;
    for (const profileId of params.profileIds) {
        next = applyAuthProfileConfig(next, {
            profileId,
            provider: (0, string_coerce_js_1.normalizeOptionalString)(profileId.split(":", 1)[0]) || params.providerId,
            mode: "api_key",
        });
    }
    if (params.applyConfig) {
        next = params.applyConfig(next);
    }
    return params.defaultModel ? applyPrimaryModel(next, params.defaultModel) : next;
}
function createProviderApiKeyAuthMethod(params) {
    return {
        id: params.methodId,
        label: params.label,
        hint: params.hint,
        kind: "api_key",
        wizard: params.wizard,
        run: async (ctx) => {
            const opts = ctx.opts;
            const flagValue = resolveStringOption(opts, params.optionKey);
            let capturedSecretInput;
            let capturedCredential = false;
            let capturedMode;
            const { buildApiKeyCredential, ensureApiKeyFromOptionEnvOrPrompt, normalizeApiKeyInput, validateApiKeyInput, } = await loadProviderApiKeyAuthRuntime();
            await ensureApiKeyFromOptionEnvOrPrompt({
                token: flagValue ?? (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(ctx.opts?.token),
                tokenProvider: flagValue
                    ? params.providerId
                    : (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(ctx.opts?.tokenProvider),
                secretInputMode: ctx.allowSecretRefPrompt === false
                    ? (ctx.secretInputMode ?? "plaintext")
                    : ctx.secretInputMode,
                config: ctx.config,
                env: ctx.env,
                expectedProviders: params.expectedProviders ?? [params.providerId],
                provider: params.providerId,
                envLabel: params.envVar,
                promptMessage: params.promptMessage,
                normalize: normalizeApiKeyInput,
                validate: validateApiKeyInput,
                prompter: ctx.prompter,
                noteMessage: params.noteMessage,
                noteTitle: params.noteTitle,
                setCredential: async (apiKey, mode) => {
                    capturedSecretInput = apiKey;
                    capturedCredential = true;
                    capturedMode = mode;
                },
            });
            if (!capturedCredential) {
                throw new Error(`Missing API key input for provider "${params.providerId}".`);
            }
            const credentialInput = capturedSecretInput ?? "";
            const profileIds = resolveProfileIds(params);
            return {
                profiles: profileIds.map((profileId) => ({
                    profileId,
                    credential: buildApiKeyCredential((0, string_coerce_js_1.normalizeOptionalString)(profileId.split(":", 1)[0]) || params.providerId, credentialInput, params.metadata, capturedMode
                        ? {
                            secretInputMode: capturedMode,
                            config: ctx.config,
                        }
                        : undefined),
                })),
                ...(params.applyConfig ? { configPatch: params.applyConfig(ctx.config) } : {}),
                ...(params.defaultModel ? { defaultModel: params.defaultModel } : {}),
            };
        },
        runNonInteractive: async (ctx) => {
            const opts = ctx.opts;
            const resolved = await ctx.resolveApiKey({
                provider: params.providerId,
                flagValue: resolveStringOption(opts, params.optionKey),
                flagName: params.flagName,
                envVar: params.envVar,
                ...(params.allowProfile === false ? { allowProfile: false } : {}),
            });
            if (!resolved) {
                return null;
            }
            const profileIds = resolveProfileIds(params);
            if (resolved.source !== "profile") {
                for (const profileId of profileIds) {
                    const credential = ctx.toApiKeyCredential({
                        provider: (0, string_coerce_js_1.normalizeOptionalString)(profileId.split(":", 1)[0]) || params.providerId,
                        resolved,
                        ...(params.metadata ? { metadata: params.metadata } : {}),
                    });
                    if (!credential) {
                        return null;
                    }
                    (0, profiles_js_1.upsertAuthProfile)({
                        profileId,
                        credential,
                        agentDir: ctx.agentDir,
                    });
                }
            }
            return await applyApiKeyConfig({
                ctx,
                providerId: params.providerId,
                profileIds,
                defaultModel: params.defaultModel,
                applyConfig: params.applyConfig,
            });
        },
    };
}
