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
exports.__testing = void 0;
exports.runProviderPluginAuthMethod = runProviderPluginAuthMethod;
exports.applyAuthChoiceLoadedPluginProvider = applyAuthChoiceLoadedPluginProvider;
exports.applyAuthChoicePluginProvider = applyAuthChoicePluginProvider;
const agent_paths_js_1 = require("../agents/agent-paths.js");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const workspace_js_1 = require("../agents/workspace.js");
const enable_js_1 = require("./enable.js");
const provider_auth_choice_helpers_js_1 = require("./provider-auth-choice-helpers.js");
const provider_auth_helpers_js_1 = require("./provider-auth-helpers.js");
const provider_oauth_flow_js_1 = require("./provider-oauth-flow.js");
const setup_browser_js_1 = require("./setup-browser.js");
function restoreConfiguredPrimaryModel(nextConfig, originalConfig) {
    const originalModel = originalConfig.agents?.defaults?.model;
    const nextAgents = nextConfig.agents;
    const nextDefaults = nextAgents?.defaults;
    if (!nextDefaults) {
        return nextConfig;
    }
    if (originalModel !== undefined) {
        return {
            ...nextConfig,
            agents: {
                ...nextAgents,
                defaults: {
                    ...nextDefaults,
                    model: originalModel,
                },
            },
        };
    }
    const { model: _model, ...restDefaults } = nextDefaults;
    return {
        ...nextConfig,
        agents: {
            ...nextAgents,
            defaults: restDefaults,
        },
    };
}
const defaultProviderAuthChoiceDeps = {
    loadPluginProviderRuntime: async () => Promise.resolve().then(() => __importStar(require("./provider-auth-choice.runtime.js"))),
};
let providerAuthChoiceDeps = defaultProviderAuthChoiceDeps;
async function loadPluginProviderRuntime() {
    return await providerAuthChoiceDeps.loadPluginProviderRuntime();
}
exports.__testing = {
    resetDepsForTest() {
        providerAuthChoiceDeps = defaultProviderAuthChoiceDeps;
    },
    setDepsForTest(deps) {
        providerAuthChoiceDeps = {
            ...defaultProviderAuthChoiceDeps,
            ...deps,
        };
    },
};
async function runProviderPluginAuthMethod(params) {
    const agentId = params.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.config);
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(params.config);
    const agentDir = params.agentDir ??
        (agentId === defaultAgentId
            ? (0, agent_paths_js_1.resolveOpenClawAgentDir)()
            : (0, agent_scope_js_1.resolveAgentDir)(params.config, agentId));
    const workspaceDir = params.workspaceDir ??
        (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config, agentId) ??
        (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const result = await params.method.run({
        config: params.config,
        env: params.env,
        agentDir,
        workspaceDir,
        prompter: params.prompter,
        runtime: params.runtime,
        opts: params.opts,
        secretInputMode: params.secretInputMode,
        allowSecretRefPrompt: params.allowSecretRefPrompt,
        isRemote: (0, setup_browser_js_1.isRemoteEnvironment)(),
        openUrl: async (url) => {
            await (0, setup_browser_js_1.openUrl)(url);
        },
        oauth: {
            createVpsAwareHandlers: (opts) => (0, provider_oauth_flow_js_1.createVpsAwareOAuthHandlers)(opts),
        },
    });
    let nextConfig = params.config;
    if (result.configPatch) {
        nextConfig = (0, provider_auth_choice_helpers_js_1.applyProviderAuthConfigPatch)(nextConfig, result.configPatch);
    }
    for (const profile of result.profiles) {
        (0, auth_profiles_js_1.upsertAuthProfile)({
            profileId: profile.profileId,
            credential: profile.credential,
            agentDir,
        });
        nextConfig = (0, provider_auth_helpers_js_1.applyAuthProfileConfig)(nextConfig, {
            profileId: profile.profileId,
            provider: profile.credential.provider,
            mode: profile.credential.type === "token" ? "token" : profile.credential.type,
            ...("email" in profile.credential && profile.credential.email
                ? { email: profile.credential.email }
                : {}),
            ...("displayName" in profile.credential && profile.credential.displayName
                ? { displayName: profile.credential.displayName }
                : {}),
        });
    }
    if (params.emitNotes !== false && result.notes && result.notes.length > 0) {
        await params.prompter.note(result.notes.join("\n"), "Provider notes");
    }
    return {
        config: nextConfig,
        defaultModel: result.defaultModel,
    };
}
async function applyAuthChoiceLoadedPluginProvider(params) {
    const agentId = params.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(params.config);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.config, agentId) ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const { resolvePluginProviders, resolveProviderPluginChoice, runProviderModelSelectedHook } = await loadPluginProviderRuntime();
    const providers = resolvePluginProviders({
        config: params.config,
        workspaceDir,
        env: params.env,
        mode: "setup",
    });
    const resolved = resolveProviderPluginChoice({
        providers,
        choice: params.authChoice,
    });
    if (!resolved) {
        return null;
    }
    const applied = await runProviderPluginAuthMethod({
        config: params.config,
        env: params.env,
        runtime: params.runtime,
        prompter: params.prompter,
        method: resolved.method,
        agentDir: params.agentDir,
        agentId: params.agentId,
        workspaceDir,
        secretInputMode: params.opts?.secretInputMode,
        allowSecretRefPrompt: false,
        opts: params.opts,
    });
    let nextConfig = applied.config;
    let agentModelOverride;
    if (applied.defaultModel) {
        if (params.setDefaultModel) {
            nextConfig = (0, provider_auth_choice_helpers_js_1.applyDefaultModel)(nextConfig, applied.defaultModel);
            await runProviderModelSelectedHook({
                config: nextConfig,
                model: applied.defaultModel,
                prompter: params.prompter,
                agentDir: params.agentDir,
                workspaceDir,
            });
            await params.prompter.note(`Default model set to ${applied.defaultModel}`, "Model configured");
            return { config: nextConfig };
        }
        nextConfig = restoreConfiguredPrimaryModel(nextConfig, params.config);
        agentModelOverride = applied.defaultModel;
    }
    return { config: nextConfig, agentModelOverride };
}
async function applyAuthChoicePluginProvider(params, options) {
    if (params.authChoice !== options.authChoice) {
        return null;
    }
    const enableResult = (0, enable_js_1.enablePluginInConfig)(params.config, options.pluginId);
    let nextConfig = enableResult.config;
    if (!enableResult.enabled) {
        await params.prompter.note(`${options.label} plugin is disabled (${enableResult.reason ?? "blocked"}).`, options.label);
        return { config: nextConfig };
    }
    const agentId = params.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(nextConfig);
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(nextConfig);
    const agentDir = params.agentDir ??
        (agentId === defaultAgentId ? (0, agent_paths_js_1.resolveOpenClawAgentDir)() : (0, agent_scope_js_1.resolveAgentDir)(nextConfig, agentId));
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(nextConfig, agentId) ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const { resolvePluginProviders, runProviderModelSelectedHook } = await loadPluginProviderRuntime();
    const providers = resolvePluginProviders({
        config: nextConfig,
        workspaceDir,
        env: params.env,
        mode: "setup",
    });
    const provider = (0, provider_auth_choice_helpers_js_1.resolveProviderMatch)(providers, options.providerId);
    if (!provider) {
        await params.prompter.note(`${options.label} auth plugin is not available. Enable it and re-run onboarding.`, options.label);
        return { config: nextConfig };
    }
    const method = (0, provider_auth_choice_helpers_js_1.pickAuthMethod)(provider, options.methodId) ?? provider.auth[0];
    if (!method) {
        await params.prompter.note(`${options.label} auth method missing.`, options.label);
        return { config: nextConfig };
    }
    const applied = await runProviderPluginAuthMethod({
        config: nextConfig,
        env: params.env,
        runtime: params.runtime,
        prompter: params.prompter,
        method,
        agentDir,
        agentId,
        workspaceDir,
        secretInputMode: params.opts?.secretInputMode,
        allowSecretRefPrompt: false,
        opts: params.opts,
    });
    nextConfig = applied.config;
    if (applied.defaultModel) {
        if (params.setDefaultModel) {
            nextConfig = (0, provider_auth_choice_helpers_js_1.applyDefaultModel)(nextConfig, applied.defaultModel);
            await runProviderModelSelectedHook({
                config: nextConfig,
                model: applied.defaultModel,
                prompter: params.prompter,
                agentDir,
                workspaceDir,
            });
            await params.prompter.note(`Default model set to ${applied.defaultModel}`, "Model configured");
            return { config: nextConfig };
        }
        if (params.agentId) {
            await params.prompter.note(`Default model set to ${applied.defaultModel} for agent "${params.agentId}".`, "Model configured");
        }
        nextConfig = restoreConfiguredPrimaryModel(nextConfig, params.config);
        return { config: nextConfig, agentModelOverride: applied.defaultModel };
    }
    return { config: nextConfig };
}
