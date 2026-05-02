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
exports.channelsRemoveCommand = channelsRemoveCommand;
const helpers_js_1 = require("../../channels/plugins/helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const config_js_1 = require("../../config/config.js");
const session_key_js_1 = require("../../routing/session-key.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const clack_prompter_js_1 = require("../../wizard/clack-prompter.js");
const shared_js_1 = require("./shared.js");
function listAccountIds(cfg, channel) {
    const plugin = (0, index_js_1.getChannelPlugin)(channel);
    if (!plugin) {
        return [];
    }
    return plugin.config.listAccountIds(cfg);
}
async function channelsRemoveCommand(opts, runtime = runtime_js_1.defaultRuntime, params) {
    const configSnapshot = await (0, shared_js_1.requireValidConfigFileSnapshot)(runtime);
    if (!configSnapshot) {
        return;
    }
    const baseHash = configSnapshot.hash;
    let cfg = (configSnapshot.sourceConfig ?? configSnapshot.config);
    const useWizard = (0, shared_js_1.shouldUseWizard)(params);
    const prompter = useWizard ? (0, clack_prompter_js_1.createClackPrompter)() : null;
    const rawChannel = (0, string_coerce_js_1.normalizeOptionalString)(opts.channel) ?? "";
    let channel = (0, index_js_1.normalizeChannelId)(rawChannel);
    let accountId = (0, session_key_js_1.normalizeAccountId)(opts.account);
    const deleteConfig = Boolean(opts.delete);
    if (useWizard && prompter) {
        await prompter.intro("Remove channel account");
        const selectedChannel = await prompter.select({
            message: "Channel",
            options: (0, index_js_1.listChannelPlugins)().map((plugin) => ({
                value: plugin.id,
                label: plugin.meta.label,
            })),
        });
        channel = selectedChannel;
        accountId = await (async () => {
            const ids = listAccountIds(cfg, selectedChannel);
            const choice = await prompter.select({
                message: "Account",
                options: ids.map((id) => ({
                    value: id,
                    label: id === session_key_js_1.DEFAULT_ACCOUNT_ID ? "default (primary)" : id,
                })),
                initialValue: ids[0] ?? session_key_js_1.DEFAULT_ACCOUNT_ID,
            });
            return (0, session_key_js_1.normalizeAccountId)(choice);
        })();
        const wantsDisable = await prompter.confirm({
            message: `Disable ${(0, shared_js_1.channelLabel)(selectedChannel)} account "${accountId}"? (keeps config)`,
            initialValue: true,
        });
        if (!wantsDisable) {
            await prompter.outro("Cancelled.");
            return;
        }
    }
    else {
        if (!rawChannel) {
            runtime.error("Channel is required. Use --channel <name>.");
            runtime.exit(1);
            return;
        }
        if (!deleteConfig) {
            const confirm = (0, clack_prompter_js_1.createClackPrompter)();
            const channelPromptLabel = channel ? (0, shared_js_1.channelLabel)(channel) : rawChannel;
            const ok = await confirm.confirm({
                message: `Disable ${channelPromptLabel} account "${accountId}"? (keeps config)`,
                initialValue: true,
            });
            if (!ok) {
                return;
            }
        }
    }
    const shouldResolveInstallablePlugin = !useWizard && rawChannel && (!channel || !(0, index_js_1.getChannelPlugin)(channel));
    const resolvedPluginState = shouldResolveInstallablePlugin
        ? await (async () => {
            const { resolveInstallableChannelPlugin } = await Promise.resolve().then(() => __importStar(require("../channel-setup/channel-plugin-resolution.js")));
            return await resolveInstallableChannelPlugin({
                cfg,
                runtime,
                rawChannel,
                allowInstall: true,
            });
        })()
        : null;
    if (resolvedPluginState?.configChanged) {
        cfg = resolvedPluginState.cfg;
    }
    const resolvedChannel = resolvedPluginState?.channelId ?? channel;
    if (!resolvedChannel) {
        runtime.error(`Unknown channel: ${rawChannel}`);
        runtime.exit(1);
        return;
    }
    channel = resolvedChannel;
    const plugin = resolvedPluginState?.plugin ?? (0, index_js_1.getChannelPlugin)(resolvedChannel);
    if (!plugin) {
        runtime.error(`Unknown channel: ${resolvedChannel}`);
        runtime.exit(1);
        return;
    }
    const resolvedChannelId = resolvedChannel;
    const resolvedAccountId = (0, session_key_js_1.normalizeAccountId)(accountId) ?? (0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg });
    const accountKey = resolvedAccountId || session_key_js_1.DEFAULT_ACCOUNT_ID;
    let next = { ...cfg };
    const prevCfg = cfg;
    if (deleteConfig) {
        if (!plugin.config.deleteAccount) {
            runtime.error(`Channel ${channel} does not support delete.`);
            runtime.exit(1);
            return;
        }
        next = plugin.config.deleteAccount({
            cfg: next,
            accountId: resolvedAccountId,
        });
        await plugin.lifecycle?.onAccountRemoved?.({
            prevCfg,
            accountId: resolvedAccountId,
            runtime,
        });
    }
    else {
        if (!plugin.config.setAccountEnabled) {
            runtime.error(`Channel ${channel} does not support disable.`);
            runtime.exit(1);
            return;
        }
        next = plugin.config.setAccountEnabled({
            cfg: next,
            accountId: resolvedAccountId,
            enabled: false,
        });
        await plugin.lifecycle?.onAccountConfigChanged?.({
            prevCfg,
            nextCfg: next,
            accountId: resolvedAccountId,
            runtime,
        });
    }
    await (0, config_js_1.replaceConfigFile)({
        nextConfig: next,
        ...(baseHash !== undefined ? { baseHash } : {}),
    });
    if (useWizard && prompter) {
        await prompter.outro(deleteConfig
            ? `Deleted ${(0, shared_js_1.channelLabel)(resolvedChannelId)} account "${accountKey}".`
            : `Disabled ${(0, shared_js_1.channelLabel)(resolvedChannelId)} account "${accountKey}".`);
    }
    else {
        runtime.log(deleteConfig
            ? `Deleted ${(0, shared_js_1.channelLabel)(resolvedChannelId)} account "${accountKey}".`
            : `Disabled ${(0, shared_js_1.channelLabel)(resolvedChannelId)} account "${accountKey}".`);
    }
}
