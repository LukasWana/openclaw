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
exports.runSetupWizard = runSetupWizard;
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const errors_js_1 = require("../infra/errors.js");
const status_js_1 = require("../plugins/status.js");
const runtime_js_1 = require("../runtime.js");
const utils_js_1 = require("../utils.js");
const prompts_js_1 = require("./prompts.js");
const setup_secret_input_js_1 = require("./setup.secret-input.js");
async function resolveAuthChoiceModelSelectionPolicy(params) {
    const preferredProvider = await params.resolvePreferredProviderForAuthChoice({
        choice: params.authChoice,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const { resolvePluginProviders, resolveProviderPluginChoice } = await Promise.resolve().then(() => __importStar(require("../plugins/provider-auth-choice.runtime.js")));
    const providers = resolvePluginProviders({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        mode: "setup",
    });
    const resolvedChoice = resolveProviderPluginChoice({
        providers,
        choice: params.authChoice,
    });
    const matchedProvider = resolvedChoice?.provider ??
        (() => {
            const preferredId = preferredProvider?.trim();
            if (!preferredId) {
                return undefined;
            }
            return providers.find((provider) => typeof provider.id === "string" && provider.id.trim() === preferredId);
        })();
    const setupPolicy = resolvedChoice?.wizard?.modelSelection ?? matchedProvider?.wizard?.setup?.modelSelection;
    return {
        preferredProvider,
        promptWhenAuthChoiceProvided: setupPolicy?.promptWhenAuthChoiceProvided === true,
        allowKeepCurrent: setupPolicy?.allowKeepCurrent ?? true,
    };
}
async function requireRiskAcknowledgement(params) {
    if (params.opts.acceptRisk === true) {
        return;
    }
    await params.prompter.note([
        "Security warning — please read.",
        "",
        "OpenClaw is a hobby project and still in beta. Expect sharp edges.",
        "By default, OpenClaw is a personal agent: one trusted operator boundary.",
        "This bot can read files and run actions if tools are enabled.",
        "A bad prompt can trick it into doing unsafe things.",
        "",
        "OpenClaw is not a hostile multi-tenant boundary by default.",
        "If multiple users can message one tool-enabled agent, they share that delegated tool authority.",
        "",
        "If you’re not comfortable with security hardening and access control, don’t run OpenClaw.",
        "Ask someone experienced to help before enabling tools or exposing it to the internet.",
        "",
        "Recommended baseline:",
        "- Pairing/allowlists + mention gating.",
        "- Multi-user/shared inbox: split trust boundaries (separate gateway/credentials, ideally separate OS users/hosts).",
        "- Sandbox + least-privilege tools.",
        "- Shared inboxes: isolate DM sessions (`session.dmScope: per-channel-peer`) and keep tool access minimal.",
        "- Keep secrets out of the agent’s reachable filesystem.",
        "- Use the strongest available model for any bot with tools or untrusted inboxes.",
        "",
        "Run regularly:",
        "openclaw security audit --deep",
        "openclaw security audit --fix",
        "",
        "Must read: https://docs.openclaw.ai/gateway/security",
    ].join("\n"), "Security");
    const ok = await params.prompter.confirm({
        message: "I understand this is personal-by-default and shared/multi-user use requires lock-down. Continue?",
        initialValue: false,
    });
    if (!ok) {
        throw new prompts_js_1.WizardCancelledError("risk not accepted");
    }
}
async function runSetupWizard(opts, runtime = runtime_js_1.defaultRuntime, prompter) {
    const onboardHelpers = await Promise.resolve().then(() => __importStar(require("../commands/onboard-helpers.js")));
    onboardHelpers.printWizardHeader(runtime);
    await prompter.intro("OpenClaw setup");
    await requireRiskAcknowledgement({ opts, prompter });
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    let baseConfig = snapshot.valid
        ? snapshot.exists
            ? (snapshot.sourceConfig ?? snapshot.config)
            : {}
        : {};
    if (snapshot.exists && !snapshot.valid) {
        await prompter.note(onboardHelpers.summarizeExistingConfig(baseConfig), "Invalid config");
        if (snapshot.issues.length > 0) {
            await prompter.note([
                ...snapshot.issues.map((iss) => `- ${iss.path}: ${iss.message}`),
                "",
                "Docs: https://docs.openclaw.ai/gateway/configuration",
            ].join("\n"), "Config issues");
        }
        await prompter.outro(`Config invalid. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}\` to repair it, then re-run setup.`);
        runtime.exit(1);
        return;
    }
    const compatibilityNotices = snapshot.valid
        ? (0, status_js_1.buildPluginCompatibilityNotices)({ config: baseConfig })
        : [];
    if (compatibilityNotices.length > 0) {
        await prompter.note([
            `Detected ${compatibilityNotices.length} plugin compatibility notice${compatibilityNotices.length === 1 ? "" : "s"} in the current config.`,
            ...compatibilityNotices
                .slice(0, 4)
                .map((notice) => `- ${(0, status_js_1.formatPluginCompatibilityNotice)(notice)}`),
            ...(compatibilityNotices.length > 4
                ? [`- ... +${compatibilityNotices.length - 4} more`]
                : []),
            "",
            `Review: ${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}`,
            `Inspect: ${(0, command_format_js_1.formatCliCommand)("openclaw plugins inspect --all")}`,
        ].join("\n"), "Plugin compatibility");
    }
    const quickstartHint = `Configure details later via ${(0, command_format_js_1.formatCliCommand)("openclaw configure")}.`;
    const manualHint = "Configure port, network, Tailscale, and auth options.";
    const explicitFlowRaw = opts.flow?.trim();
    const normalizedExplicitFlow = explicitFlowRaw === "manual" ? "advanced" : explicitFlowRaw;
    if (normalizedExplicitFlow &&
        normalizedExplicitFlow !== "quickstart" &&
        normalizedExplicitFlow !== "advanced") {
        runtime.error("Invalid --flow (use quickstart, manual, or advanced).");
        runtime.exit(1);
        return;
    }
    const explicitFlow = normalizedExplicitFlow === "quickstart" || normalizedExplicitFlow === "advanced"
        ? normalizedExplicitFlow
        : undefined;
    let flow = explicitFlow ??
        (await prompter.select({
            message: "Setup mode",
            options: [
                { value: "quickstart", label: "QuickStart", hint: quickstartHint },
                { value: "advanced", label: "Manual", hint: manualHint },
            ],
            initialValue: "quickstart",
        }));
    if (opts.mode === "remote" && flow === "quickstart") {
        await prompter.note("QuickStart only supports local gateways. Switching to Manual mode.", "QuickStart");
        flow = "advanced";
    }
    if (snapshot.exists) {
        await prompter.note(onboardHelpers.summarizeExistingConfig(baseConfig), "Existing config detected");
        const action = await prompter.select({
            message: "Config handling",
            options: [
                { value: "keep", label: "Use existing values" },
                { value: "modify", label: "Update values" },
                { value: "reset", label: "Reset" },
            ],
        });
        if (action === "reset") {
            const workspaceDefault = baseConfig.agents?.defaults?.workspace ?? onboardHelpers.DEFAULT_WORKSPACE;
            const resetScope = (await prompter.select({
                message: "Reset scope",
                options: [
                    { value: "config", label: "Config only" },
                    {
                        value: "config+creds+sessions",
                        label: "Config + creds + sessions",
                    },
                    {
                        value: "full",
                        label: "Full reset (config + creds + sessions + workspace)",
                    },
                ],
            }));
            await onboardHelpers.handleReset(resetScope, (0, utils_js_1.resolveUserPath)(workspaceDefault), runtime);
            baseConfig = {};
        }
    }
    const quickstartGateway = (() => {
        const hasExisting = typeof baseConfig.gateway?.port === "number" ||
            baseConfig.gateway?.bind !== undefined ||
            baseConfig.gateway?.auth?.mode !== undefined ||
            baseConfig.gateway?.auth?.token !== undefined ||
            baseConfig.gateway?.auth?.password !== undefined ||
            baseConfig.gateway?.customBindHost !== undefined ||
            baseConfig.gateway?.tailscale?.mode !== undefined;
        const bindRaw = baseConfig.gateway?.bind;
        const bind = bindRaw === "loopback" ||
            bindRaw === "lan" ||
            bindRaw === "auto" ||
            bindRaw === "custom" ||
            bindRaw === "tailnet"
            ? bindRaw
            : "loopback";
        let authMode = "token";
        if (baseConfig.gateway?.auth?.mode === "token" ||
            baseConfig.gateway?.auth?.mode === "password") {
            authMode = baseConfig.gateway.auth.mode;
        }
        else if (baseConfig.gateway?.auth?.token) {
            authMode = "token";
        }
        else if (baseConfig.gateway?.auth?.password) {
            authMode = "password";
        }
        const tailscaleRaw = baseConfig.gateway?.tailscale?.mode;
        const tailscaleMode = tailscaleRaw === "off" || tailscaleRaw === "serve" || tailscaleRaw === "funnel"
            ? tailscaleRaw
            : "off";
        return {
            hasExisting,
            port: (0, config_js_1.resolveGatewayPort)(baseConfig),
            bind,
            authMode,
            tailscaleMode,
            token: baseConfig.gateway?.auth?.token,
            password: baseConfig.gateway?.auth?.password,
            customBindHost: baseConfig.gateway?.customBindHost,
            tailscaleResetOnExit: baseConfig.gateway?.tailscale?.resetOnExit ?? false,
        };
    })();
    if (flow === "quickstart") {
        const formatBind = (value) => {
            if (value === "loopback") {
                return "Loopback (127.0.0.1)";
            }
            if (value === "lan") {
                return "LAN";
            }
            if (value === "custom") {
                return "Custom IP";
            }
            if (value === "tailnet") {
                return "Tailnet (Tailscale IP)";
            }
            return "Auto";
        };
        const formatAuth = (value) => {
            if (value === "token") {
                return "Token (default)";
            }
            return "Password";
        };
        const formatTailscale = (value) => {
            if (value === "off") {
                return "Off";
            }
            if (value === "serve") {
                return "Serve";
            }
            return "Funnel";
        };
        const quickstartLines = quickstartGateway.hasExisting
            ? [
                "Keeping your current gateway settings:",
                `Gateway port: ${quickstartGateway.port}`,
                `Gateway bind: ${formatBind(quickstartGateway.bind)}`,
                ...(quickstartGateway.bind === "custom" && quickstartGateway.customBindHost
                    ? [`Gateway custom IP: ${quickstartGateway.customBindHost}`]
                    : []),
                `Gateway auth: ${formatAuth(quickstartGateway.authMode)}`,
                `Tailscale exposure: ${formatTailscale(quickstartGateway.tailscaleMode)}`,
                "Direct to chat channels.",
            ]
            : [
                `Gateway port: ${quickstartGateway.port}`,
                "Gateway bind: Loopback (127.0.0.1)",
                "Gateway auth: Token (default)",
                "Tailscale exposure: Off",
                "Direct to chat channels.",
            ];
        await prompter.note(quickstartLines.join("\n"), "QuickStart");
    }
    const localPort = (0, config_js_1.resolveGatewayPort)(baseConfig);
    const localUrl = `ws://127.0.0.1:${localPort}`;
    let localGatewayToken = process.env.OPENCLAW_GATEWAY_TOKEN;
    try {
        const resolvedGatewayToken = await (0, setup_secret_input_js_1.resolveSetupSecretInputString)({
            config: baseConfig,
            value: baseConfig.gateway?.auth?.token,
            path: "gateway.auth.token",
            env: process.env,
        });
        if (resolvedGatewayToken) {
            localGatewayToken = resolvedGatewayToken;
        }
    }
    catch (error) {
        await prompter.note([
            "Could not resolve gateway.auth.token SecretRef for setup probe.",
            (0, errors_js_1.formatErrorMessage)(error),
        ].join("\n"), "Gateway auth");
    }
    let localGatewayPassword = process.env.OPENCLAW_GATEWAY_PASSWORD;
    try {
        const resolvedGatewayPassword = await (0, setup_secret_input_js_1.resolveSetupSecretInputString)({
            config: baseConfig,
            value: baseConfig.gateway?.auth?.password,
            path: "gateway.auth.password",
            env: process.env,
        });
        if (resolvedGatewayPassword) {
            localGatewayPassword = resolvedGatewayPassword;
        }
    }
    catch (error) {
        await prompter.note([
            "Could not resolve gateway.auth.password SecretRef for setup probe.",
            (0, errors_js_1.formatErrorMessage)(error),
        ].join("\n"), "Gateway auth");
    }
    const localProbe = await onboardHelpers.probeGatewayReachable({
        url: localUrl,
        token: localGatewayToken,
        password: localGatewayPassword,
    });
    const remoteUrl = baseConfig.gateway?.remote?.url?.trim() ?? "";
    let remoteGatewayToken = (0, types_secrets_js_1.normalizeSecretInputString)(baseConfig.gateway?.remote?.token);
    try {
        const resolvedRemoteGatewayToken = await (0, setup_secret_input_js_1.resolveSetupSecretInputString)({
            config: baseConfig,
            value: baseConfig.gateway?.remote?.token,
            path: "gateway.remote.token",
            env: process.env,
        });
        if (resolvedRemoteGatewayToken) {
            remoteGatewayToken = resolvedRemoteGatewayToken;
        }
    }
    catch (error) {
        await prompter.note([
            "Could not resolve gateway.remote.token SecretRef for setup probe.",
            (0, errors_js_1.formatErrorMessage)(error),
        ].join("\n"), "Gateway auth");
    }
    const remoteProbe = remoteUrl
        ? await onboardHelpers.probeGatewayReachable({
            url: remoteUrl,
            token: remoteGatewayToken,
        })
        : null;
    const mode = opts.mode ??
        (flow === "quickstart"
            ? "local"
            : (await prompter.select({
                message: "What do you want to set up?",
                options: [
                    {
                        value: "local",
                        label: "Local gateway (this machine)",
                        hint: localProbe.ok
                            ? `Gateway reachable (${localUrl})`
                            : `No gateway detected (${localUrl})`,
                    },
                    {
                        value: "remote",
                        label: "Remote gateway (info-only)",
                        hint: !remoteUrl
                            ? "No remote URL configured yet"
                            : remoteProbe?.ok
                                ? `Gateway reachable (${remoteUrl})`
                                : `Configured but unreachable (${remoteUrl})`,
                    },
                ],
            })));
    if (mode === "remote") {
        const { promptRemoteGatewayConfig } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-remote.js")));
        const { logConfigUpdated } = await Promise.resolve().then(() => __importStar(require("../config/logging.js")));
        let nextConfig = await promptRemoteGatewayConfig(baseConfig, prompter, {
            secretInputMode: opts.secretInputMode,
        });
        nextConfig = onboardHelpers.applyWizardMetadata(nextConfig, { command: "onboard", mode });
        await (0, config_js_1.writeConfigFile)(nextConfig);
        logConfigUpdated(runtime);
        await prompter.outro("Remote gateway configured.");
        return;
    }
    const workspaceInput = opts.workspace ??
        (flow === "quickstart"
            ? (baseConfig.agents?.defaults?.workspace ?? onboardHelpers.DEFAULT_WORKSPACE)
            : await prompter.text({
                message: "Workspace directory",
                initialValue: baseConfig.agents?.defaults?.workspace ?? onboardHelpers.DEFAULT_WORKSPACE,
            }));
    const workspaceDir = (0, utils_js_1.resolveUserPath)(workspaceInput.trim() || onboardHelpers.DEFAULT_WORKSPACE);
    const { applyLocalSetupWorkspaceConfig } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-config.js")));
    let nextConfig = applyLocalSetupWorkspaceConfig(baseConfig, workspaceDir);
    const authChoiceFromPrompt = opts.authChoice === undefined;
    let authChoice = opts.authChoice;
    if (authChoiceFromPrompt) {
        const { ensureAuthProfileStore } = await Promise.resolve().then(() => __importStar(require("../agents/auth-profiles.runtime.js")));
        const { promptAuthChoiceGrouped } = await Promise.resolve().then(() => __importStar(require("../commands/auth-choice-prompt.js")));
        const authStore = ensureAuthProfileStore(undefined, {
            allowKeychainPrompt: false,
        });
        authChoice = await promptAuthChoiceGrouped({
            prompter,
            store: authStore,
            includeSkip: true,
            config: nextConfig,
            workspaceDir,
        });
    }
    if (authChoice === undefined) {
        throw new prompts_js_1.WizardCancelledError("auth choice is required");
    }
    if (authChoice === "custom-api-key") {
        const { promptCustomApiConfig } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-custom.js")));
        const customResult = await promptCustomApiConfig({
            prompter,
            runtime,
            config: nextConfig,
            secretInputMode: opts.secretInputMode,
        });
        nextConfig = customResult.config;
    }
    else if (authChoice === "skip") {
        // Explicit skip should stay cold: do not bootstrap auth/profile machinery
        // or run model/auth checks when the caller already chose to skip setup.
        if (authChoiceFromPrompt) {
            const { applyPrimaryModel, promptDefaultModel } = await Promise.resolve().then(() => __importStar(require("../commands/model-picker.js")));
            const modelSelection = await promptDefaultModel({
                config: nextConfig,
                prompter,
                allowKeep: true,
                ignoreAllowlist: true,
                includeProviderPluginSetups: true,
                workspaceDir,
                runtime,
            });
            if (modelSelection.config) {
                nextConfig = modelSelection.config;
            }
            if (modelSelection.model) {
                nextConfig = applyPrimaryModel(nextConfig, modelSelection.model);
            }
            const { warnIfModelConfigLooksOff } = await Promise.resolve().then(() => __importStar(require("../commands/auth-choice.js")));
            await warnIfModelConfigLooksOff(nextConfig, prompter);
        }
    }
    else {
        const { applyAuthChoice, resolvePreferredProviderForAuthChoice, warnIfModelConfigLooksOff } = await Promise.resolve().then(() => __importStar(require("../commands/auth-choice.js")));
        const { applyPrimaryModel, promptDefaultModel } = await Promise.resolve().then(() => __importStar(require("../commands/model-picker.js")));
        const authResult = await applyAuthChoice({
            authChoice,
            config: nextConfig,
            prompter,
            runtime,
            setDefaultModel: true,
            opts: {
                tokenProvider: opts.tokenProvider,
                token: opts.authChoice === "apiKey" && opts.token ? opts.token : undefined,
            },
        });
        nextConfig = authResult.config;
        if (authResult.agentModelOverride) {
            nextConfig = applyPrimaryModel(nextConfig, authResult.agentModelOverride);
        }
        const authChoiceModelSelectionPolicy = await resolveAuthChoiceModelSelectionPolicy({
            authChoice,
            config: nextConfig,
            workspaceDir,
            resolvePreferredProviderForAuthChoice,
        });
        const shouldPromptModelSelection = authChoiceFromPrompt || authChoiceModelSelectionPolicy?.promptWhenAuthChoiceProvided;
        if (shouldPromptModelSelection) {
            const modelSelection = await promptDefaultModel({
                config: nextConfig,
                prompter,
                allowKeep: authChoiceModelSelectionPolicy?.allowKeepCurrent ?? true,
                ignoreAllowlist: true,
                includeProviderPluginSetups: true,
                preferredProvider: authChoiceModelSelectionPolicy?.preferredProvider,
                workspaceDir,
                runtime,
            });
            if (modelSelection.config) {
                nextConfig = modelSelection.config;
            }
            if (modelSelection.model) {
                nextConfig = applyPrimaryModel(nextConfig, modelSelection.model);
            }
        }
        await warnIfModelConfigLooksOff(nextConfig, prompter);
    }
    const { configureGatewayForSetup } = await Promise.resolve().then(() => __importStar(require("./setup.gateway-config.js")));
    const gateway = await configureGatewayForSetup({
        flow,
        baseConfig,
        nextConfig,
        localPort,
        quickstartGateway,
        secretInputMode: opts.secretInputMode,
        prompter,
        runtime,
    });
    nextConfig = gateway.nextConfig;
    const settings = gateway.settings;
    if (opts.skipChannels ?? opts.skipProviders) {
        await prompter.note("Skipping channel setup.", "Channels");
    }
    else {
        const { listChannelPlugins } = await Promise.resolve().then(() => __importStar(require("../channels/plugins/index.js")));
        const { setupChannels } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-channels.js")));
        const quickstartAllowFromChannels = flow === "quickstart"
            ? listChannelPlugins()
                .filter((plugin) => plugin.meta.quickstartAllowFrom)
                .map((plugin) => plugin.id)
            : [];
        nextConfig = await setupChannels(nextConfig, runtime, prompter, {
            allowSignalInstall: true,
            forceAllowFromChannels: quickstartAllowFromChannels,
            skipDmPolicyPrompt: flow === "quickstart",
            skipConfirm: flow === "quickstart",
            quickstartDefaults: flow === "quickstart",
            secretInputMode: opts.secretInputMode,
        });
    }
    await (0, config_js_1.writeConfigFile)(nextConfig);
    const { logConfigUpdated } = await Promise.resolve().then(() => __importStar(require("../config/logging.js")));
    logConfigUpdated(runtime);
    await onboardHelpers.ensureWorkspaceAndSessions(workspaceDir, runtime, {
        skipBootstrap: Boolean(nextConfig.agents?.defaults?.skipBootstrap),
    });
    if (opts.skipSearch) {
        await prompter.note("Skipping search setup.", "Search");
    }
    else {
        const { setupSearch } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-search.js")));
        nextConfig = await setupSearch(nextConfig, runtime, prompter, {
            quickstartDefaults: flow === "quickstart",
            secretInputMode: opts.secretInputMode,
        });
    }
    if (opts.skipSkills) {
        await prompter.note("Skipping skills setup.", "Skills");
    }
    else {
        const { setupSkills } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-skills.js")));
        nextConfig = await setupSkills(nextConfig, workspaceDir, runtime, prompter);
    }
    // Plugin configuration (sandbox backends, tool plugins, etc.)
    if (flow !== "quickstart") {
        const { setupPluginConfig } = await Promise.resolve().then(() => __importStar(require("./setup.plugin-config.js")));
        nextConfig = await setupPluginConfig({
            config: nextConfig,
            prompter,
            workspaceDir,
        });
    }
    // Setup hooks (session memory on /new)
    const { setupInternalHooks } = await Promise.resolve().then(() => __importStar(require("../commands/onboard-hooks.js")));
    nextConfig = await setupInternalHooks(nextConfig, runtime, prompter);
    nextConfig = onboardHelpers.applyWizardMetadata(nextConfig, { command: "onboard", mode });
    await (0, config_js_1.writeConfigFile)(nextConfig);
    const { finalizeSetupWizard } = await Promise.resolve().then(() => __importStar(require("./setup.finalize.js")));
    const { launchedTui } = await finalizeSetupWizard({
        flow,
        opts,
        baseConfig,
        nextConfig,
        workspaceDir,
        settings,
        prompter,
        runtime,
    });
    if (launchedTui) {
        return;
    }
}
