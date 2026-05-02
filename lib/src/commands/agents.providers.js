"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildProviderStatusIndex = buildProviderStatusIndex;
exports.summarizeBindings = summarizeBindings;
exports.listProvidersForAgent = listProvidersForAgent;
const exposure_js_1 = require("../channels/plugins/exposure.js");
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const session_key_js_1 = require("../routing/session-key.js");
function providerAccountKey(provider, accountId) {
    return `${provider}:${accountId ?? session_key_js_1.DEFAULT_ACCOUNT_ID}`;
}
function isUnresolvedSecretRefResolutionError(error) {
    return (error instanceof Error &&
        typeof error.message === "string" &&
        /unresolved SecretRef/i.test(error.message));
}
function formatChannelAccountLabel(params) {
    const label = (0, index_js_1.getChannelPlugin)(params.provider)?.meta.label ?? params.provider;
    const account = params.name?.trim()
        ? `${params.accountId} (${params.name.trim()})`
        : params.accountId;
    return `${label} ${account}`;
}
function formatProviderState(entry) {
    const parts = [entry.state];
    if (entry.enabled === false && entry.state !== "disabled") {
        parts.push("disabled");
    }
    return parts.join(", ");
}
async function resolveReadOnlyAccount(params) {
    if (params.plugin.config.inspectAccount) {
        return await Promise.resolve(params.plugin.config.inspectAccount(params.cfg, params.accountId));
    }
    return params.plugin.config.resolveAccount(params.cfg, params.accountId);
}
async function buildProviderStatusIndex(cfg) {
    const map = new Map();
    for (const plugin of (0, index_js_1.listChannelPlugins)()) {
        const accountIds = plugin.config.listAccountIds(cfg);
        for (const accountId of accountIds) {
            let account;
            try {
                account = await resolveReadOnlyAccount({ plugin, cfg, accountId });
            }
            catch (error) {
                if (!isUnresolvedSecretRefResolutionError(error)) {
                    throw error;
                }
                map.set(providerAccountKey(plugin.id, accountId), {
                    provider: plugin.id,
                    accountId,
                    state: "not configured",
                    configured: false,
                });
                continue;
            }
            if (!account) {
                continue;
            }
            const snapshot = plugin.config.describeAccount?.(account, cfg);
            const enabled = plugin.config.isEnabled
                ? plugin.config.isEnabled(account, cfg)
                : typeof snapshot?.enabled === "boolean"
                    ? snapshot.enabled
                    : account.enabled;
            const configured = plugin.config.isConfigured
                ? await plugin.config.isConfigured(account, cfg)
                : snapshot?.configured;
            const resolvedEnabled = typeof enabled === "boolean" ? enabled : true;
            const resolvedConfigured = typeof configured === "boolean" ? configured : true;
            const state = plugin.status?.resolveAccountState?.({
                account,
                cfg,
                configured: resolvedConfigured,
                enabled: resolvedEnabled,
            }) ??
                (typeof snapshot?.linked === "boolean"
                    ? snapshot.linked
                        ? "linked"
                        : "not linked"
                    : resolvedConfigured
                        ? "configured"
                        : "not configured");
            const name = snapshot?.name ?? account.name;
            map.set(providerAccountKey(plugin.id, accountId), {
                provider: plugin.id,
                accountId,
                name,
                state,
                enabled,
                configured,
            });
        }
    }
    return map;
}
function resolveDefaultAccountId(cfg, provider) {
    const plugin = (0, index_js_1.getChannelPlugin)(provider);
    if (!plugin) {
        return session_key_js_1.DEFAULT_ACCOUNT_ID;
    }
    return (0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg });
}
function shouldShowProviderEntry(entry, cfg) {
    const plugin = (0, index_js_1.getChannelPlugin)(entry.provider);
    if (!plugin) {
        return Boolean(entry.configured);
    }
    if (!(0, exposure_js_1.isChannelVisibleInConfiguredLists)(plugin.meta)) {
        const providerConfig = cfg[plugin.id];
        return Boolean(entry.configured) || Boolean(providerConfig);
    }
    return Boolean(entry.configured);
}
function formatProviderEntry(entry) {
    const label = formatChannelAccountLabel({
        provider: entry.provider,
        accountId: entry.accountId,
        name: entry.name,
    });
    return `${label}: ${formatProviderState(entry)}`;
}
function summarizeBindings(cfg, bindings) {
    if (bindings.length === 0) {
        return [];
    }
    const seen = new Map();
    for (const binding of bindings) {
        const channel = (0, index_js_1.normalizeChannelId)(binding.match.channel);
        if (!channel) {
            continue;
        }
        const accountId = binding.match.accountId ?? resolveDefaultAccountId(cfg, channel);
        const key = providerAccountKey(channel, accountId);
        if (!seen.has(key)) {
            const label = formatChannelAccountLabel({
                provider: channel,
                accountId,
            });
            seen.set(key, label);
        }
    }
    return [...seen.values()];
}
function listProvidersForAgent(params) {
    const allProviderEntries = [...params.providerStatus.values()];
    const providerLines = [];
    if (params.bindings.length > 0) {
        const seen = new Set();
        for (const binding of params.bindings) {
            const channel = (0, index_js_1.normalizeChannelId)(binding.match.channel);
            if (!channel) {
                continue;
            }
            const accountId = binding.match.accountId ?? resolveDefaultAccountId(params.cfg, channel);
            const key = providerAccountKey(channel, accountId);
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            const status = params.providerStatus.get(key);
            if (status) {
                providerLines.push(formatProviderEntry(status));
            }
            else {
                providerLines.push(`${formatChannelAccountLabel({ provider: channel, accountId })}: unknown`);
            }
        }
        return providerLines;
    }
    if (params.summaryIsDefault) {
        for (const entry of allProviderEntries) {
            if (shouldShowProviderEntry(entry, params.cfg)) {
                providerLines.push(formatProviderEntry(entry));
            }
        }
    }
    return providerLines;
}
