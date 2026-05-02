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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runConfigureWizard = runConfigureWizard;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const codex_native_web_search_shared_js_1 = require("../agents/codex-native-web-search.shared.js");
const command_format_js_1 = require("../cli/command-format.js");
const config_js_1 = require("../config/config.js");
const logging_js_1 = require("../config/logging.js");
const mutate_js_1 = require("../config/mutate.js");
const control_ui_assets_js_1 = require("../infra/control-ui-assets.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const note_js_1 = require("../terminal/note.js");
const utils_js_1 = require("../utils.js");
const clack_prompter_js_1 = require("../wizard/clack-prompter.js");
const prompts_js_1 = require("../wizard/prompts.js");
const setup_secret_input_js_1 = require("../wizard/setup.secret-input.js");
const configure_channels_js_1 = require("./configure.channels.js");
const configure_daemon_js_1 = require("./configure.daemon.js");
const configure_gateway_auth_js_1 = require("./configure.gateway-auth.js");
const configure_gateway_js_1 = require("./configure.gateway.js");
const configure_shared_js_1 = require("./configure.shared.js");
const health_format_js_1 = require("./health-format.js");
const health_js_1 = require("./health.js");
const onboard_channels_js_1 = require("./onboard-channels.js");
const onboard_helpers_js_1 = require("./onboard-helpers.js");
const onboard_remote_js_1 = require("./onboard-remote.js");
const onboard_skills_js_1 = require("./onboard-skills.js");
function mergeWizardConfigOntoLatest(current, base, next) {
    if ((0, node_util_1.isDeepStrictEqual)(next, base)) {
        return current;
    }
    if ((0, utils_js_1.isPlainObject)(current) && (0, utils_js_1.isPlainObject)(base) && (0, utils_js_1.isPlainObject)(next)) {
        const merged = { ...current };
        const keys = new Set([...Object.keys(current), ...Object.keys(base), ...Object.keys(next)]);
        for (const key of keys) {
            const mergedValue = mergeWizardConfigOntoLatest(current[key], base[key], next[key]);
            if (mergedValue === undefined) {
                delete merged[key];
            }
            else {
                merged[key] = mergedValue;
            }
        }
        return merged;
    }
    return structuredClone(next);
}
async function resolveGatewaySecretInputForWizard(params) {
    try {
        return await (0, setup_secret_input_js_1.resolveSetupSecretInputString)({
            config: params.cfg,
            value: params.value,
            path: params.path,
            env: process.env,
        });
    }
    catch {
        return undefined;
    }
}
async function runGatewayHealthCheck(params) {
    const localLinks = (0, onboard_helpers_js_1.resolveControlUiLinks)({
        bind: params.cfg.gateway?.bind ?? "loopback",
        port: params.port,
        customBindHost: params.cfg.gateway?.customBindHost,
        basePath: undefined,
    });
    const remoteUrl = params.cfg.gateway?.remote?.url?.trim();
    const wsUrl = params.cfg.gateway?.mode === "remote" && remoteUrl ? remoteUrl : localLinks.wsUrl;
    const configuredToken = await resolveGatewaySecretInputForWizard({
        cfg: params.cfg,
        value: params.cfg.gateway?.auth?.token,
        path: "gateway.auth.token",
    });
    const configuredPassword = await resolveGatewaySecretInputForWizard({
        cfg: params.cfg,
        value: params.cfg.gateway?.auth?.password,
        path: "gateway.auth.password",
    });
    const token = process.env.OPENCLAW_GATEWAY_TOKEN ?? configuredToken;
    const password = process.env.OPENCLAW_GATEWAY_PASSWORD ?? configuredPassword;
    await (0, onboard_helpers_js_1.waitForGatewayReachable)({
        url: wsUrl,
        token,
        password,
        deadlineMs: 15000,
    });
    try {
        await (0, health_js_1.healthCommand)({ json: false, timeoutMs: 10000 }, params.runtime);
    }
    catch (err) {
        params.runtime.error((0, health_format_js_1.formatHealthCheckFailure)(err));
        (0, note_js_1.note)([
            "Docs:",
            "https://docs.openclaw.ai/gateway/health",
            "https://docs.openclaw.ai/gateway/troubleshooting",
        ].join("\n"), "Health check help");
    }
}
async function promptConfigureSection(runtime, hasSelection) {
    return (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
        message: "Select sections to configure",
        options: [
            ...configure_shared_js_1.CONFIGURE_SECTION_OPTIONS,
            {
                value: "__continue",
                label: "Continue",
                hint: hasSelection ? "Done" : "Skip for now",
            },
        ],
        initialValue: configure_shared_js_1.CONFIGURE_SECTION_OPTIONS[0]?.value,
    }), runtime);
}
async function promptChannelMode(runtime) {
    return (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
        message: "Channels",
        options: [
            {
                value: "configure",
                label: "Configure/link",
                hint: "Add/update channels; disable unselected accounts",
            },
            {
                value: "remove",
                label: "Remove channel config",
                hint: "Delete channel tokens/settings from openclaw.json",
            },
        ],
        initialValue: "configure",
    }), runtime);
}
async function promptWebToolsConfig(nextConfig, runtime, prompter) {
    const existingSearch = nextConfig.tools?.web?.search;
    const existingFetch = nextConfig.tools?.web?.fetch;
    const { resolveSearchProviderOptions, setupSearch } = await Promise.resolve().then(() => __importStar(require("./onboard-search.js")));
    const { isCodexNativeWebSearchRelevant } = await Promise.resolve().then(() => __importStar(require("../agents/codex-native-web-search.js")));
    const searchProviderOptions = resolveSearchProviderOptions(nextConfig);
    (0, note_js_1.note)([
        "Web search lets your agent look things up online using the `web_search` tool.",
        "Choose a managed provider now, and Codex-capable models can also use native Codex web search.",
        "Docs: https://docs.openclaw.ai/tools/web",
    ].join("\n"), "Web search");
    const enableSearch = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
        message: "Enable web_search?",
        initialValue: existingSearch?.enabled ?? searchProviderOptions.length > 0,
    }), runtime);
    let nextSearch = {
        ...existingSearch,
        enabled: enableSearch,
    };
    let workingConfig = nextConfig;
    if (enableSearch) {
        const codexRelevant = isCodexNativeWebSearchRelevant({ config: nextConfig });
        let configureManagedProvider = true;
        if (codexRelevant) {
            (0, note_js_1.note)([
                "Codex-capable models can optionally use native Codex web search.",
                "Managed web_search still controls non-Codex models.",
                "If no managed provider is configured, non-Codex models still rely on provider auto-detect and may have no search available.",
                ...((0, codex_native_web_search_shared_js_1.describeCodexNativeWebSearch)(nextConfig)
                    ? [(0, codex_native_web_search_shared_js_1.describeCodexNativeWebSearch)(nextConfig)]
                    : ["Recommended mode: cached."]),
            ].join("\n"), "Codex native search");
            const enableCodexNative = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
                message: "Enable native Codex web search for Codex-capable models?",
                initialValue: existingSearch?.openaiCodex?.enabled === true,
            }), runtime);
            if (enableCodexNative) {
                const codexMode = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
                    message: "Codex native web search mode",
                    options: [
                        {
                            value: "cached",
                            label: "cached (recommended)",
                            hint: "Uses cached web content",
                        },
                        {
                            value: "live",
                            label: "live",
                            hint: "Allows live external web access",
                        },
                    ],
                    initialValue: existingSearch?.openaiCodex?.mode ?? "cached",
                }), runtime);
                nextSearch = {
                    ...nextSearch,
                    openaiCodex: {
                        ...existingSearch?.openaiCodex,
                        enabled: true,
                        mode: codexMode,
                    },
                };
                configureManagedProvider = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
                    message: "Configure or change a managed web search provider now?",
                    initialValue: Boolean(existingSearch?.provider),
                }), runtime);
            }
            else {
                nextSearch = {
                    ...nextSearch,
                    openaiCodex: {
                        ...existingSearch?.openaiCodex,
                        enabled: false,
                    },
                };
            }
        }
        if (searchProviderOptions.length === 0) {
            if (configureManagedProvider) {
                (0, note_js_1.note)([
                    "No web search providers are currently available under this plugin policy.",
                    "Enable plugins or remove deny rules, then rerun configure.",
                    "Docs: https://docs.openclaw.ai/tools/web",
                ].join("\n"), "Web search");
            }
            if (nextSearch.openaiCodex?.enabled !== true) {
                nextSearch = {
                    ...existingSearch,
                    enabled: false,
                };
            }
        }
        else if (configureManagedProvider) {
            workingConfig = await setupSearch(workingConfig, runtime, prompter);
            nextSearch = {
                ...workingConfig.tools?.web?.search,
                enabled: workingConfig.tools?.web?.search?.provider ? true : existingSearch?.enabled,
                openaiCodex: {
                    ...existingSearch?.openaiCodex,
                    ...nextSearch.openaiCodex,
                },
            };
        }
    }
    const enableFetch = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.confirm)({
        message: "Enable web_fetch (keyless HTTP fetch)?",
        initialValue: existingFetch?.enabled ?? true,
    }), runtime);
    const nextFetch = {
        ...existingFetch,
        enabled: enableFetch,
    };
    return {
        ...workingConfig,
        tools: {
            ...workingConfig.tools,
            web: {
                ...workingConfig.tools?.web,
                search: nextSearch,
                fetch: nextFetch,
            },
        },
    };
}
async function runConfigureWizard(opts, runtime = runtime_js_1.defaultRuntime) {
    try {
        (0, configure_shared_js_1.intro)(opts.command === "update" ? "OpenClaw update wizard" : "OpenClaw configure");
        const prompter = (0, clack_prompter_js_1.createClackPrompter)();
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        let currentBaseHash = snapshot.hash;
        const baseConfig = snapshot.valid
            ? (snapshot.sourceConfig ?? snapshot.config)
            : {};
        if (snapshot.exists) {
            const title = snapshot.valid ? "Existing config detected" : "Invalid config";
            (0, note_js_1.note)((0, onboard_helpers_js_1.summarizeExistingConfig)(baseConfig), title);
            if (!snapshot.valid && snapshot.issues.length > 0) {
                (0, note_js_1.note)([
                    ...snapshot.issues.map((iss) => `- ${iss.path}: ${iss.message}`),
                    "",
                    "Docs: https://docs.openclaw.ai/gateway/configuration",
                ].join("\n"), "Config issues");
            }
            if (!snapshot.valid) {
                (0, configure_shared_js_1.outro)(`Config invalid. Run \`${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}\` to repair it, then re-run configure.`);
                runtime.exit(1);
                return;
            }
        }
        const localUrl = "ws://127.0.0.1:18789";
        const baseLocalProbeToken = await resolveGatewaySecretInputForWizard({
            cfg: baseConfig,
            value: baseConfig.gateway?.auth?.token,
            path: "gateway.auth.token",
        });
        const baseLocalProbePassword = await resolveGatewaySecretInputForWizard({
            cfg: baseConfig,
            value: baseConfig.gateway?.auth?.password,
            path: "gateway.auth.password",
        });
        const localProbe = await (0, onboard_helpers_js_1.probeGatewayReachable)({
            url: localUrl,
            token: process.env.OPENCLAW_GATEWAY_TOKEN ?? baseLocalProbeToken,
            password: process.env.OPENCLAW_GATEWAY_PASSWORD ?? baseLocalProbePassword,
        });
        const remoteUrl = (0, string_coerce_js_1.normalizeOptionalString)(baseConfig.gateway?.remote?.url) ?? "";
        const baseRemoteProbeToken = await resolveGatewaySecretInputForWizard({
            cfg: baseConfig,
            value: baseConfig.gateway?.remote?.token,
            path: "gateway.remote.token",
        });
        const remoteProbe = remoteUrl
            ? await (0, onboard_helpers_js_1.probeGatewayReachable)({
                url: remoteUrl,
                token: baseRemoteProbeToken,
            })
            : null;
        const mode = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.select)({
            message: "Where will the Gateway run?",
            options: [
                {
                    value: "local",
                    label: "Local (this machine)",
                    hint: localProbe.ok
                        ? `Gateway reachable (${localUrl})`
                        : `No gateway detected (${localUrl})`,
                },
                {
                    value: "remote",
                    label: "Remote (info-only)",
                    hint: !remoteUrl
                        ? "No remote URL configured yet"
                        : remoteProbe?.ok
                            ? `Gateway reachable (${remoteUrl})`
                            : `Configured but unreachable (${remoteUrl})`,
                },
            ],
        }), runtime);
        if (mode === "remote") {
            let remoteConfig = await (0, onboard_remote_js_1.promptRemoteGatewayConfig)(baseConfig, prompter);
            remoteConfig = (0, onboard_helpers_js_1.applyWizardMetadata)(remoteConfig, {
                command: opts.command,
                mode,
            });
            await (0, config_js_1.replaceConfigFile)({
                nextConfig: remoteConfig,
                ...(currentBaseHash !== undefined ? { baseHash: currentBaseHash } : {}),
            });
            currentBaseHash = undefined;
            (0, logging_js_1.logConfigUpdated)(runtime);
            (0, configure_shared_js_1.outro)("Remote gateway configured.");
            return;
        }
        let nextConfig = { ...baseConfig };
        let mergeBaseConfig = structuredClone(baseConfig);
        let didSetGatewayMode = false;
        if (nextConfig.gateway?.mode !== "local") {
            nextConfig = {
                ...nextConfig,
                gateway: {
                    ...nextConfig.gateway,
                    mode: "local",
                },
            };
            didSetGatewayMode = true;
        }
        let workspaceDir = nextConfig.agents?.defaults?.workspace ??
            baseConfig.agents?.defaults?.workspace ??
            onboard_helpers_js_1.DEFAULT_WORKSPACE;
        let gatewayPort = (0, config_js_1.resolveGatewayPort)(baseConfig);
        const persistConfig = async () => {
            nextConfig = (0, onboard_helpers_js_1.applyWizardMetadata)(nextConfig, {
                command: opts.command,
                mode,
            });
            // Retry loop: if config was mutated by a plugin, re-read and merge before retry
            const maxRetries = 3;
            for (let attempt = 0; attempt < maxRetries; attempt++) {
                try {
                    await (0, config_js_1.replaceConfigFile)({
                        nextConfig,
                        ...(currentBaseHash !== undefined ? { baseHash: currentBaseHash } : {}),
                    });
                    // After successful write, re-read the snapshot to get the new hash
                    const freshSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
                    currentBaseHash = freshSnapshot.hash ?? undefined;
                    mergeBaseConfig = structuredClone(nextConfig);
                    (0, logging_js_1.logConfigUpdated)(runtime);
                    return;
                }
                catch (err) {
                    if (err instanceof mutate_js_1.ConfigMutationConflictError && attempt < maxRetries - 1) {
                        // Config was mutated externally (e.g. plugin wrote token during auth setup).
                        // Re-read the on-disk config and merge plugin changes into nextConfig so
                        // the retry won't silently overwrite them.
                        const freshSnapshot = await (0, config_js_1.readConfigFileSnapshot)();
                        currentBaseHash = freshSnapshot.hash ?? undefined;
                        const diskConfig = freshSnapshot.valid
                            ? (freshSnapshot.sourceConfig ?? freshSnapshot.config)
                            : {};
                        nextConfig = mergeWizardConfigOntoLatest(diskConfig, mergeBaseConfig, nextConfig);
                        continue;
                    }
                    throw err;
                }
            }
        };
        const configureWorkspace = async () => {
            const workspaceInput = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
                message: "Workspace directory",
                initialValue: workspaceDir,
            }), runtime);
            workspaceDir = (0, utils_js_1.resolveUserPath)((0, string_coerce_js_1.normalizeOptionalString)(workspaceInput ?? "") || onboard_helpers_js_1.DEFAULT_WORKSPACE);
            if (!snapshot.exists) {
                const indicators = ["MEMORY.md", "memory", ".git"].map((name) => node_path_1.default.join(workspaceDir, name));
                const hasExistingContent = (await Promise.all(indicators.map(async (candidate) => {
                    try {
                        await promises_1.default.access(candidate);
                        return true;
                    }
                    catch {
                        return false;
                    }
                }))).some(Boolean);
                if (hasExistingContent) {
                    (0, note_js_1.note)([
                        `Existing workspace detected at ${workspaceDir}`,
                        "Existing files are preserved. Missing templates may be created, never overwritten.",
                    ].join("\n"), "Existing workspace");
                }
            }
            nextConfig = {
                ...nextConfig,
                agents: {
                    ...nextConfig.agents,
                    defaults: {
                        ...nextConfig.agents?.defaults,
                        workspace: workspaceDir,
                    },
                },
            };
            await (0, onboard_helpers_js_1.ensureWorkspaceAndSessions)(workspaceDir, runtime);
        };
        const configureChannelsSection = async () => {
            const channelMode = await promptChannelMode(runtime);
            if (channelMode === "configure") {
                nextConfig = await (0, onboard_channels_js_1.setupChannels)(nextConfig, runtime, prompter, {
                    allowDisable: true,
                    allowSignalInstall: true,
                    deferStatusUntilSelection: true,
                    skipConfirm: true,
                    skipStatusNote: true,
                });
            }
            else {
                nextConfig = await (0, configure_channels_js_1.removeChannelConfigWizard)(nextConfig, runtime);
            }
        };
        const promptDaemonPort = async () => {
            const portInput = (0, onboard_helpers_js_1.guardCancel)(await (0, configure_shared_js_1.text)({
                message: "Gateway port for service install",
                initialValue: String(gatewayPort),
                validate: (value) => (Number.isFinite(Number(value)) ? undefined : "Invalid port"),
            }), runtime);
            gatewayPort = Number.parseInt(portInput, 10);
        };
        if (opts.sections) {
            const selected = opts.sections;
            if (!selected || selected.length === 0) {
                (0, configure_shared_js_1.outro)("No changes selected.");
                return;
            }
            if (selected.includes("workspace")) {
                await configureWorkspace();
            }
            if (selected.includes("model")) {
                nextConfig = await (0, configure_gateway_auth_js_1.promptAuthConfig)(nextConfig, runtime, prompter);
            }
            if (selected.includes("web")) {
                nextConfig = await promptWebToolsConfig(nextConfig, runtime, prompter);
            }
            if (selected.includes("gateway")) {
                const gateway = await (0, configure_gateway_js_1.promptGatewayConfig)(nextConfig, runtime);
                nextConfig = gateway.config;
                gatewayPort = gateway.port;
            }
            if (selected.includes("channels")) {
                await configureChannelsSection();
            }
            if (selected.includes("plugins")) {
                const { configurePluginConfig } = await Promise.resolve().then(() => __importStar(require("../wizard/setup.plugin-config.js")));
                nextConfig = await configurePluginConfig({
                    config: nextConfig,
                    prompter,
                    workspaceDir: (0, utils_js_1.resolveUserPath)(workspaceDir),
                });
            }
            if (selected.includes("skills")) {
                const wsDir = (0, utils_js_1.resolveUserPath)(workspaceDir);
                nextConfig = await (0, onboard_skills_js_1.setupSkills)(nextConfig, wsDir, runtime, prompter);
            }
            await persistConfig();
            if (selected.includes("daemon")) {
                if (!selected.includes("gateway")) {
                    await promptDaemonPort();
                }
                await (0, configure_daemon_js_1.maybeInstallDaemon)({ runtime, port: gatewayPort });
            }
            if (selected.includes("health")) {
                await runGatewayHealthCheck({ cfg: nextConfig, runtime, port: gatewayPort });
            }
        }
        else {
            let ranSection = false;
            let didConfigureGateway = false;
            while (true) {
                const choice = await promptConfigureSection(runtime, ranSection);
                if (choice === "__continue") {
                    break;
                }
                ranSection = true;
                if (choice === "workspace") {
                    await configureWorkspace();
                    await persistConfig();
                }
                if (choice === "model") {
                    nextConfig = await (0, configure_gateway_auth_js_1.promptAuthConfig)(nextConfig, runtime, prompter);
                    await persistConfig();
                }
                if (choice === "web") {
                    nextConfig = await promptWebToolsConfig(nextConfig, runtime, prompter);
                    await persistConfig();
                }
                if (choice === "gateway") {
                    const gateway = await (0, configure_gateway_js_1.promptGatewayConfig)(nextConfig, runtime);
                    nextConfig = gateway.config;
                    gatewayPort = gateway.port;
                    didConfigureGateway = true;
                    await persistConfig();
                }
                if (choice === "channels") {
                    await configureChannelsSection();
                    await persistConfig();
                }
                if (choice === "plugins") {
                    const { configurePluginConfig } = await Promise.resolve().then(() => __importStar(require("../wizard/setup.plugin-config.js")));
                    nextConfig = await configurePluginConfig({
                        config: nextConfig,
                        prompter,
                        workspaceDir: (0, utils_js_1.resolveUserPath)(workspaceDir),
                    });
                    await persistConfig();
                }
                if (choice === "skills") {
                    const wsDir = (0, utils_js_1.resolveUserPath)(workspaceDir);
                    nextConfig = await (0, onboard_skills_js_1.setupSkills)(nextConfig, wsDir, runtime, prompter);
                    await persistConfig();
                }
                if (choice === "daemon") {
                    if (!didConfigureGateway) {
                        await promptDaemonPort();
                    }
                    await (0, configure_daemon_js_1.maybeInstallDaemon)({
                        runtime,
                        port: gatewayPort,
                    });
                }
                if (choice === "health") {
                    await runGatewayHealthCheck({ cfg: nextConfig, runtime, port: gatewayPort });
                }
            }
            if (!ranSection) {
                if (didSetGatewayMode) {
                    await persistConfig();
                    (0, configure_shared_js_1.outro)("Gateway mode set to local.");
                    return;
                }
                (0, configure_shared_js_1.outro)("No changes selected.");
                return;
            }
        }
        const controlUiAssets = await (0, control_ui_assets_js_1.ensureControlUiAssetsBuilt)(runtime);
        if (!controlUiAssets.ok && controlUiAssets.message) {
            runtime.error(controlUiAssets.message);
        }
        const bind = nextConfig.gateway?.bind ?? "loopback";
        const links = (0, onboard_helpers_js_1.resolveControlUiLinks)({
            bind,
            port: gatewayPort,
            customBindHost: nextConfig.gateway?.customBindHost,
            basePath: nextConfig.gateway?.controlUi?.basePath,
        });
        const newPassword = process.env.OPENCLAW_GATEWAY_PASSWORD ??
            (await resolveGatewaySecretInputForWizard({
                cfg: nextConfig,
                value: nextConfig.gateway?.auth?.password,
                path: "gateway.auth.password",
            }));
        const oldPassword = process.env.OPENCLAW_GATEWAY_PASSWORD ??
            (await resolveGatewaySecretInputForWizard({
                cfg: baseConfig,
                value: baseConfig.gateway?.auth?.password,
                path: "gateway.auth.password",
            }));
        const token = process.env.OPENCLAW_GATEWAY_TOKEN ??
            (await resolveGatewaySecretInputForWizard({
                cfg: nextConfig,
                value: nextConfig.gateway?.auth?.token,
                path: "gateway.auth.token",
            }));
        let gatewayProbe = await (0, onboard_helpers_js_1.probeGatewayReachable)({
            url: links.wsUrl,
            token,
            password: newPassword,
        });
        if (!gatewayProbe.ok && newPassword !== oldPassword && oldPassword) {
            gatewayProbe = await (0, onboard_helpers_js_1.probeGatewayReachable)({
                url: links.wsUrl,
                token,
                password: oldPassword,
            });
        }
        const gatewayStatusLine = gatewayProbe.ok
            ? "Gateway: reachable"
            : `Gateway: not detected${gatewayProbe.detail ? ` (${gatewayProbe.detail})` : ""}`;
        (0, note_js_1.note)([
            `Web UI: ${links.httpUrl}`,
            `Gateway WS: ${links.wsUrl}`,
            gatewayStatusLine,
            "Docs: https://docs.openclaw.ai/web/control-ui",
        ].join("\n"), "Control UI");
        (0, configure_shared_js_1.outro)("Configure complete.");
    }
    catch (err) {
        if (err instanceof prompts_js_1.WizardCancelledError) {
            runtime.exit(1);
            return;
        }
        throw err;
    }
}
