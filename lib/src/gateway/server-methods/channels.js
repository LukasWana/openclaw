"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.channelsHandlers = void 0;
exports.logoutChannelAccount = logoutChannelAccount;
const catalog_js_1 = require("../../channels/plugins/catalog.js");
const helpers_js_1 = require("../../channels/plugins/helpers.js");
const index_js_1 = require("../../channels/plugins/index.js");
const status_js_1 = require("../../channels/plugins/status.js");
const config_js_1 = require("../../config/config.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const channel_activity_js_1 = require("../../infra/channel-activity.js");
const session_key_js_1 = require("../../routing/session-key.js");
const runtime_js_1 = require("../../runtime.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const index_js_2 = require("../protocol/index.js");
const ws_log_js_1 = require("../ws-log.js");
async function logoutChannelAccount(params) {
    const resolvedAccountId = (0, string_coerce_js_1.normalizeOptionalString)(params.accountId) ||
        params.plugin.config.defaultAccountId?.(params.cfg) ||
        params.plugin.config.listAccountIds(params.cfg)[0] ||
        session_key_js_1.DEFAULT_ACCOUNT_ID;
    const account = params.plugin.config.resolveAccount(params.cfg, resolvedAccountId);
    await params.context.stopChannel(params.channelId, resolvedAccountId);
    const result = await params.plugin.gateway?.logoutAccount?.({
        cfg: params.cfg,
        accountId: resolvedAccountId,
        account,
        runtime: runtime_js_1.defaultRuntime,
    });
    if (!result) {
        throw new Error(`Channel ${params.channelId} does not support logout`);
    }
    const cleared = result.cleared;
    const loggedOut = typeof result.loggedOut === "boolean" ? result.loggedOut : cleared;
    if (loggedOut) {
        params.context.markChannelLoggedOut(params.channelId, true, resolvedAccountId);
    }
    return {
        channel: params.channelId,
        accountId: resolvedAccountId,
        ...result,
        cleared,
    };
}
exports.channelsHandlers = {
    "channels.status": async ({ params, respond, context }) => {
        if (!(0, index_js_2.validateChannelsStatusParams)(params)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid channels.status params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateChannelsStatusParams.errors)}`));
            return;
        }
        const probe = params.probe === true;
        const timeoutMsRaw = params.timeoutMs;
        const timeoutMs = typeof timeoutMsRaw === "number" ? Math.max(1000, timeoutMsRaw) : 10000;
        const cfg = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({
            config: (0, config_js_1.loadConfig)(),
            env: process.env,
        }).config;
        const runtime = context.getRuntimeSnapshot();
        const plugins = (0, index_js_1.listChannelPlugins)();
        const pluginMap = new Map(plugins.map((plugin) => [plugin.id, plugin]));
        const resolveRuntimeSnapshot = (channelId, accountId, defaultAccountId) => {
            const accounts = runtime.channelAccounts[channelId];
            const defaultRuntime = runtime.channels[channelId];
            const raw = accounts?.[accountId] ?? (accountId === defaultAccountId ? defaultRuntime : undefined);
            if (!raw) {
                return undefined;
            }
            return raw;
        };
        const isAccountEnabled = (plugin, account) => plugin.config.isEnabled
            ? plugin.config.isEnabled(account, cfg)
            : !account ||
                typeof account !== "object" ||
                account.enabled !== false;
        const buildChannelAccounts = async (channelId) => {
            const plugin = pluginMap.get(channelId);
            if (!plugin) {
                return {
                    accounts: [],
                    defaultAccountId: session_key_js_1.DEFAULT_ACCOUNT_ID,
                    defaultAccount: undefined,
                    resolvedAccounts: {},
                };
            }
            const accountIds = plugin.config.listAccountIds(cfg);
            const defaultAccountId = (0, helpers_js_1.resolveChannelDefaultAccountId)({
                plugin,
                cfg,
                accountIds,
            });
            const accounts = [];
            const resolvedAccounts = {};
            for (const accountId of accountIds) {
                const account = plugin.config.resolveAccount(cfg, accountId);
                const enabled = isAccountEnabled(plugin, account);
                resolvedAccounts[accountId] = account;
                let probeResult;
                let lastProbeAt = null;
                if (probe && enabled && plugin.status?.probeAccount) {
                    let configured = true;
                    if (plugin.config.isConfigured) {
                        configured = await plugin.config.isConfigured(account, cfg);
                    }
                    if (configured) {
                        probeResult = await plugin.status.probeAccount({
                            account,
                            timeoutMs,
                            cfg,
                        });
                        lastProbeAt = Date.now();
                    }
                }
                let auditResult;
                if (probe && enabled && plugin.status?.auditAccount) {
                    let configured = true;
                    if (plugin.config.isConfigured) {
                        configured = await plugin.config.isConfigured(account, cfg);
                    }
                    if (configured) {
                        auditResult = await plugin.status.auditAccount({
                            account,
                            timeoutMs,
                            cfg,
                            probe: probeResult,
                        });
                    }
                }
                const runtimeSnapshot = resolveRuntimeSnapshot(channelId, accountId, defaultAccountId);
                const snapshot = await (0, status_js_1.buildChannelAccountSnapshot)({
                    plugin,
                    cfg,
                    accountId,
                    runtime: runtimeSnapshot,
                    probe: probeResult,
                    audit: auditResult,
                });
                if (lastProbeAt) {
                    snapshot.lastProbeAt = lastProbeAt;
                }
                const activity = (0, channel_activity_js_1.getChannelActivity)({
                    channel: channelId,
                    accountId,
                });
                if (snapshot.lastInboundAt == null) {
                    snapshot.lastInboundAt = activity.inboundAt;
                }
                if (snapshot.lastOutboundAt == null) {
                    snapshot.lastOutboundAt = activity.outboundAt;
                }
                accounts.push(snapshot);
            }
            const defaultAccount = accounts.find((entry) => entry.accountId === defaultAccountId) ?? accounts[0];
            return { accounts, defaultAccountId, defaultAccount, resolvedAccounts };
        };
        const uiCatalog = (0, catalog_js_1.buildChannelUiCatalog)(plugins);
        const payload = {
            ts: Date.now(),
            channelOrder: uiCatalog.order,
            channelLabels: uiCatalog.labels,
            channelDetailLabels: uiCatalog.detailLabels,
            channelSystemImages: uiCatalog.systemImages,
            channelMeta: uiCatalog.entries,
            channels: {},
            channelAccounts: {},
            channelDefaultAccountId: {},
        };
        const channelsMap = payload.channels;
        const accountsMap = payload.channelAccounts;
        const defaultAccountIdMap = payload.channelDefaultAccountId;
        for (const plugin of plugins) {
            const { accounts, defaultAccountId, defaultAccount, resolvedAccounts } = await buildChannelAccounts(plugin.id);
            const fallbackAccount = resolvedAccounts[defaultAccountId] ?? plugin.config.resolveAccount(cfg, defaultAccountId);
            const summary = plugin.status?.buildChannelSummary
                ? await plugin.status.buildChannelSummary({
                    account: fallbackAccount,
                    cfg,
                    defaultAccountId,
                    snapshot: defaultAccount ??
                        {
                            accountId: defaultAccountId,
                        },
                })
                : {
                    configured: defaultAccount?.configured ?? false,
                };
            channelsMap[plugin.id] = summary;
            accountsMap[plugin.id] = accounts;
            defaultAccountIdMap[plugin.id] = defaultAccountId;
        }
        respond(true, payload, undefined);
    },
    "channels.logout": async ({ params, respond, context }) => {
        if (!(0, index_js_2.validateChannelsLogoutParams)(params)) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `invalid channels.logout params: ${(0, index_js_2.formatValidationErrors)(index_js_2.validateChannelsLogoutParams.errors)}`));
            return;
        }
        const rawChannel = params.channel;
        const channelId = typeof rawChannel === "string" ? (0, index_js_1.normalizeChannelId)(rawChannel) : null;
        if (!channelId) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, "invalid channels.logout channel"));
            return;
        }
        const plugin = (0, index_js_1.getChannelPlugin)(channelId);
        if (!plugin?.gateway?.logoutAccount) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, `channel ${channelId} does not support logout`));
            return;
        }
        const accountIdRaw = params.accountId;
        const accountId = (0, string_coerce_js_1.normalizeOptionalString)(accountIdRaw);
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        if (!snapshot.valid) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.INVALID_REQUEST, "config invalid; fix it before logging out"));
            return;
        }
        try {
            const payload = await logoutChannelAccount({
                channelId,
                accountId,
                cfg: snapshot.config ?? {},
                context,
                plugin,
            });
            respond(true, payload, undefined);
        }
        catch (err) {
            respond(false, undefined, (0, index_js_2.errorShape)(index_js_2.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
};
