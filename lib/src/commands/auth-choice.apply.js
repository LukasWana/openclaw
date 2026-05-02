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
exports.applyAuthChoice = applyAuthChoice;
const provider_auth_choice_js_1 = require("../plugins/provider-auth-choice.js");
async function normalizeLegacyChoice(authChoice, params) {
    if (authChoice === "oauth") {
        return "setup-token";
    }
    if (typeof authChoice !== "string" || !authChoice.endsWith("-cli")) {
        return authChoice;
    }
    const { normalizeLegacyOnboardAuthChoice } = await Promise.resolve().then(() => __importStar(require("./auth-choice-legacy.js")));
    return normalizeLegacyOnboardAuthChoice(authChoice, params);
}
async function normalizeTokenProviderChoice(params) {
    if (!params.source.opts?.tokenProvider) {
        return params.authChoice;
    }
    if (params.authChoice !== "apiKey" &&
        params.authChoice !== "token" &&
        params.authChoice !== "setup-token") {
        return params.authChoice;
    }
    const { normalizeApiKeyTokenProviderAuthChoice } = await Promise.resolve().then(() => __importStar(require("./auth-choice.apply.api-providers.js")));
    return normalizeApiKeyTokenProviderAuthChoice({
        authChoice: params.authChoice,
        tokenProvider: params.source.opts.tokenProvider,
        config: params.source.config,
        env: params.source.env,
    });
}
async function applyAuthChoice(params) {
    const normalizedAuthChoice = (await normalizeLegacyChoice(params.authChoice, {
        config: params.config,
        env: params.env,
    })) ?? params.authChoice;
    const normalizedProviderAuthChoice = await normalizeTokenProviderChoice({
        authChoice: normalizedAuthChoice,
        source: params,
    });
    const normalizedParams = normalizedProviderAuthChoice === params.authChoice
        ? params
        : { ...params, authChoice: normalizedProviderAuthChoice };
    const result = await (0, provider_auth_choice_js_1.applyAuthChoiceLoadedPluginProvider)(normalizedParams);
    if (result) {
        return result;
    }
    if (normalizedParams.authChoice === "token" || normalizedParams.authChoice === "setup-token") {
        throw new Error([
            `Auth choice "${normalizedParams.authChoice}" was not matched to a provider setup flow.`,
            'For Anthropic legacy token auth, use "setup-token" with tokenProvider="anthropic" or choose the Anthropic setup-token entry explicitly.',
        ].join("\n"));
    }
    if (normalizedParams.authChoice === "oauth") {
        throw new Error('Auth choice "oauth" is no longer supported directly. Use "setup-token" for Anthropic legacy token auth or a provider-specific OAuth entry.');
    }
    return { config: normalizedParams.config };
}
