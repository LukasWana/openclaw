"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelConfigWrites = resolveChannelConfigWrites;
exports.authorizeConfigWrite = authorizeConfigWrite;
exports.canBypassConfigWritePolicy = canBypassConfigWritePolicy;
exports.formatConfigWriteDeniedMessage = formatConfigWriteDeniedMessage;
exports.mapAllowFromEntries = mapAllowFromEntries;
exports.formatTrimmedAllowFromEntries = formatTrimmedAllowFromEntries;
exports.resolveOptionalConfigString = resolveOptionalConfigString;
exports.adaptScopedAccountAccessor = adaptScopedAccountAccessor;
exports.createScopedAccountConfigAccessors = createScopedAccountConfigAccessors;
exports.createScopedChannelConfigBase = createScopedChannelConfigBase;
exports.createScopedChannelConfigAdapter = createScopedChannelConfigAdapter;
exports.createTopLevelChannelConfigBase = createTopLevelChannelConfigBase;
exports.createTopLevelChannelConfigAdapter = createTopLevelChannelConfigAdapter;
exports.createHybridChannelConfigBase = createHybridChannelConfigBase;
exports.createHybridChannelConfigAdapter = createHybridChannelConfigAdapter;
exports.createScopedDmSecurityResolver = createScopedDmSecurityResolver;
exports.buildAccountScopedDmSecurityPolicy = buildAccountScopedDmSecurityPolicy;
const config_helpers_js_1 = require("../channels/plugins/config-helpers.js");
const config_write_policy_shared_js_1 = require("../channels/plugins/config-write-policy-shared.js");
const command_format_js_1 = require("../cli/command-format.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const INTERNAL_MESSAGE_CHANNEL = "webchat";
function formatPairingApproveHint(channelId) {
    const listCmd = (0, command_format_js_1.formatCliCommand)(`openclaw pairing list ${channelId}`);
    const approveCmd = (0, command_format_js_1.formatCliCommand)(`openclaw pairing approve ${channelId} <code>`);
    return `Approve via: ${listCmd} / ${approveCmd}`;
}
function buildAccountScopedDmSecurityPolicy(params) {
    const resolvedAccountId = params.accountId ?? params.fallbackAccountId ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
    const channelConfig = params.cfg.channels?.[params.channelKey];
    const useAccountPath = Boolean(channelConfig?.accounts?.[resolvedAccountId]);
    const basePath = useAccountPath
        ? `channels.${params.channelKey}.accounts.${resolvedAccountId}.`
        : `channels.${params.channelKey}.`;
    const allowFromPath = `${basePath}${params.allowFromPathSuffix ?? ""}`;
    const policyPath = params.policyPathSuffix != null ? `${basePath}${params.policyPathSuffix}` : undefined;
    return {
        policy: params.policy ?? params.defaultPolicy ?? "pairing",
        allowFrom: params.allowFrom ?? [],
        policyPath,
        allowFromPath,
        approveHint: params.approveHint ?? formatPairingApproveHint(params.approveChannelId ?? params.channelKey),
        normalizeEntry: params.normalizeEntry,
    };
}
function resolveChannelConfigWrites(params) {
    return (0, config_write_policy_shared_js_1.resolveChannelConfigWritesShared)(params);
}
function authorizeConfigWrite(params) {
    return (0, config_write_policy_shared_js_1.authorizeConfigWriteShared)(params);
}
function canBypassConfigWritePolicy(params) {
    return (0, config_write_policy_shared_js_1.canBypassConfigWritePolicyShared)({
        ...params,
        isInternalMessageChannel: (channel) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel) === INTERNAL_MESSAGE_CHANNEL,
    });
}
function formatConfigWriteDeniedMessage(params) {
    return (0, config_write_policy_shared_js_1.formatConfigWriteDeniedMessageShared)(params);
}
/** Coerce mixed allowlist config values into plain strings without trimming or deduping. */
function mapAllowFromEntries(allowFrom) {
    return (allowFrom ?? []).map((entry) => String(entry));
}
/** Normalize user-facing allowlist entries the same way config and doctor flows expect. */
function formatTrimmedAllowFromEntries(allowFrom) {
    return (0, string_normalization_js_1.normalizeStringEntries)(allowFrom);
}
/** Collapse nullable config scalars into a trimmed optional string. */
function resolveOptionalConfigString(value) {
    if (value == null) {
        return undefined;
    }
    const normalized = String(value).trim();
    return normalized || undefined;
}
/** Adapt `{ cfg, accountId }` accessors to callback sites that pass positional args. */
function adaptScopedAccountAccessor(accessor) {
    return (cfg, accountId) => accessor({ cfg, accountId });
}
/** Build the shared allowlist/default target adapter surface for account-scoped channel configs. */
function createScopedAccountConfigAccessors(params) {
    const base = {
        resolveAllowFrom({ cfg, accountId }) {
            return mapAllowFromEntries(params.resolveAllowFrom(params.resolveAccount({ cfg: cfg, accountId })));
        },
        formatAllowFrom({ allowFrom }) {
            return params.formatAllowFrom(allowFrom);
        },
    };
    if (!params.resolveDefaultTo) {
        return base;
    }
    return {
        ...base,
        resolveDefaultTo({ cfg, accountId }) {
            return resolveOptionalConfigString(params.resolveDefaultTo?.(params.resolveAccount({ cfg: cfg, accountId })));
        },
    };
}
function createNamedAccountConfigBase(params) {
    return {
        listAccountIds(cfg) {
            return params.listAccountIds(cfg);
        },
        resolveAccount(cfg, accountId) {
            return params.resolveAccount(cfg, accountId);
        },
        inspectAccount: params.inspectAccount
            ? (cfg, accountId) => params.inspectAccount?.(cfg, accountId)
            : undefined,
        defaultAccountId(cfg) {
            return params.defaultAccountId(cfg);
        },
        setAccountEnabled({ cfg, accountId, enabled }) {
            return params.setAccountEnabled({
                cfg,
                accountId: (0, session_key_js_1.normalizeAccountId)(accountId),
                enabled,
            });
        },
        deleteAccount({ cfg, accountId }) {
            return params.deleteAccount({
                cfg,
                accountId: (0, session_key_js_1.normalizeAccountId)(accountId),
            });
        },
    };
}
function resolveAccessorAccountWithFallback(resolveAccessorAccount, fallbackResolveAccessorAccount) {
    return resolveAccessorAccount ?? fallbackResolveAccessorAccount;
}
function createChannelConfigAdapterWithAccessors(params) {
    return {
        ...params.base,
        ...createScopedAccountConfigAccessors({
            resolveAccount: resolveAccessorAccountWithFallback(params.resolveAccessorAccount, params.fallbackResolveAccessorAccount),
            resolveAllowFrom: params.resolveAllowFrom,
            formatAllowFrom: params.formatAllowFrom,
            resolveDefaultTo: params.resolveDefaultTo,
        }),
    };
}
function createChannelConfigAdapterFromBase(params) {
    return createChannelConfigAdapterWithAccessors({
        base: params.base,
        resolveAccessorAccount: params.resolveAccessorAccount,
        fallbackResolveAccessorAccount: params.resolveAccountForAccessors,
        resolveAllowFrom: params.resolveAllowFrom,
        formatAllowFrom: params.formatAllowFrom,
        resolveDefaultTo: params.resolveDefaultTo,
    });
}
/** Build the common CRUD/config helpers for channels that store multiple named accounts. */
function createScopedChannelConfigBase(params) {
    return createNamedAccountConfigBase({
        listAccountIds: params.listAccountIds,
        resolveAccount: params.resolveAccount,
        inspectAccount: params.inspectAccount,
        defaultAccountId: params.defaultAccountId,
        setAccountEnabled({ cfg, accountId, enabled }) {
            return (0, config_helpers_js_1.setAccountEnabledInConfigSection)({
                cfg,
                sectionKey: params.sectionKey,
                accountId,
                enabled,
                allowTopLevel: params.allowTopLevel ?? true,
            });
        },
        deleteAccount({ cfg, accountId }) {
            return (0, config_helpers_js_1.deleteAccountFromConfigSection)({
                cfg,
                sectionKey: params.sectionKey,
                accountId,
                clearBaseFields: params.clearBaseFields,
            });
        },
    });
}
/** Build the full shared config adapter for account-scoped channels with allowlist/default target accessors. */
function createScopedChannelConfigAdapter(params) {
    return createChannelConfigAdapterFromBase({
        base: createScopedChannelConfigBase({
            sectionKey: params.sectionKey,
            listAccountIds: params.listAccountIds,
            resolveAccount: params.resolveAccount,
            inspectAccount: params.inspectAccount,
            defaultAccountId: params.defaultAccountId,
            clearBaseFields: params.clearBaseFields,
            allowTopLevel: params.allowTopLevel,
        }),
        resolveAccessorAccount: params.resolveAccessorAccount,
        resolveAccountForAccessors({ cfg, accountId }) {
            return params.resolveAccount(cfg, accountId);
        },
        resolveAllowFrom: params.resolveAllowFrom,
        formatAllowFrom: params.formatAllowFrom,
        resolveDefaultTo: params.resolveDefaultTo,
    });
}
function setTopLevelChannelEnabledInConfigSection(params) {
    const section = params.cfg.channels?.[params.sectionKey];
    return {
        ...params.cfg,
        channels: {
            ...params.cfg.channels,
            [params.sectionKey]: {
                ...section,
                enabled: params.enabled,
            },
        },
    };
}
function removeTopLevelChannelConfigSection(params) {
    const nextChannels = { ...params.cfg.channels };
    delete nextChannels[params.sectionKey];
    const nextCfg = { ...params.cfg };
    if (Object.keys(nextChannels).length > 0) {
        nextCfg.channels = nextChannels;
    }
    else {
        delete nextCfg.channels;
    }
    return nextCfg;
}
function clearTopLevelChannelConfigFields(params) {
    const section = params.cfg.channels?.[params.sectionKey];
    if (!section) {
        return params.cfg;
    }
    const nextSection = { ...section };
    for (const field of params.clearBaseFields) {
        delete nextSection[field];
    }
    return {
        ...params.cfg,
        channels: {
            ...params.cfg.channels,
            [params.sectionKey]: nextSection,
        },
    };
}
/** Build CRUD/config helpers for top-level single-account channels. */
function createTopLevelChannelConfigBase(params) {
    return {
        listAccountIds(cfg) {
            return params.listAccountIds?.(cfg) ?? [session_key_js_1.DEFAULT_ACCOUNT_ID];
        },
        resolveAccount(cfg) {
            return params.resolveAccount(cfg);
        },
        inspectAccount: params.inspectAccount
            ? (cfg) => params.inspectAccount?.(cfg)
            : undefined,
        defaultAccountId(cfg) {
            return params.defaultAccountId?.(cfg) ?? session_key_js_1.DEFAULT_ACCOUNT_ID;
        },
        setAccountEnabled({ cfg, enabled }) {
            return setTopLevelChannelEnabledInConfigSection({
                cfg: cfg,
                sectionKey: params.sectionKey,
                enabled,
            });
        },
        deleteAccount({ cfg }) {
            return params.deleteMode === "clear-fields"
                ? clearTopLevelChannelConfigFields({
                    cfg: cfg,
                    sectionKey: params.sectionKey,
                    clearBaseFields: params.clearBaseFields ?? [],
                })
                : removeTopLevelChannelConfigSection({
                    cfg: cfg,
                    sectionKey: params.sectionKey,
                });
        },
    };
}
/** Build the full shared config adapter for top-level single-account channels with allowlist/default target accessors. */
function createTopLevelChannelConfigAdapter(params) {
    return createChannelConfigAdapterFromBase({
        base: createTopLevelChannelConfigBase({
            sectionKey: params.sectionKey,
            resolveAccount: params.resolveAccount,
            listAccountIds: params.listAccountIds,
            defaultAccountId: params.defaultAccountId,
            inspectAccount: params.inspectAccount,
            deleteMode: params.deleteMode,
            clearBaseFields: params.clearBaseFields,
        }),
        resolveAccessorAccount: params.resolveAccessorAccount,
        resolveAccountForAccessors({ cfg }) {
            return params.resolveAccount(cfg);
        },
        resolveAllowFrom: params.resolveAllowFrom,
        formatAllowFrom: params.formatAllowFrom,
        resolveDefaultTo: params.resolveDefaultTo,
    });
}
/** Build CRUD/config helpers for channels where the default account lives at channel root and named accounts live under `accounts`. */
function createHybridChannelConfigBase(params) {
    return createNamedAccountConfigBase({
        listAccountIds: params.listAccountIds,
        resolveAccount: params.resolveAccount,
        inspectAccount: params.inspectAccount,
        defaultAccountId: params.defaultAccountId,
        setAccountEnabled({ cfg, accountId, enabled }) {
            if ((0, session_key_js_1.normalizeAccountId)(accountId) === session_key_js_1.DEFAULT_ACCOUNT_ID) {
                return setTopLevelChannelEnabledInConfigSection({
                    cfg,
                    sectionKey: params.sectionKey,
                    enabled,
                });
            }
            return (0, config_helpers_js_1.setAccountEnabledInConfigSection)({
                cfg,
                sectionKey: params.sectionKey,
                accountId,
                enabled,
            });
        },
        deleteAccount({ cfg, accountId }) {
            if ((0, session_key_js_1.normalizeAccountId)(accountId) === session_key_js_1.DEFAULT_ACCOUNT_ID) {
                if (params.preserveSectionOnDefaultDelete) {
                    return clearTopLevelChannelConfigFields({
                        cfg,
                        sectionKey: params.sectionKey,
                        clearBaseFields: params.clearBaseFields,
                    });
                }
                return (0, config_helpers_js_1.deleteAccountFromConfigSection)({
                    cfg,
                    sectionKey: params.sectionKey,
                    accountId,
                    clearBaseFields: params.clearBaseFields,
                });
            }
            return (0, config_helpers_js_1.deleteAccountFromConfigSection)({
                cfg,
                sectionKey: params.sectionKey,
                accountId,
                clearBaseFields: params.clearBaseFields,
            });
        },
    });
}
/** Build the full shared config adapter for hybrid channels with allowlist/default target accessors. */
function createHybridChannelConfigAdapter(params) {
    return createChannelConfigAdapterFromBase({
        base: createHybridChannelConfigBase({
            sectionKey: params.sectionKey,
            listAccountIds: params.listAccountIds,
            resolveAccount: params.resolveAccount,
            inspectAccount: params.inspectAccount,
            defaultAccountId: params.defaultAccountId,
            clearBaseFields: params.clearBaseFields,
            preserveSectionOnDefaultDelete: params.preserveSectionOnDefaultDelete,
        }),
        resolveAccessorAccount: params.resolveAccessorAccount,
        resolveAccountForAccessors({ cfg, accountId }) {
            return params.resolveAccount(cfg, accountId);
        },
        resolveAllowFrom: params.resolveAllowFrom,
        formatAllowFrom: params.formatAllowFrom,
        resolveDefaultTo: params.resolveDefaultTo,
    });
}
/** Convert account-specific DM security fields into the shared runtime policy resolver shape. */
function createScopedDmSecurityResolver(params) {
    return ({ cfg, accountId, account, }) => buildAccountScopedDmSecurityPolicy({
        cfg,
        channelKey: params.channelKey,
        accountId,
        fallbackAccountId: params.resolveFallbackAccountId?.(account) ?? account.accountId,
        policy: params.resolvePolicy(account),
        allowFrom: params.resolveAllowFrom(account) ?? [],
        defaultPolicy: params.defaultPolicy,
        allowFromPathSuffix: params.allowFromPathSuffix,
        policyPathSuffix: params.policyPathSuffix,
        approveChannelId: params.approveChannelId,
        approveHint: params.approveHint,
        normalizeEntry: params.normalizeEntry,
    });
}
