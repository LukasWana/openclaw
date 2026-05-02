"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runChannelLogin = runChannelLogin;
exports.runChannelLogout = runChannelLogout;
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const channel_plugin_resolution_js_1 = require("../commands/channel-setup/channel-plugin-resolution.js");
const config_js_1 = require("../config/config.js");
const plugin_auto_enable_js_1 = require("../config/plugin-auto-enable.js");
const globals_js_1 = require("../globals.js");
const prototype_keys_js_1 = require("../infra/prototype-keys.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
function supportsChannelAuthMode(plugin, mode) {
    return mode === "login" ? Boolean(plugin.auth?.login) : Boolean(plugin.gateway?.logoutAccount);
}
function isConfiguredAuthPlugin(plugin, cfg) {
    const key = plugin.id;
    if ((0, prototype_keys_js_1.isBlockedObjectKey)(key)) {
        return false;
    }
    const channelCfg = cfg.channels?.[key];
    if (channelCfg &&
        typeof channelCfg === "object" &&
        "enabled" in channelCfg &&
        channelCfg.enabled === false) {
        return false;
    }
    for (const accountId of plugin.config.listAccountIds(cfg)) {
        try {
            const account = plugin.config.resolveAccount(cfg, accountId);
            const enabled = plugin.config.isEnabled
                ? plugin.config.isEnabled(account, cfg)
                : account && typeof account === "object"
                    ? (account.enabled ?? true)
                    : true;
            if (enabled) {
                return true;
            }
        }
        catch {
            continue;
        }
    }
    return false;
}
function resolveConfiguredAuthChannelInput(cfg, mode) {
    const configured = (0, index_js_1.listChannelPlugins)()
        .filter((plugin) => supportsChannelAuthMode(plugin, mode))
        .filter((plugin) => isConfiguredAuthPlugin(plugin, cfg))
        .map((plugin) => plugin.id);
    if (configured.length === 1) {
        return configured[0];
    }
    if (configured.length === 0) {
        throw new Error(`Channel is required (no configured channels support ${mode}).`);
    }
    const safeIds = configured.map(ansi_js_1.sanitizeForLog);
    throw new Error(`Channel is required when multiple configured channels support ${mode}: ${safeIds.join(", ")}`);
}
async function resolveChannelPluginForMode(opts, mode, cfg, runtime) {
    const explicitChannel = opts.channel?.trim();
    const channelInput = explicitChannel || resolveConfiguredAuthChannelInput(cfg, mode);
    const normalizedChannelId = (0, index_js_1.normalizeChannelId)(channelInput);
    const resolved = await (0, channel_plugin_resolution_js_1.resolveInstallableChannelPlugin)({
        cfg,
        runtime,
        rawChannel: channelInput,
        ...(normalizedChannelId ? { channelId: normalizedChannelId } : {}),
        allowInstall: true,
        supports: (candidate) => supportsChannelAuthMode(candidate, mode),
    });
    const channelId = resolved.channelId ?? normalizedChannelId;
    if (!channelId) {
        throw new Error(`Unsupported channel: ${channelInput}`);
    }
    const plugin = resolved.plugin;
    if (!plugin || !supportsChannelAuthMode(plugin, mode)) {
        throw new Error(`Channel ${channelId} does not support ${mode}`);
    }
    return {
        cfg: resolved.cfg,
        configChanged: resolved.configChanged,
        channelInput,
        channelId,
        plugin,
    };
}
function resolveAccountContext(plugin, opts, cfg) {
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(opts.account) || (0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg });
    return { accountId };
}
async function runChannelLogin(opts, runtime = runtime_js_1.defaultRuntime) {
    const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: (0, config_js_1.loadConfig)(),
        env: process.env,
    });
    const loadedCfg = autoEnabled.config;
    const { cfg, configChanged, channelInput, plugin } = await resolveChannelPluginForMode(opts, "login", loadedCfg, runtime);
    if (autoEnabled.changes.length > 0 || configChanged) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: cfg,
            baseHash: (await sourceSnapshotPromise)?.hash,
        });
    }
    const login = plugin.auth?.login;
    if (!login) {
        throw new Error(`Channel ${channelInput} does not support login`);
    }
    // Auth-only flow: do not mutate channel config here.
    (0, globals_js_1.setVerbose)(Boolean(opts.verbose));
    const { accountId } = resolveAccountContext(plugin, opts, cfg);
    await login({
        cfg,
        accountId,
        runtime,
        verbose: Boolean(opts.verbose),
        channelInput,
    });
}
async function runChannelLogout(opts, runtime = runtime_js_1.defaultRuntime) {
    const sourceSnapshotPromise = (0, config_js_1.readConfigFileSnapshot)().catch(() => null);
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
        config: (0, config_js_1.loadConfig)(),
        env: process.env,
    });
    const loadedCfg = autoEnabled.config;
    const { cfg, configChanged, channelInput, plugin } = await resolveChannelPluginForMode(opts, "logout", loadedCfg, runtime);
    if (autoEnabled.changes.length > 0 || configChanged) {
        await (0, config_js_1.replaceConfigFile)({
            nextConfig: cfg,
            baseHash: (await sourceSnapshotPromise)?.hash,
        });
    }
    const logoutAccount = plugin.gateway?.logoutAccount;
    if (!logoutAccount) {
        throw new Error(`Channel ${channelInput} does not support logout`);
    }
    // Auth-only flow: resolve account + clear session state only.
    const { accountId } = resolveAccountContext(plugin, opts, cfg);
    const account = plugin.config.resolveAccount(cfg, accountId);
    await logoutAccount({
        cfg,
        accountId,
        account,
        runtime,
    });
}
