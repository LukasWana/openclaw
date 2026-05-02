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
exports.channelsAddCommand = channelsAddCommand;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const helpers_js_1 = require("../../channels/plugins/helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const setup_helpers_js_1 = require("../../channels/plugins/setup-helpers.js");
const config_js_1 = require("../../config/config.js");
const session_key_js_1 = require("../../routing/session-key.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const clack_prompter_js_1 = require("../../wizard/clack-prompter.js");
const agents_bindings_js_1 = require("../agents.bindings.js");
const add_mutators_js_1 = require("./add-mutators.js");
const shared_js_1 = require("./shared.js");
async function resolveCatalogChannelEntry(raw, cfg) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!trimmed) {
        return undefined;
    }
    const { listChannelPluginCatalogEntries } = await Promise.resolve().then(() => __importStar(require("../../channels/plugins/catalog.js")));
    const workspaceDir = cfg ? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg)) : undefined;
    return listChannelPluginCatalogEntries({ workspaceDir }).find((entry) => {
        if ((0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id) === trimmed) {
            return true;
        }
        return (entry.meta.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === trimmed);
    });
}
async function channelsAddCommand(opts, runtime = runtime_js_1.defaultRuntime, params) {
    const configSnapshot = await (0, shared_js_1.requireValidConfigFileSnapshot)(runtime);
    if (!configSnapshot) {
        return;
    }
    const cfg = (configSnapshot.sourceConfig ?? configSnapshot.config);
    const baseHash = configSnapshot.hash;
    let nextConfig = cfg;
    const useWizard = (0, shared_js_1.shouldUseWizard)(params);
    if (useWizard) {
        const [{ buildAgentSummaries }, onboardChannels] = await Promise.all([
            Promise.resolve().then(() => __importStar(require("../agents.config.js"))),
            Promise.resolve().then(() => __importStar(require("../onboard-channels.js"))),
        ]);
        const prompter = (0, clack_prompter_js_1.createClackPrompter)();
        const postWriteHooks = onboardChannels.createChannelOnboardingPostWriteHookCollector();
        let selection = [];
        const accountIds = {};
        const resolvedPlugins = new Map();
        await prompter.intro("Channel setup");
        let nextConfig = await onboardChannels.setupChannels(cfg, runtime, prompter, {
            allowDisable: false,
            allowSignalInstall: true,
            onPostWriteHook: (hook) => {
                postWriteHooks.collect(hook);
            },
            promptAccountIds: true,
            onSelection: (value) => {
                selection = value;
            },
            onAccountId: (channel, accountId) => {
                accountIds[channel] = accountId;
            },
            onResolvedPlugin: (channel, plugin) => {
                resolvedPlugins.set(channel, plugin);
            },
        });
        if (selection.length === 0) {
            await prompter.outro("No channels selected.");
            return;
        }
        const wantsNames = await prompter.confirm({
            message: "Add display names for these accounts? (optional)",
            initialValue: false,
        });
        if (wantsNames) {
            for (const channel of selection) {
                const accountId = accountIds[channel] ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
                const plugin = resolvedPlugins.get(channel) ?? (0, index_js_1.getChannelPlugin)(channel);
                const account = plugin?.config.resolveAccount(nextConfig, accountId);
                const snapshot = plugin?.config.describeAccount?.(account, nextConfig);
                const existingName = snapshot?.name ?? account?.name;
                const name = await prompter.text({
                    message: `${channel} account name (${accountId})`,
                    initialValue: existingName,
                });
                if (name?.trim()) {
                    nextConfig = (0, add_mutators_js_1.applyAccountName)({
                        cfg: nextConfig,
                        channel,
                        accountId,
                        name,
                        plugin,
                    });
                }
            }
        }
        const bindTargets = selection
            .map((channel) => ({
            channel,
            accountId: accountIds[channel]?.trim(),
        }))
            .filter((value) => Boolean(value.accountId));
        if (bindTargets.length > 0) {
            const bindNow = await prompter.confirm({
                message: "Bind configured channel accounts to agents now?",
                initialValue: true,
            });
            if (bindNow) {
                const agentSummaries = buildAgentSummaries(nextConfig);
                const defaultAgentId = (0, agent_scope_js_1.resolveDefaultAgentId)(nextConfig);
                for (const target of bindTargets) {
                    const targetAgentId = await prompter.select({
                        message: `Route ${target.channel} account "${target.accountId}" to agent`,
                        options: agentSummaries.map((agent) => ({
                            value: agent.id,
                            label: agent.isDefault ? `${agent.id} (default)` : agent.id,
                        })),
                        initialValue: defaultAgentId,
                    });
                    const bindingResult = (0, agents_bindings_js_1.applyAgentBindings)(nextConfig, [
                        {
                            agentId: targetAgentId,
                            match: { channel: target.channel, accountId: target.accountId },
                        },
                    ]);
                    nextConfig = bindingResult.config;
                    if (bindingResult.added.length > 0 || bindingResult.updated.length > 0) {
                        await prompter.note([
                            ...bindingResult.added.map((binding) => `Added: ${(0, agents_bindings_js_1.describeBinding)(binding)}`),
                            ...bindingResult.updated.map((binding) => `Updated: ${(0, agents_bindings_js_1.describeBinding)(binding)}`),
                        ].join("\n"), "Routing bindings");
                    }
                    if (bindingResult.conflicts.length > 0) {
                        await prompter.note([
                            "Skipped bindings already claimed by another agent:",
                            ...bindingResult.conflicts.map((conflict) => `- ${(0, agents_bindings_js_1.describeBinding)(conflict.binding)} (agent=${conflict.existingAgentId})`),
                        ].join("\n"), "Routing bindings");
                    }
                }
            }
        }
        await (0, config_js_1.replaceConfigFile)({
            nextConfig,
            ...(baseHash !== undefined ? { baseHash } : {}),
        });
        await onboardChannels.runCollectedChannelOnboardingPostWriteHooks({
            hooks: postWriteHooks.drain(),
            cfg: nextConfig,
            runtime,
        });
        await prompter.outro("Channels updated.");
        return;
    }
    const rawChannel = opts.channel ?? "";
    let channel = (0, index_js_1.normalizeChannelId)(rawChannel);
    let catalogEntry = channel ? undefined : await resolveCatalogChannelEntry(rawChannel, nextConfig);
    const resolveWorkspaceDir = () => (0, agent_scope_js_1.resolveAgentWorkspaceDir)(nextConfig, (0, agent_scope_js_1.resolveDefaultAgentId)(nextConfig));
    // May trigger loadOpenClawPlugins on cache miss (disk scan + jiti import)
    const loadScopedPlugin = async (channelId, pluginId) => {
        const existing = (0, index_js_1.getChannelPlugin)(channelId);
        if (existing) {
            return existing;
        }
        const { loadChannelSetupPluginRegistrySnapshotForChannel } = await Promise.resolve().then(() => __importStar(require("../channel-setup/plugin-install.js")));
        const snapshot = loadChannelSetupPluginRegistrySnapshotForChannel({
            cfg: nextConfig,
            runtime,
            channel: channelId,
            ...(pluginId ? { pluginId } : {}),
            workspaceDir: resolveWorkspaceDir(),
        });
        return (snapshot.channels.find((entry) => entry.plugin.id === channelId)?.plugin ??
            snapshot.channelSetups.find((entry) => entry.plugin.id === channelId)?.plugin);
    };
    if (!channel && catalogEntry) {
        const workspaceDir = resolveWorkspaceDir();
        const { isCatalogChannelInstalled } = await Promise.resolve().then(() => __importStar(require("../channel-setup/discovery.js")));
        if (!isCatalogChannelInstalled({
            cfg: nextConfig,
            entry: catalogEntry,
            workspaceDir,
        })) {
            const { ensureChannelSetupPluginInstalled } = await Promise.resolve().then(() => __importStar(require("../channel-setup/plugin-install.js")));
            const prompter = (0, clack_prompter_js_1.createClackPrompter)();
            const result = await ensureChannelSetupPluginInstalled({
                cfg: nextConfig,
                entry: catalogEntry,
                prompter,
                runtime,
                workspaceDir,
            });
            nextConfig = result.cfg;
            if (!result.installed) {
                return;
            }
            catalogEntry = {
                ...catalogEntry,
                ...(result.pluginId ? { pluginId: result.pluginId } : {}),
            };
        }
        channel = (0, index_js_1.normalizeChannelId)(catalogEntry.id) ?? catalogEntry.id;
    }
    if (!channel) {
        const hint = catalogEntry
            ? `Plugin ${catalogEntry.meta.label} could not be loaded after install.`
            : `Unknown channel: ${rawChannel}`;
        runtime.error(hint);
        runtime.exit(1);
        return;
    }
    const plugin = await loadScopedPlugin(channel, catalogEntry?.pluginId);
    if (!plugin?.setup?.applyAccountConfig) {
        runtime.error(`Channel ${channel} does not support add.`);
        runtime.exit(1);
        return;
    }
    const useEnv = opts.useEnv === true;
    const initialSyncLimit = typeof opts.initialSyncLimit === "number"
        ? opts.initialSyncLimit
        : typeof opts.initialSyncLimit === "string" && opts.initialSyncLimit.trim()
            ? Number.parseInt(opts.initialSyncLimit, 10)
            : undefined;
    const groupChannels = (0, helpers_js_1.parseOptionalDelimitedEntries)(opts.groupChannels);
    const dmAllowlist = (0, helpers_js_1.parseOptionalDelimitedEntries)(opts.dmAllowlist);
    const input = {
        name: opts.name,
        token: opts.token,
        privateKey: opts.privateKey,
        tokenFile: opts.tokenFile,
        botToken: opts.botToken,
        appToken: opts.appToken,
        signalNumber: opts.signalNumber,
        cliPath: opts.cliPath,
        dbPath: opts.dbPath,
        service: opts.service,
        region: opts.region,
        authDir: opts.authDir,
        httpUrl: opts.httpUrl,
        httpHost: opts.httpHost,
        httpPort: opts.httpPort,
        webhookPath: opts.webhookPath,
        webhookUrl: opts.webhookUrl,
        audienceType: opts.audienceType,
        audience: opts.audience,
        homeserver: opts.homeserver,
        userId: opts.userId,
        accessToken: opts.accessToken,
        password: opts.password,
        deviceName: opts.deviceName,
        initialSyncLimit,
        useEnv,
        ship: opts.ship,
        url: opts.url,
        relayUrls: opts.relayUrls,
        code: opts.code,
        groupChannels,
        dmAllowlist,
        autoDiscoverChannels: opts.autoDiscoverChannels,
    };
    const accountId = plugin.setup.resolveAccountId?.({
        cfg: nextConfig,
        accountId: opts.account,
        input,
    }) ?? (0, session_key_js_1.normalizeAccountId)(opts.account);
    const validationError = plugin.setup.validateInput?.({
        cfg: nextConfig,
        accountId,
        input,
    });
    if (validationError) {
        runtime.error(validationError);
        runtime.exit(1);
        return;
    }
    const prevConfig = nextConfig;
    if (accountId !== session_key_js_1.DEFAULT_ACCOUNT_ID) {
        nextConfig = (0, setup_helpers_js_1.moveSingleAccountChannelSectionToDefaultAccount)({
            cfg: nextConfig,
            channelKey: channel,
        });
    }
    nextConfig = (0, add_mutators_js_1.applyChannelAccountConfig)({
        cfg: nextConfig,
        channel,
        accountId,
        input,
        plugin,
    });
    await plugin.lifecycle?.onAccountConfigChanged?.({
        prevCfg: prevConfig,
        nextCfg: nextConfig,
        accountId,
        runtime,
    });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    runtime.log(`Added ${(0, shared_js_1.channelLabel)(channel)} account "${accountId}".`);
    const afterAccountConfigWritten = plugin.setup?.afterAccountConfigWritten;
    if (afterAccountConfigWritten) {
        const { runCollectedChannelOnboardingPostWriteHooks } = await Promise.resolve().then(() => __importStar(require("../onboard-channels.js")));
        await runCollectedChannelOnboardingPostWriteHooks({
            hooks: [
                {
                    channel,
                    accountId,
                    run: async ({ cfg: writtenCfg, runtime: hookRuntime }) => await afterAccountConfigWritten({
                        previousCfg: cfg,
                        cfg: writtenCfg,
                        accountId,
                        input,
                        runtime: hookRuntime,
                    }),
                },
            ],
            cfg: nextConfig,
            runtime,
        });
    }
}
