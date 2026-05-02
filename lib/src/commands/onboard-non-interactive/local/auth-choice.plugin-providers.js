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
exports.applyNonInteractivePluginProviderChoice = applyNonInteractivePluginProviderChoice;
const agent_scope_js_1 = require("../../../agents/agent-scope.js");
const workspace_js_1 = require("../../../agents/workspace.js");
const enable_js_1 = require("../../../plugins/enable.js");
const provider_auth_choice_preference_js_1 = require("../../../plugins/provider-auth-choice-preference.js");
const provider_auth_choices_js_1 = require("../../../plugins/provider-auth-choices.js");
const lazy_runtime_js_1 = require("../../../shared/lazy-runtime.js");
const PROVIDER_PLUGIN_CHOICE_PREFIX = "provider-plugin:";
async function loadPluginProviderRuntime() {
    return Promise.resolve().then(() => __importStar(require("./auth-choice.plugin-providers.runtime.js")));
}
const loadAuthChoicePluginProvidersRuntime = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(loadPluginProviderRuntime, ({ authChoicePluginProvidersRuntime }) => authChoicePluginProvidersRuntime);
async function applyNonInteractivePluginProviderChoice(params) {
    const agentId = (0, agent_scope_js_1.resolveDefaultAgentId)(params.nextConfig);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(params.nextConfig, agentId);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.nextConfig, agentId) ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const prefixedProviderId = params.authChoice.startsWith(PROVIDER_PLUGIN_CHOICE_PREFIX)
        ? params.authChoice.slice(PROVIDER_PLUGIN_CHOICE_PREFIX.length).split(":", 1)[0]?.trim()
        : undefined;
    const preferredProviderId = prefixedProviderId ||
        (await (0, provider_auth_choice_preference_js_1.resolvePreferredProviderForAuthChoice)({
            choice: params.authChoice,
            config: params.nextConfig,
            workspaceDir,
            includeUntrustedWorkspacePlugins: false,
        }));
    const { resolveOwningPluginIdsForProvider, resolveProviderPluginChoice, resolvePluginProviders } = await loadAuthChoicePluginProvidersRuntime();
    const owningPluginIds = preferredProviderId
        ? resolveOwningPluginIdsForProvider({
            provider: preferredProviderId,
            config: params.nextConfig,
            workspaceDir,
        })
        : undefined;
    const providerChoice = resolveProviderPluginChoice({
        providers: resolvePluginProviders({
            config: params.nextConfig,
            workspaceDir,
            onlyPluginIds: owningPluginIds,
            mode: "setup",
            includeUntrustedWorkspacePlugins: false,
        }),
        choice: params.authChoice,
    });
    if (!providerChoice) {
        if (prefixedProviderId) {
            params.runtime.error([
                `Auth choice "${params.authChoice}" was not matched to a trusted provider plugin.`,
                "If this provider comes from a workspace plugin, trust/allow it first and retry.",
            ].join("\n"));
            params.runtime.exit(1);
            return null;
        }
        // Keep mismatch diagnostics metadata-only so untrusted workspace plugins are not loaded.
        const trustedManifestMatch = (0, provider_auth_choices_js_1.resolveManifestProviderAuthChoice)(params.authChoice, {
            config: params.nextConfig,
            workspaceDir,
            includeUntrustedWorkspacePlugins: false,
        });
        const untrustedOnlyManifestMatch = !trustedManifestMatch &&
            (0, provider_auth_choices_js_1.resolveManifestProviderAuthChoice)(params.authChoice, {
                config: params.nextConfig,
                workspaceDir,
                includeUntrustedWorkspacePlugins: true,
            });
        if (untrustedOnlyManifestMatch) {
            params.runtime.error([
                `Auth choice "${params.authChoice}" matched a provider plugin that is not trusted or enabled for setup.`,
                "If this provider comes from a workspace plugin, trust/allow it first and retry.",
            ].join("\n"));
            params.runtime.exit(1);
            return null;
        }
        return undefined;
    }
    const enableResult = (0, enable_js_1.enablePluginInConfig)(params.nextConfig, providerChoice.provider.pluginId ?? providerChoice.provider.id);
    if (!enableResult.enabled) {
        params.runtime.error(`${providerChoice.provider.label} plugin is disabled (${enableResult.reason ?? "blocked"}).`);
        params.runtime.exit(1);
        return null;
    }
    const method = providerChoice.method;
    if (!method.runNonInteractive) {
        params.runtime.error([
            `Auth choice "${params.authChoice}" requires interactive mode.`,
            `The ${providerChoice.provider.label} provider plugin does not implement non-interactive setup.`,
        ].join("\n"));
        params.runtime.exit(1);
        return null;
    }
    return method.runNonInteractive({
        authChoice: params.authChoice,
        config: enableResult.config,
        baseConfig: params.baseConfig,
        opts: params.opts,
        runtime: params.runtime,
        agentDir,
        workspaceDir,
        resolveApiKey: params.resolveApiKey,
        toApiKeyCredential: params.toApiKeyCredential,
    });
}
