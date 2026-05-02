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
exports.resolvePreferredProviderForAuthChoice = resolvePreferredProviderForAuthChoice;
const auth_choice_legacy_js_1 = require("../commands/auth-choice-legacy.js");
const provider_auth_choices_js_1 = require("./provider-auth-choices.js");
function normalizeLegacyAuthChoice(choice, env) {
    return (0, auth_choice_legacy_js_1.normalizeLegacyOnboardAuthChoice)(choice, { env }) ?? choice;
}
async function resolvePreferredProviderForAuthChoice(params) {
    const choice = normalizeLegacyAuthChoice(params.choice, params.env) ?? params.choice;
    const manifestResolved = (0, provider_auth_choices_js_1.resolveManifestProviderAuthChoice)(choice, params);
    if (manifestResolved) {
        return manifestResolved.providerId;
    }
    const { resolveProviderPluginChoice, resolvePluginProviders } = await Promise.resolve().then(() => __importStar(require("./provider-auth-choice.runtime.js")));
    const providers = resolvePluginProviders({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
        includeUntrustedWorkspacePlugins: params.includeUntrustedWorkspacePlugins,
    });
    const pluginResolved = resolveProviderPluginChoice({
        providers,
        choice,
    });
    if (pluginResolved) {
        return pluginResolved.provider.id;
    }
    if (choice === "custom-api-key") {
        return "custom";
    }
    return undefined;
}
