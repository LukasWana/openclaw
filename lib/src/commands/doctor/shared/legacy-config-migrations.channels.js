"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_CHANNELS = void 0;
const legacy_shared_js_1 = require("../../../config/legacy.shared.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
function hasOwnKey(target, key) {
    return Object.prototype.hasOwnProperty.call(target, key);
}
function normalizeStreamingMode(value) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? null;
}
function parseStreamingMode(value) {
    const normalized = normalizeStreamingMode(value);
    if (normalized === "off" ||
        normalized === "partial" ||
        normalized === "block" ||
        normalized === "progress") {
        return normalized;
    }
    return null;
}
function parseTelegramPreviewStreamMode(value) {
    const parsed = parseStreamingMode(value);
    if (!parsed) {
        return null;
    }
    return parsed === "progress" ? "partial" : parsed;
}
function parseSlackLegacyDraftStreamMode(value) {
    const normalized = normalizeStreamingMode(value);
    if (normalized === "replace" || normalized === "status_final" || normalized === "append") {
        return normalized;
    }
    return null;
}
function mapSlackLegacyDraftStreamModeToStreaming(mode) {
    if (mode === "append") {
        return "block";
    }
    if (mode === "status_final") {
        return "progress";
    }
    return "partial";
}
function resolveTelegramPreviewStreamMode(params = {}) {
    const parsedStreaming = parseStreamingMode(params.streaming);
    if (parsedStreaming) {
        return parsedStreaming === "progress" ? "partial" : parsedStreaming;
    }
    const legacy = parseTelegramPreviewStreamMode(params.streamMode);
    if (legacy) {
        return legacy;
    }
    if (typeof params.streaming === "boolean") {
        return params.streaming ? "partial" : "off";
    }
    return "partial";
}
function resolveSlackStreamingMode(params = {}) {
    const parsedStreaming = parseStreamingMode(params.streaming);
    if (parsedStreaming) {
        return parsedStreaming;
    }
    const legacyStreamMode = parseSlackLegacyDraftStreamMode(params.streamMode);
    if (legacyStreamMode) {
        return mapSlackLegacyDraftStreamModeToStreaming(legacyStreamMode);
    }
    if (typeof params.streaming === "boolean") {
        return params.streaming ? "partial" : "off";
    }
    return "partial";
}
function resolveSlackNativeStreaming(params = {}) {
    if (typeof params.nativeStreaming === "boolean") {
        return params.nativeStreaming;
    }
    if (typeof params.streaming === "boolean") {
        return params.streaming;
    }
    return true;
}
function hasLegacyThreadBindingTtl(value) {
    const threadBindings = (0, legacy_shared_js_1.getRecord)(value);
    return Boolean(threadBindings && hasOwnKey(threadBindings, "ttlHours"));
}
function hasLegacyThreadBindingTtlInAccounts(value) {
    const accounts = (0, legacy_shared_js_1.getRecord)(value);
    if (!accounts) {
        return false;
    }
    return Object.values(accounts).some((entry) => hasLegacyThreadBindingTtl((0, legacy_shared_js_1.getRecord)(entry)?.threadBindings));
}
function migrateThreadBindingsTtlHoursForPath(params) {
    const threadBindings = (0, legacy_shared_js_1.getRecord)(params.owner.threadBindings);
    if (!threadBindings || !hasOwnKey(threadBindings, "ttlHours")) {
        return false;
    }
    const hadIdleHours = threadBindings.idleHours !== undefined;
    if (!hadIdleHours) {
        threadBindings.idleHours = threadBindings.ttlHours;
    }
    delete threadBindings.ttlHours;
    params.owner.threadBindings = threadBindings;
    if (hadIdleHours) {
        params.changes.push(`Removed ${params.pathPrefix}.threadBindings.ttlHours (${params.pathPrefix}.threadBindings.idleHours already set).`);
    }
    else {
        params.changes.push(`Moved ${params.pathPrefix}.threadBindings.ttlHours → ${params.pathPrefix}.threadBindings.idleHours.`);
    }
    return true;
}
function hasLegacyThreadBindingTtlInAnyChannel(value) {
    const channels = (0, legacy_shared_js_1.getRecord)(value);
    if (!channels) {
        return false;
    }
    return Object.values(channels).some((entry) => {
        const channel = (0, legacy_shared_js_1.getRecord)(entry);
        if (!channel) {
            return false;
        }
        return (hasLegacyThreadBindingTtl(channel.threadBindings) ||
            hasLegacyThreadBindingTtlInAccounts(channel.accounts));
    });
}
function hasLegacyTelegramStreamingKeys(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    if (!entry) {
        return false;
    }
    return (entry.streamMode !== undefined ||
        typeof entry.streaming === "boolean" ||
        typeof entry.streaming === "string" ||
        hasOwnKey(entry, "chunkMode") ||
        hasOwnKey(entry, "blockStreaming") ||
        hasOwnKey(entry, "draftChunk") ||
        hasOwnKey(entry, "blockStreamingCoalesce"));
}
function hasLegacySlackStreamingKeys(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    if (!entry) {
        return false;
    }
    return (entry.streamMode !== undefined ||
        typeof entry.streaming === "boolean" ||
        typeof entry.streaming === "string" ||
        hasOwnKey(entry, "chunkMode") ||
        hasOwnKey(entry, "blockStreaming") ||
        hasOwnKey(entry, "blockStreamingCoalesce") ||
        hasOwnKey(entry, "nativeStreaming"));
}
function ensureNestedRecord(owner, key) {
    const existing = (0, legacy_shared_js_1.getRecord)(owner[key]);
    if (existing) {
        return existing;
    }
    const created = {};
    owner[key] = created;
    return created;
}
function moveLegacyStreamingShapeForPath(params) {
    let changed = false;
    const legacyStreaming = params.entry.streaming;
    const legacyStreamingInput = {
        ...params.entry,
        streaming: legacyStreaming,
    };
    const legacyNativeTransportInput = {
        nativeStreaming: params.entry.nativeStreaming,
        streaming: legacyStreaming,
    };
    const hadLegacyStreamMode = hasOwnKey(params.entry, "streamMode");
    const hadLegacyStreamingScalar = typeof legacyStreaming === "string" || typeof legacyStreaming === "boolean";
    if (params.resolveMode && (hadLegacyStreamMode || hadLegacyStreamingScalar)) {
        const streaming = ensureNestedRecord(params.entry, "streaming");
        if (!hasOwnKey(streaming, "mode")) {
            const resolvedMode = params.resolveMode(legacyStreamingInput);
            streaming.mode = resolvedMode;
            if (hadLegacyStreamMode) {
                params.changes.push(`Moved ${params.pathPrefix}.streamMode → ${params.pathPrefix}.streaming.mode (${resolvedMode}).`);
            }
            if (typeof legacyStreaming === "boolean") {
                params.changes.push(`Moved ${params.pathPrefix}.streaming (boolean) → ${params.pathPrefix}.streaming.mode (${resolvedMode}).`);
            }
            else if (typeof legacyStreaming === "string") {
                params.changes.push(`Moved ${params.pathPrefix}.streaming (scalar) → ${params.pathPrefix}.streaming.mode (${resolvedMode}).`);
            }
        }
        else {
            params.changes.push(`Removed legacy ${params.pathPrefix}.streaming mode aliases (${params.pathPrefix}.streaming.mode already set).`);
        }
        changed = true;
    }
    if (hadLegacyStreamMode) {
        delete params.entry.streamMode;
        changed = true;
    }
    if (hadLegacyStreamingScalar) {
        if (!(0, legacy_shared_js_1.getRecord)(params.entry.streaming)) {
            params.entry.streaming = {};
        }
        changed = true;
    }
    if (hasOwnKey(params.entry, "chunkMode")) {
        const streaming = ensureNestedRecord(params.entry, "streaming");
        if (!hasOwnKey(streaming, "chunkMode")) {
            streaming.chunkMode = params.entry.chunkMode;
            params.changes.push(`Moved ${params.pathPrefix}.chunkMode → ${params.pathPrefix}.streaming.chunkMode.`);
        }
        else {
            params.changes.push(`Removed ${params.pathPrefix}.chunkMode (${params.pathPrefix}.streaming.chunkMode already set).`);
        }
        delete params.entry.chunkMode;
        changed = true;
    }
    if (hasOwnKey(params.entry, "blockStreaming")) {
        const block = ensureNestedRecord(ensureNestedRecord(params.entry, "streaming"), "block");
        if (!hasOwnKey(block, "enabled")) {
            block.enabled = params.entry.blockStreaming;
            params.changes.push(`Moved ${params.pathPrefix}.blockStreaming → ${params.pathPrefix}.streaming.block.enabled.`);
        }
        else {
            params.changes.push(`Removed ${params.pathPrefix}.blockStreaming (${params.pathPrefix}.streaming.block.enabled already set).`);
        }
        delete params.entry.blockStreaming;
        changed = true;
    }
    if (hasOwnKey(params.entry, "draftChunk")) {
        const preview = ensureNestedRecord(ensureNestedRecord(params.entry, "streaming"), "preview");
        if (!hasOwnKey(preview, "chunk")) {
            preview.chunk = params.entry.draftChunk;
            params.changes.push(`Moved ${params.pathPrefix}.draftChunk → ${params.pathPrefix}.streaming.preview.chunk.`);
        }
        else {
            params.changes.push(`Removed ${params.pathPrefix}.draftChunk (${params.pathPrefix}.streaming.preview.chunk already set).`);
        }
        delete params.entry.draftChunk;
        changed = true;
    }
    if (hasOwnKey(params.entry, "blockStreamingCoalesce")) {
        const block = ensureNestedRecord(ensureNestedRecord(params.entry, "streaming"), "block");
        if (!hasOwnKey(block, "coalesce")) {
            block.coalesce = params.entry.blockStreamingCoalesce;
            params.changes.push(`Moved ${params.pathPrefix}.blockStreamingCoalesce → ${params.pathPrefix}.streaming.block.coalesce.`);
        }
        else {
            params.changes.push(`Removed ${params.pathPrefix}.blockStreamingCoalesce (${params.pathPrefix}.streaming.block.coalesce already set).`);
        }
        delete params.entry.blockStreamingCoalesce;
        changed = true;
    }
    if (params.resolveNativeTransport && hasOwnKey(params.entry, "nativeStreaming")) {
        const streaming = ensureNestedRecord(params.entry, "streaming");
        if (!hasOwnKey(streaming, "nativeTransport")) {
            streaming.nativeTransport = params.resolveNativeTransport(legacyNativeTransportInput);
            params.changes.push(`Moved ${params.pathPrefix}.nativeStreaming → ${params.pathPrefix}.streaming.nativeTransport.`);
        }
        else {
            params.changes.push(`Removed ${params.pathPrefix}.nativeStreaming (${params.pathPrefix}.streaming.nativeTransport already set).`);
        }
        delete params.entry.nativeStreaming;
        changed = true;
    }
    else if (params.resolveNativeTransport && typeof legacyStreaming === "boolean") {
        const streaming = ensureNestedRecord(params.entry, "streaming");
        if (!hasOwnKey(streaming, "nativeTransport")) {
            streaming.nativeTransport = params.resolveNativeTransport(legacyNativeTransportInput);
            params.changes.push(`Moved ${params.pathPrefix}.streaming (boolean) → ${params.pathPrefix}.streaming.nativeTransport.`);
            changed = true;
        }
    }
    return changed;
}
function hasLegacyGoogleChatStreamMode(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    if (!entry) {
        return false;
    }
    return entry.streamMode !== undefined;
}
function hasLegacyKeysInAccounts(value, matchEntry) {
    const accounts = (0, legacy_shared_js_1.getRecord)(value);
    if (!accounts) {
        return false;
    }
    return Object.values(accounts).some((entry) => matchEntry((0, legacy_shared_js_1.getRecord)(entry) ?? {}));
}
function hasLegacyAllowAlias(entry) {
    return hasOwnKey(entry, "allow");
}
function migrateAllowAliasForPath(params) {
    if (!hasLegacyAllowAlias(params.entry)) {
        return false;
    }
    const legacyAllow = params.entry.allow;
    const hadEnabled = params.entry.enabled !== undefined;
    if (!hadEnabled) {
        params.entry.enabled = legacyAllow;
    }
    delete params.entry.allow;
    if (hadEnabled) {
        params.changes.push(`Removed ${params.pathPrefix}.allow (${params.pathPrefix}.enabled already set).`);
    }
    else {
        params.changes.push(`Moved ${params.pathPrefix}.allow → ${params.pathPrefix}.enabled.`);
    }
    return true;
}
function hasLegacySlackChannelAllowAlias(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    const channels = (0, legacy_shared_js_1.getRecord)(entry?.channels);
    if (!channels) {
        return false;
    }
    return Object.values(channels).some((channel) => hasLegacyAllowAlias((0, legacy_shared_js_1.getRecord)(channel) ?? {}));
}
function hasLegacyGoogleChatGroupAllowAlias(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    const groups = (0, legacy_shared_js_1.getRecord)(entry?.groups);
    if (!groups) {
        return false;
    }
    return Object.values(groups).some((group) => hasLegacyAllowAlias((0, legacy_shared_js_1.getRecord)(group) ?? {}));
}
function hasLegacyDiscordGuildChannelAllowAlias(value) {
    const entry = (0, legacy_shared_js_1.getRecord)(value);
    const guilds = (0, legacy_shared_js_1.getRecord)(entry?.guilds);
    if (!guilds) {
        return false;
    }
    return Object.values(guilds).some((guildValue) => {
        const channels = (0, legacy_shared_js_1.getRecord)((0, legacy_shared_js_1.getRecord)(guildValue)?.channels);
        if (!channels) {
            return false;
        }
        return Object.values(channels).some((channel) => hasLegacyAllowAlias((0, legacy_shared_js_1.getRecord)(channel) ?? {}));
    });
}
const THREAD_BINDING_RULES = [
    {
        path: ["session", "threadBindings"],
        message: 'session.threadBindings.ttlHours was renamed to session.threadBindings.idleHours. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyThreadBindingTtl(value),
    },
    {
        path: ["channels"],
        message: 'channels.<id>.threadBindings.ttlHours was renamed to channels.<id>.threadBindings.idleHours. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyThreadBindingTtlInAnyChannel(value),
    },
];
const CHANNEL_STREAMING_RULES = [
    {
        path: ["channels", "telegram"],
        message: 'channels.telegram.streamMode, channels.telegram.streaming (scalar), chunkMode, blockStreaming, draftChunk, and blockStreamingCoalesce are legacy; use channels.telegram.streaming.{mode,chunkMode,preview.chunk,block.enabled,block.coalesce} instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyTelegramStreamingKeys(value),
    },
    {
        path: ["channels", "telegram", "accounts"],
        message: 'channels.telegram.accounts.<id>.streamMode, streaming (scalar), chunkMode, blockStreaming, draftChunk, and blockStreamingCoalesce are legacy; use channels.telegram.accounts.<id>.streaming.{mode,chunkMode,preview.chunk,block.enabled,block.coalesce} instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacyTelegramStreamingKeys),
    },
    {
        path: ["channels", "slack"],
        message: 'channels.slack.streamMode, channels.slack.streaming (scalar), chunkMode, blockStreaming, blockStreamingCoalesce, and nativeStreaming are legacy; use channels.slack.streaming.{mode,chunkMode,block.enabled,block.coalesce,nativeTransport} instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacySlackStreamingKeys(value),
    },
    {
        path: ["channels", "slack", "accounts"],
        message: 'channels.slack.accounts.<id>.streamMode, streaming (scalar), chunkMode, blockStreaming, blockStreamingCoalesce, and nativeStreaming are legacy; use channels.slack.accounts.<id>.streaming.{mode,chunkMode,block.enabled,block.coalesce,nativeTransport} instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacySlackStreamingKeys),
    },
];
const CHANNEL_ENABLED_ALIAS_RULES = [
    {
        path: ["channels", "slack"],
        message: 'channels.slack.channels.<id>.allow is legacy; use channels.slack.channels.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacySlackChannelAllowAlias(value),
    },
    {
        path: ["channels", "slack", "accounts"],
        message: 'channels.slack.accounts.<id>.channels.<id>.allow is legacy; use channels.slack.accounts.<id>.channels.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacySlackChannelAllowAlias),
    },
    {
        path: ["channels", "googlechat"],
        message: 'channels.googlechat.groups.<id>.allow is legacy; use channels.googlechat.groups.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyGoogleChatGroupAllowAlias(value),
    },
    {
        path: ["channels", "googlechat", "accounts"],
        message: 'channels.googlechat.accounts.<id>.groups.<id>.allow is legacy; use channels.googlechat.accounts.<id>.groups.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacyGoogleChatGroupAllowAlias),
    },
    {
        path: ["channels", "discord"],
        message: 'channels.discord.guilds.<id>.channels.<id>.allow is legacy; use channels.discord.guilds.<id>.channels.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyDiscordGuildChannelAllowAlias(value),
    },
    {
        path: ["channels", "discord", "accounts"],
        message: 'channels.discord.accounts.<id>.guilds.<id>.channels.<id>.allow is legacy; use channels.discord.accounts.<id>.guilds.<id>.channels.<id>.enabled instead. Run "openclaw doctor --fix".',
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacyDiscordGuildChannelAllowAlias),
    },
];
const GOOGLECHAT_STREAMMODE_RULES = [
    {
        path: ["channels", "googlechat"],
        message: "channels.googlechat.streamMode is legacy and no longer used; it is removed on load.",
        match: (value) => hasLegacyGoogleChatStreamMode(value),
    },
    {
        path: ["channels", "googlechat", "accounts"],
        message: "channels.googlechat.accounts.<id>.streamMode is legacy and no longer used; it is removed on load.",
        match: (value) => hasLegacyKeysInAccounts(value, hasLegacyGoogleChatStreamMode),
    },
];
exports.LEGACY_CONFIG_MIGRATIONS_CHANNELS = [
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "thread-bindings.ttlHours->idleHours",
        describe: "Move legacy threadBindings.ttlHours keys to threadBindings.idleHours (session + channel configs)",
        legacyRules: THREAD_BINDING_RULES,
        apply: (raw, changes) => {
            const session = (0, legacy_shared_js_1.getRecord)(raw.session);
            if (session) {
                migrateThreadBindingsTtlHoursForPath({
                    owner: session,
                    pathPrefix: "session",
                    changes,
                });
                raw.session = session;
            }
            const channels = (0, legacy_shared_js_1.getRecord)(raw.channels);
            if (!channels) {
                return;
            }
            for (const [channelId, channelRaw] of Object.entries(channels)) {
                const channel = (0, legacy_shared_js_1.getRecord)(channelRaw);
                if (!channel) {
                    continue;
                }
                migrateThreadBindingsTtlHoursForPath({
                    owner: channel,
                    pathPrefix: `channels.${channelId}`,
                    changes,
                });
                const accounts = (0, legacy_shared_js_1.getRecord)(channel.accounts);
                if (accounts) {
                    for (const [accountId, accountRaw] of Object.entries(accounts)) {
                        const account = (0, legacy_shared_js_1.getRecord)(accountRaw);
                        if (!account) {
                            continue;
                        }
                        migrateThreadBindingsTtlHoursForPath({
                            owner: account,
                            pathPrefix: `channels.${channelId}.accounts.${accountId}`,
                            changes,
                        });
                        accounts[accountId] = account;
                    }
                    channel.accounts = accounts;
                }
                channels[channelId] = channel;
            }
            raw.channels = channels;
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "channels.streaming-keys->channels.streaming",
        describe: "Normalize legacy streaming keys to channels.<provider>.streaming (Telegram/Slack)",
        legacyRules: CHANNEL_STREAMING_RULES,
        apply: (raw, changes) => {
            const channels = (0, legacy_shared_js_1.getRecord)(raw.channels);
            if (!channels) {
                return;
            }
            const migrateProviderEntry = (params) => {
                if (params.provider === "telegram") {
                    moveLegacyStreamingShapeForPath({
                        entry: params.entry,
                        pathPrefix: params.pathPrefix,
                        changes,
                        resolveMode: resolveTelegramPreviewStreamMode,
                    });
                    return;
                }
                moveLegacyStreamingShapeForPath({
                    entry: params.entry,
                    pathPrefix: params.pathPrefix,
                    changes,
                    resolveMode: resolveSlackStreamingMode,
                    resolveNativeTransport: resolveSlackNativeStreaming,
                });
            };
            const migrateProvider = (provider) => {
                const providerEntry = (0, legacy_shared_js_1.getRecord)(channels[provider]);
                if (!providerEntry) {
                    return;
                }
                migrateProviderEntry({
                    provider,
                    entry: providerEntry,
                    pathPrefix: `channels.${provider}`,
                });
                const accounts = (0, legacy_shared_js_1.getRecord)(providerEntry.accounts);
                if (!accounts) {
                    return;
                }
                for (const [accountId, accountValue] of Object.entries(accounts)) {
                    const account = (0, legacy_shared_js_1.getRecord)(accountValue);
                    if (!account) {
                        continue;
                    }
                    migrateProviderEntry({
                        provider,
                        entry: account,
                        pathPrefix: `channels.${provider}.accounts.${accountId}`,
                    });
                }
            };
            migrateProvider("telegram");
            migrateProvider("slack");
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "channels.allow->channels.enabled",
        describe: "Normalize legacy nested channel allow toggles to enabled (Slack/Google Chat/Discord)",
        legacyRules: CHANNEL_ENABLED_ALIAS_RULES,
        apply: (raw, changes) => {
            const channels = (0, legacy_shared_js_1.getRecord)(raw.channels);
            if (!channels) {
                return;
            }
            const migrateSlackEntry = (entry, pathPrefix) => {
                const channelEntries = (0, legacy_shared_js_1.getRecord)(entry.channels);
                if (!channelEntries) {
                    return;
                }
                for (const [channelId, channelRaw] of Object.entries(channelEntries)) {
                    const channel = (0, legacy_shared_js_1.getRecord)(channelRaw);
                    if (!channel) {
                        continue;
                    }
                    migrateAllowAliasForPath({
                        entry: channel,
                        pathPrefix: `${pathPrefix}.channels.${channelId}`,
                        changes,
                    });
                    channelEntries[channelId] = channel;
                }
                entry.channels = channelEntries;
            };
            const migrateGoogleChatEntry = (entry, pathPrefix) => {
                const groups = (0, legacy_shared_js_1.getRecord)(entry.groups);
                if (!groups) {
                    return;
                }
                for (const [groupId, groupRaw] of Object.entries(groups)) {
                    const group = (0, legacy_shared_js_1.getRecord)(groupRaw);
                    if (!group) {
                        continue;
                    }
                    migrateAllowAliasForPath({
                        entry: group,
                        pathPrefix: `${pathPrefix}.groups.${groupId}`,
                        changes,
                    });
                    groups[groupId] = group;
                }
                entry.groups = groups;
            };
            const migrateDiscordEntry = (entry, pathPrefix) => {
                const guilds = (0, legacy_shared_js_1.getRecord)(entry.guilds);
                if (!guilds) {
                    return;
                }
                for (const [guildId, guildRaw] of Object.entries(guilds)) {
                    const guild = (0, legacy_shared_js_1.getRecord)(guildRaw);
                    if (!guild) {
                        continue;
                    }
                    const channelEntries = (0, legacy_shared_js_1.getRecord)(guild.channels);
                    if (!channelEntries) {
                        guilds[guildId] = guild;
                        continue;
                    }
                    for (const [channelId, channelRaw] of Object.entries(channelEntries)) {
                        const channel = (0, legacy_shared_js_1.getRecord)(channelRaw);
                        if (!channel) {
                            continue;
                        }
                        migrateAllowAliasForPath({
                            entry: channel,
                            pathPrefix: `${pathPrefix}.guilds.${guildId}.channels.${channelId}`,
                            changes,
                        });
                        channelEntries[channelId] = channel;
                    }
                    guild.channels = channelEntries;
                    guilds[guildId] = guild;
                }
                entry.guilds = guilds;
            };
            const migrateProviderAccounts = (provider, migrateEntry) => {
                const providerEntry = (0, legacy_shared_js_1.getRecord)(channels[provider]);
                if (!providerEntry) {
                    return;
                }
                migrateEntry(providerEntry, `channels.${provider}`);
                const accounts = (0, legacy_shared_js_1.getRecord)(providerEntry.accounts);
                if (!accounts) {
                    channels[provider] = providerEntry;
                    return;
                }
                for (const [accountId, accountRaw] of Object.entries(accounts)) {
                    const account = (0, legacy_shared_js_1.getRecord)(accountRaw);
                    if (!account) {
                        continue;
                    }
                    migrateEntry(account, `channels.${provider}.accounts.${accountId}`);
                    accounts[accountId] = account;
                }
                providerEntry.accounts = accounts;
                channels[provider] = providerEntry;
            };
            migrateProviderAccounts("slack", migrateSlackEntry);
            migrateProviderAccounts("googlechat", migrateGoogleChatEntry);
            migrateProviderAccounts("discord", migrateDiscordEntry);
            raw.channels = channels;
        },
    }),
    (0, legacy_shared_js_1.defineLegacyConfigMigration)({
        id: "channels.googlechat.streamMode->remove",
        describe: "Remove legacy Google Chat streamMode keys that are no longer used",
        legacyRules: GOOGLECHAT_STREAMMODE_RULES,
        apply: (raw, changes) => {
            const channels = (0, legacy_shared_js_1.getRecord)(raw.channels);
            if (!channels) {
                return;
            }
            const migrateEntry = (entry, pathPrefix) => {
                if (entry.streamMode === undefined) {
                    return;
                }
                delete entry.streamMode;
                changes.push(`Removed ${pathPrefix}.streamMode (legacy key no longer used).`);
            };
            const googlechat = (0, legacy_shared_js_1.getRecord)(channels.googlechat);
            if (!googlechat) {
                return;
            }
            migrateEntry(googlechat, "channels.googlechat");
            const accounts = (0, legacy_shared_js_1.getRecord)(googlechat.accounts);
            if (accounts) {
                for (const [accountId, accountValue] of Object.entries(accounts)) {
                    const account = (0, legacy_shared_js_1.getRecord)(accountValue);
                    if (!account) {
                        continue;
                    }
                    migrateEntry(account, `channels.googlechat.accounts.${accountId}`);
                    accounts[accountId] = account;
                }
                googlechat.accounts = accounts;
            }
            channels.googlechat = googlechat;
            raw.channels = channels;
        },
    }),
];
