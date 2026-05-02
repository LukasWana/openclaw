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
exports.modelsAuthSetupTokenCommand = modelsAuthSetupTokenCommand;
exports.modelsAuthPasteTokenCommand = modelsAuthPasteTokenCommand;
exports.modelsAuthAddCommand = modelsAuthAddCommand;
exports.resolveRequestedLoginProviderOrThrow = resolveRequestedLoginProviderOrThrow;
exports.modelsAuthLoginCommand = modelsAuthLoginCommand;
const prompts_1 = require("@clack/prompts");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const profiles_js_1 = require("../../agents/auth-profiles/profiles.js");
const store_js_1 = require("../../agents/auth-profiles/store.js");
const usage_js_1 = require("../../agents/auth-profiles/usage.js");
const model_selection_normalize_js_1 = require("../../agents/model-selection-normalize.js");
const workspace_js_1 = require("../../agents/workspace.js");
const command_format_js_1 = require("../../cli/command-format.js");
const parse_duration_js_1 = require("../../cli/parse-duration.js");
const logging_js_1 = require("../../config/logging.js");
const provider_auth_helpers_js_1 = require("../../plugins/provider-auth-helpers.js");
const providers_runtime_js_1 = require("../../plugins/providers.runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const prompt_style_js_1 = require("../../terminal/prompt-style.js");
const clack_prompter_js_1 = require("../../wizard/clack-prompter.js");
const auth_token_js_1 = require("../auth-token.js");
const oauth_env_js_1 = require("../oauth-env.js");
const oauth_flow_js_1 = require("../oauth-flow.js");
const provider_auth_helpers_js_2 = require("../provider-auth-helpers.js");
const shared_js_1 = require("./shared.js");
function guardCancel(value) {
    if (typeof value === "symbol" || (0, prompts_1.isCancel)(value)) {
        (0, prompts_1.cancel)("Cancelled.");
        process.exit(0);
    }
    return value;
}
const confirm = async (params) => guardCancel(await (0, prompts_1.confirm)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
}));
const text = async (params) => guardCancel(await (0, prompts_1.text)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
}));
const select = async (params) => guardCancel(await (0, prompts_1.select)({
    ...params,
    message: (0, prompt_style_js_1.stylePromptMessage)(params.message),
    options: params.options.map((opt) => opt.hint === undefined ? opt : { ...opt, hint: (0, prompt_style_js_1.stylePromptHint)(opt.hint) }),
}));
function resolveDefaultTokenProfileId(provider) {
    return `${(0, model_selection_normalize_js_1.normalizeProviderId)(provider)}:manual`;
}
function listProvidersWithAuthMethods(providers) {
    return providers.filter((provider) => provider.auth.length > 0);
}
function listTokenAuthMethods(provider) {
    return provider.auth.filter((method) => method.kind === "token");
}
function listProvidersWithTokenMethods(providers) {
    return providers.filter((provider) => listTokenAuthMethods(provider).length > 0);
}
async function resolveModelsAuthContext(params) {
    const config = await (0, shared_js_1.loadValidConfigOrThrow)();
    const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(config);
    const agentDir = (0, agent_scope_js_1.resolveAgentDir)(config, defaultAgentId);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, defaultAgentId) ?? (0, workspace_js_1.resolveDefaultAgentWorkspaceDir)();
    const providers = (0, providers_runtime_js_1.resolvePluginProviders)({
        config,
        workspaceDir,
        mode: "setup",
        bundledProviderAllowlistCompat: true,
        bundledProviderVitestCompat: true,
        ...(params?.requestedProvider?.trim()
            ? { providerRefs: [params.requestedProvider], activate: true }
            : {}),
    });
    return {
        config,
        agentDir,
        workspaceDir,
        providers,
    };
}
async function resolveModelsAuthAgentDir() {
    const config = await (0, shared_js_1.loadValidConfigOrThrow)();
    return (0, agent_scope_js_1.resolveAgentDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
}
function resolveRequestedProviderOrThrow(providers, rawProvider) {
    const requested = rawProvider?.trim();
    if (!requested) {
        return null;
    }
    const matched = (0, provider_auth_helpers_js_2.resolveProviderMatch)(providers, requested);
    if (matched) {
        return matched;
    }
    const available = providers
        .map((provider) => provider.id)
        .filter(Boolean)
        .toSorted((a, b) => a.localeCompare(b));
    const availableText = available.length > 0 ? available.join(", ") : "(none)";
    throw new Error(`Unknown provider "${requested}". Loaded providers: ${availableText}. Verify plugins via \`${(0, command_format_js_1.formatCliCommand)("openclaw plugins list --json")}\`.`);
}
function resolveTokenMethodOrThrow(provider, rawMethod) {
    const tokenMethods = listTokenAuthMethods(provider);
    if (rawMethod?.trim()) {
        const matched = (0, provider_auth_helpers_js_2.pickAuthMethod)(provider, rawMethod);
        if (matched && matched.kind === "token") {
            return matched;
        }
        const available = tokenMethods.map((method) => method.id).join(", ") || "(none)";
        throw new Error(`Unknown token auth method "${rawMethod}" for provider "${provider.id}". Available token methods: ${available}.`);
    }
    return null;
}
async function pickProviderAuthMethod(params) {
    const requestedMethod = (0, provider_auth_helpers_js_2.pickAuthMethod)(params.provider, params.requestedMethod);
    if (requestedMethod) {
        return requestedMethod;
    }
    if (params.provider.auth.length === 1) {
        return params.provider.auth[0] ?? null;
    }
    return await params.prompter
        .select({
        message: `Auth method for ${params.provider.label}`,
        options: params.provider.auth.map((method) => ({
            value: method.id,
            label: method.label,
            hint: method.hint,
        })),
    })
        .then((id) => params.provider.auth.find((method) => method.id === id) ?? null);
}
async function pickProviderTokenMethod(params) {
    const explicitTokenMethod = resolveTokenMethodOrThrow(params.provider, params.requestedMethod);
    if (explicitTokenMethod) {
        return explicitTokenMethod;
    }
    const tokenMethods = listTokenAuthMethods(params.provider);
    if (tokenMethods.length === 0) {
        return null;
    }
    const setupTokenMethod = tokenMethods.find((method) => method.id === "setup-token");
    if (setupTokenMethod) {
        return setupTokenMethod;
    }
    if (tokenMethods.length === 1) {
        return tokenMethods[0] ?? null;
    }
    return await params.prompter
        .select({
        message: `Token method for ${params.provider.label}`,
        options: tokenMethods.map((method) => ({
            value: method.id,
            label: method.label,
            hint: method.hint,
        })),
    })
        .then((id) => tokenMethods.find((method) => method.id === id) ?? null);
}
async function persistProviderAuthResult(params) {
    for (const profile of params.result.profiles) {
        (0, profiles_js_1.upsertAuthProfile)({
            profileId: profile.profileId,
            credential: profile.credential,
            agentDir: params.agentDir,
        });
    }
    await (0, shared_js_1.updateConfig)((cfg) => {
        let next = cfg;
        if (params.result.configPatch) {
            next = (0, provider_auth_helpers_js_2.applyProviderAuthConfigPatch)(next, params.result.configPatch);
        }
        for (const profile of params.result.profiles) {
            next = (0, provider_auth_helpers_js_1.applyAuthProfileConfig)(next, {
                profileId: profile.profileId,
                provider: profile.credential.provider,
                mode: credentialMode(profile.credential),
            });
        }
        if (params.setDefault && params.result.defaultModel) {
            next = (0, provider_auth_helpers_js_2.applyDefaultModel)(next, params.result.defaultModel);
        }
        return next;
    });
    (0, logging_js_1.logConfigUpdated)(params.runtime);
    for (const profile of params.result.profiles) {
        params.runtime.log(`Auth profile: ${profile.profileId} (${profile.credential.provider}/${credentialMode(profile.credential)})`);
    }
    if (params.result.defaultModel) {
        params.runtime.log(params.setDefault
            ? `Default model set to ${params.result.defaultModel}`
            : `Default model available: ${params.result.defaultModel} (use --set-default to apply)`);
    }
    if (params.result.notes && params.result.notes.length > 0) {
        await params.prompter.note(params.result.notes.join("\n"), "Provider notes");
    }
}
async function runProviderAuthMethod(params) {
    await clearStaleProfileLockouts(params.provider.id, params.agentDir);
    const result = await params.method.run({
        config: params.config,
        env: process.env,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
        prompter: params.prompter,
        runtime: params.runtime,
        allowSecretRefPrompt: false,
        isRemote: (0, oauth_env_js_1.isRemoteEnvironment)(),
        openUrl: async (url) => {
            const { openUrl } = await Promise.resolve().then(() => __importStar(require("../onboard-helpers.js")));
            await openUrl(url);
        },
        oauth: {
            createVpsAwareHandlers: (runtimeParams) => (0, oauth_flow_js_1.createVpsAwareOAuthHandlers)(runtimeParams),
        },
    });
    await persistProviderAuthResult({
        result,
        agentDir: params.agentDir,
        runtime: params.runtime,
        prompter: params.prompter,
        setDefault: params.setDefault,
    });
}
async function modelsAuthSetupTokenCommand(opts, runtime) {
    if (!process.stdin.isTTY) {
        throw new Error("setup-token requires an interactive TTY.");
    }
    const { config, agentDir, workspaceDir, providers } = await resolveModelsAuthContext({
        requestedProvider: opts.provider,
    });
    const tokenProviders = listProvidersWithTokenMethods(providers);
    if (tokenProviders.length === 0) {
        throw new Error(`No provider token-auth plugins found. Install one via \`${(0, command_format_js_1.formatCliCommand)("openclaw plugins install")}\`.`);
    }
    const provider = resolveRequestedProviderOrThrow(tokenProviders, opts.provider) ?? tokenProviders[0] ?? null;
    if (!provider) {
        throw new Error("No token-capable provider is available.");
    }
    if (!opts.yes) {
        const proceed = await confirm({
            message: `Continue with ${provider.label} token auth?`,
            initialValue: true,
        });
        if (!proceed) {
            return;
        }
    }
    const prompter = (0, clack_prompter_js_1.createClackPrompter)();
    const method = await pickProviderTokenMethod({ provider, prompter });
    if (!method) {
        throw new Error(`Provider "${provider.id}" does not expose a token auth method.`);
    }
    await runProviderAuthMethod({
        config,
        agentDir,
        workspaceDir,
        provider,
        method,
        runtime,
        prompter,
    });
}
async function modelsAuthPasteTokenCommand(opts, runtime) {
    const agentDir = await resolveModelsAuthAgentDir();
    const rawProvider = (0, string_coerce_js_1.normalizeOptionalString)(opts.provider);
    if (!rawProvider) {
        throw new Error("Missing --provider.");
    }
    const provider = (0, model_selection_normalize_js_1.normalizeProviderId)(rawProvider);
    const profileId = (0, string_coerce_js_1.normalizeOptionalString)(opts.profileId) || resolveDefaultTokenProfileId(provider);
    const tokenInput = await text({
        message: `Paste token for ${provider}`,
        validate: (value) => {
            const trimmed = value?.trim();
            if (!trimmed) {
                return "Required";
            }
            if (provider === "anthropic") {
                return (0, auth_token_js_1.validateAnthropicSetupToken)(trimmed.replaceAll(/\s+/g, ""));
            }
            return undefined;
        },
    });
    const token = provider === "anthropic"
        ? tokenInput.replaceAll(/\s+/g, "").trim()
        : ((0, string_coerce_js_1.normalizeOptionalString)(tokenInput) ?? "");
    const expires = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.expiresIn)
        ? Date.now() +
            (0, parse_duration_js_1.parseDurationMs)((0, string_coerce_js_1.normalizeStringifiedOptionalString)(opts.expiresIn) ?? "", {
                defaultUnit: "d",
            })
        : undefined;
    (0, profiles_js_1.upsertAuthProfile)({
        profileId,
        credential: {
            type: "token",
            provider,
            token,
            ...(expires ? { expires } : {}),
        },
        agentDir,
    });
    await (0, shared_js_1.updateConfig)((cfg) => (0, provider_auth_helpers_js_1.applyAuthProfileConfig)(cfg, { profileId, provider, mode: "token" }));
    (0, logging_js_1.logConfigUpdated)(runtime);
    runtime.log(`Auth profile: ${profileId} (${provider}/token)`);
    if (provider === "anthropic") {
        runtime.log("Anthropic setup-token auth is supported in OpenClaw.");
        runtime.log("OpenClaw prefers Claude CLI reuse when it is available on the host.");
        runtime.log("Anthropic staff told us this OpenClaw path is allowed again.");
    }
}
async function modelsAuthAddCommand(_opts, runtime) {
    const { config, agentDir, workspaceDir, providers } = await resolveModelsAuthContext();
    const tokenProviders = listProvidersWithTokenMethods(providers);
    const provider = await select({
        message: "Token provider",
        options: [
            ...tokenProviders.map((providerPlugin) => ({
                value: providerPlugin.id,
                label: providerPlugin.id,
                hint: providerPlugin.docsPath ? `Docs: ${providerPlugin.docsPath}` : undefined,
            })),
            { value: "custom", label: "custom (type provider id)" },
        ],
    });
    const providerId = provider === "custom"
        ? (0, model_selection_normalize_js_1.normalizeProviderId)(await text({
            message: "Provider id",
            validate: (value) => (value?.trim() ? undefined : "Required"),
        }))
        : provider;
    const providerPlugin = provider === "custom" ? null : resolveRequestedProviderOrThrow(tokenProviders, providerId);
    if (providerPlugin) {
        const tokenMethods = listTokenAuthMethods(providerPlugin);
        const methodId = tokenMethods.length > 0
            ? await select({
                message: "Token method",
                options: [
                    ...tokenMethods.map((method) => ({
                        value: method.id,
                        label: method.label,
                        hint: method.hint,
                    })),
                    { value: "paste", label: "paste token" },
                ],
            })
            : "paste";
        if (methodId !== "paste") {
            const prompter = (0, clack_prompter_js_1.createClackPrompter)();
            const method = tokenMethods.find((candidate) => candidate.id === methodId);
            if (!method) {
                throw new Error(`Unknown token auth method "${methodId}".`);
            }
            await runProviderAuthMethod({
                config,
                agentDir,
                workspaceDir,
                provider: providerPlugin,
                method,
                runtime,
                prompter,
            });
            return;
        }
    }
    const profileIdDefault = resolveDefaultTokenProfileId(providerId);
    const profileId = (await text({
        message: "Profile id",
        initialValue: profileIdDefault,
        validate: (value) => (value?.trim() ? undefined : "Required"),
    })).trim();
    const wantsExpiry = await confirm({
        message: "Does this token expire?",
        initialValue: false,
    });
    const expiresIn = wantsExpiry
        ? (await text({
            message: "Expires in (duration)",
            initialValue: "365d",
            validate: (value) => {
                try {
                    (0, parse_duration_js_1.parseDurationMs)(value ?? "", { defaultUnit: "d" });
                    return undefined;
                }
                catch {
                    return "Invalid duration (e.g. 365d, 12h, 30m)";
                }
            },
        })).trim()
        : undefined;
    await modelsAuthPasteTokenCommand({ provider: providerId, profileId, expiresIn }, runtime);
}
/**
 * Clear stale cooldown/disabled state for all profiles matching a provider.
 * When a user explicitly runs `models auth login`, they intend to fix auth —
 * stale `auth_permanent` / `billing` lockouts should not persist across
 * a deliberate re-authentication attempt.
 */
async function clearStaleProfileLockouts(provider, agentDir) {
    try {
        const store = (0, store_js_1.loadAuthProfileStoreForRuntime)(agentDir);
        const profileIds = (0, profiles_js_1.listProfilesForProvider)(store, provider);
        for (const profileId of profileIds) {
            await (0, usage_js_1.clearAuthProfileCooldown)({ store, profileId, agentDir });
        }
    }
    catch {
        // Best-effort housekeeping — never block re-authentication.
    }
}
function resolveRequestedLoginProviderOrThrow(providers, rawProvider) {
    return resolveRequestedProviderOrThrow(providers, rawProvider);
}
function credentialMode(credential) {
    if (credential.type === "api_key") {
        return "api_key";
    }
    if (credential.type === "token") {
        return "token";
    }
    return "oauth";
}
function maybeLogOpenAICodexNativeSearchTip(runtime, providerId) {
    if (providerId !== "openai-codex") {
        return;
    }
    runtime.log("Tip: Codex-capable models can use native Codex web search. Enable it with openclaw configure --section web (recommended mode: cached). Docs: https://docs.openclaw.ai/tools/web");
}
async function modelsAuthLoginCommand(opts, runtime) {
    if (!process.stdin.isTTY) {
        throw new Error("models auth login requires an interactive TTY.");
    }
    const { config, agentDir, workspaceDir, providers } = await resolveModelsAuthContext({
        requestedProvider: opts.provider,
    });
    const prompter = (0, clack_prompter_js_1.createClackPrompter)();
    const authProviders = listProvidersWithAuthMethods(providers);
    if (authProviders.length === 0) {
        throw new Error(`No provider plugins found. Install one via \`${(0, command_format_js_1.formatCliCommand)("openclaw plugins install")}\`.`);
    }
    const requestedProvider = resolveRequestedLoginProviderOrThrow(authProviders, opts.provider);
    const selectedProvider = requestedProvider ??
        (await prompter
            .select({
            message: "Select a provider",
            options: authProviders.map((provider) => ({
                value: provider.id,
                label: provider.label,
                hint: provider.docsPath ? `Docs: ${provider.docsPath}` : undefined,
            })),
        })
            .then((id) => (0, provider_auth_helpers_js_2.resolveProviderMatch)(authProviders, id)));
    if (!selectedProvider) {
        throw new Error("Unknown provider. Use --provider <id> to pick a provider plugin.");
    }
    const chosenMethod = await pickProviderAuthMethod({
        provider: selectedProvider,
        requestedMethod: opts.method,
        prompter,
    });
    if (!chosenMethod) {
        throw new Error("Unknown auth method. Use --method <id> to select one.");
    }
    await runProviderAuthMethod({
        config,
        agentDir,
        workspaceDir,
        provider: selectedProvider,
        method: chosenMethod,
        runtime,
        prompter,
        setDefault: opts.setDefault,
    });
    maybeLogOpenAICodexNativeSearchTip(runtime, selectedProvider.id);
}
