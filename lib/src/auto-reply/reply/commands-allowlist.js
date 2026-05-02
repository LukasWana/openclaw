"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAllowlistCommand = void 0;
const index_js_1 = require("../../channels/plugins/index.js");
const registry_js_1 = require("../../channels/registry.js");
const config_js_1 = require("../../config/config.js");
const pairing_store_js_1 = require("../../pairing/pairing-store.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const command_gates_js_1 = require("./command-gates.js");
const config_write_authorization_js_1 = require("./config-write-authorization.js");
const ACTIONS = new Set(["list", "add", "remove"]);
const SCOPES = new Set(["dm", "group", "all"]);
function resolveAllowlistAccountId(params) {
    const explicitAccountId = (0, session_key_js_1.normalizeOptionalAccountId)(params.parsedAccount);
    if (explicitAccountId) {
        return explicitAccountId;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(params.channelId);
    const configuredDefaultAccountId = (0, string_coerce_js_1.normalizeOptionalString)(plugin?.config.defaultAccountId?.(params.cfg));
    const ctxAccountId = (0, session_key_js_1.normalizeOptionalAccountId)(params.ctxAccountId);
    return configuredDefaultAccountId || ctxAccountId || session_key_js_1.DEFAULT_ACCOUNT_ID;
}
function parseAllowlistCommand(raw) {
    const trimmed = raw.trim();
    const trimmedLower = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(trimmed) ?? "";
    if (!trimmedLower.startsWith("/allowlist")) {
        return null;
    }
    const rest = trimmed.slice("/allowlist".length).trim();
    if (!rest) {
        return { action: "list", scope: "dm" };
    }
    const tokens = rest.split(/\s+/);
    let action = "list";
    let scope = "dm";
    let resolve = false;
    let target = "both";
    let channel;
    let account;
    const entryTokens = [];
    let i = 0;
    const firstAction = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokens[i]);
    if (firstAction && ACTIONS.has(firstAction)) {
        action = firstAction;
        i += 1;
    }
    const firstScope = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokens[i]);
    if (firstScope && SCOPES.has(firstScope)) {
        scope = firstScope;
        i += 1;
    }
    for (; i < tokens.length; i += 1) {
        const token = tokens[i];
        const lowered = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(token) ?? "";
        if (lowered === "--resolve" || lowered === "resolve") {
            resolve = true;
            continue;
        }
        if (lowered === "--config" || lowered === "config") {
            target = "config";
            continue;
        }
        if (lowered === "--store" || lowered === "store") {
            target = "store";
            continue;
        }
        if (lowered === "--channel" && tokens[i + 1]) {
            channel = tokens[i + 1];
            i += 1;
            continue;
        }
        if (lowered === "--account" && tokens[i + 1]) {
            account = tokens[i + 1];
            i += 1;
            continue;
        }
        const kv = token.split("=");
        if (kv.length === 2) {
            const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(kv[0]);
            const value = (0, string_coerce_js_1.normalizeOptionalString)(kv[1]);
            if (key === "channel") {
                if (value) {
                    channel = value;
                }
                continue;
            }
            if (key === "account") {
                if (value) {
                    account = value;
                }
                continue;
            }
            const normalizedValue = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
            if (key === "scope" && normalizedValue && SCOPES.has(normalizedValue)) {
                scope = normalizedValue;
                continue;
            }
        }
        entryTokens.push(token);
    }
    if (action === "add" || action === "remove") {
        const entry = entryTokens.join(" ").trim();
        if (!entry) {
            return { action: "error", message: "Usage: /allowlist add|remove <entry>" };
        }
        return { action, scope, entry, channel, account, resolve, target };
    }
    return { action: "list", scope, channel, account, resolve };
}
function normalizeAllowFrom(params) {
    const plugin = (0, index_js_1.getChannelPlugin)(params.channelId);
    if (plugin?.config.formatAllowFrom) {
        return plugin.config.formatAllowFrom({
            cfg: params.cfg,
            accountId: params.accountId,
            allowFrom: params.values,
        });
    }
    return (0, string_normalization_js_1.normalizeStringEntries)(params.values);
}
function formatEntryList(entries, resolved) {
    if (entries.length === 0) {
        return "(none)";
    }
    return entries
        .map((entry) => {
        const name = resolved?.get(entry);
        return name ? `${entry} (${name})` : entry;
    })
        .join(", ");
}
async function updatePairingStoreAllowlist(params) {
    const storeEntry = {
        channel: params.channelId,
        entry: params.entry,
        accountId: params.accountId,
    };
    if (params.action === "add") {
        await (0, pairing_store_js_1.addChannelAllowFromStoreEntry)(storeEntry);
        return;
    }
    await (0, pairing_store_js_1.removeChannelAllowFromStoreEntry)(storeEntry);
    if (params.accountId === session_key_js_1.DEFAULT_ACCOUNT_ID) {
        await (0, pairing_store_js_1.removeChannelAllowFromStoreEntry)({
            channel: params.channelId,
            entry: params.entry,
        });
    }
}
function mapResolvedAllowlistNames(entries) {
    const map = new Map();
    for (const entry of entries) {
        if (entry.resolved && entry.name) {
            map.set(entry.input, entry.name);
        }
    }
    return map;
}
async function resolveAllowlistNames(params) {
    const plugin = (0, index_js_1.getChannelPlugin)(params.channelId);
    const resolved = await plugin?.allowlist?.resolveNames?.({
        cfg: params.cfg,
        accountId: params.accountId,
        scope: params.scope,
        entries: params.entries,
    });
    return mapResolvedAllowlistNames(resolved ?? []);
}
async function readAllowlistConfig(params) {
    const plugin = (0, index_js_1.getChannelPlugin)(params.channelId);
    return ((await plugin?.allowlist?.readConfig?.({
        cfg: params.cfg,
        accountId: params.accountId,
    })) ?? {});
}
const handleAllowlistCommand = async (params, allowTextCommands) => {
    if (!allowTextCommands) {
        return null;
    }
    const parsed = parseAllowlistCommand(params.command.commandBodyNormalized);
    if (!parsed) {
        return null;
    }
    if (parsed.action === "error") {
        return { shouldContinue: false, reply: { text: `⚠️ ${parsed.message}` } };
    }
    const unauthorized = (0, command_gates_js_1.rejectUnauthorizedCommand)(params, "/allowlist");
    if (unauthorized) {
        return unauthorized;
    }
    if (parsed.action !== "list") {
        const nonOwner = (0, command_gates_js_1.rejectNonOwnerCommand)(params, "/allowlist");
        if (nonOwner) {
            return nonOwner;
        }
    }
    const channelId = (0, registry_js_1.normalizeChannelId)(parsed.channel) ??
        params.command.channelId ??
        (0, registry_js_1.normalizeChannelId)(params.command.channel);
    if (!channelId) {
        return {
            shouldContinue: false,
            reply: { text: "⚠️ Unknown channel. Add channel=<id> to the command." },
        };
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(parsed.account) && !(0, session_key_js_1.normalizeOptionalAccountId)(parsed.account)) {
        return {
            shouldContinue: false,
            reply: {
                text: "⚠️ Invalid account id. Reserved keys (__proto__, constructor, prototype) are blocked.",
            },
        };
    }
    const accountId = resolveAllowlistAccountId({
        cfg: params.cfg,
        channelId,
        parsedAccount: parsed.account,
        ctxAccountId: params.ctx.AccountId,
    });
    const plugin = (0, index_js_1.getChannelPlugin)(channelId);
    if (parsed.action === "list") {
        const supportsStore = Boolean(plugin?.pairing);
        if (!plugin?.allowlist?.readConfig && !supportsStore) {
            return {
                shouldContinue: false,
                reply: { text: `⚠️ ${channelId} does not expose allowlist configuration.` },
            };
        }
        const storeAllowFrom = supportsStore
            ? await (0, pairing_store_js_1.readChannelAllowFromStore)(channelId, process.env, accountId).catch(() => [])
            : [];
        const configState = await readAllowlistConfig({
            cfg: params.cfg,
            channelId,
            accountId,
        });
        const dmAllowFrom = (configState.dmAllowFrom ?? []).map(String);
        const groupAllowFrom = (configState.groupAllowFrom ?? []).map(String);
        const groupOverrides = (configState.groupOverrides ?? []).map((entry) => ({
            label: entry.label,
            entries: entry.entries.map(String).filter(Boolean),
        }));
        const dmDisplay = normalizeAllowFrom({
            cfg: params.cfg,
            channelId,
            accountId,
            values: dmAllowFrom,
        });
        const groupDisplay = normalizeAllowFrom({
            cfg: params.cfg,
            channelId,
            accountId,
            values: groupAllowFrom,
        });
        const groupOverrideEntries = groupOverrides.flatMap((entry) => entry.entries);
        const groupOverrideDisplay = normalizeAllowFrom({
            cfg: params.cfg,
            channelId,
            accountId,
            values: groupOverrideEntries,
        });
        const resolvedDm = parsed.resolve && dmDisplay.length > 0
            ? await resolveAllowlistNames({
                cfg: params.cfg,
                channelId,
                accountId,
                scope: "dm",
                entries: dmDisplay,
            })
            : undefined;
        const resolvedGroup = parsed.resolve && groupOverrideDisplay.length > 0
            ? await resolveAllowlistNames({
                cfg: params.cfg,
                channelId,
                accountId,
                scope: "group",
                entries: groupOverrideDisplay,
            })
            : undefined;
        const lines = ["🧾 Allowlist"];
        lines.push(`Channel: ${channelId}${accountId ? ` (account ${accountId})` : ""}`);
        if (configState.dmPolicy) {
            lines.push(`DM policy: ${configState.dmPolicy}`);
        }
        if (configState.groupPolicy) {
            lines.push(`Group policy: ${configState.groupPolicy}`);
        }
        const showDm = parsed.scope === "dm" || parsed.scope === "all";
        const showGroup = parsed.scope === "group" || parsed.scope === "all";
        if (showDm) {
            lines.push(`DM allowFrom (config): ${formatEntryList(dmDisplay, resolvedDm)}`);
        }
        if (supportsStore && storeAllowFrom.length > 0) {
            const storeLabel = normalizeAllowFrom({
                cfg: params.cfg,
                channelId,
                accountId,
                values: storeAllowFrom,
            });
            lines.push(`Paired allowFrom (store): ${formatEntryList(storeLabel)}`);
        }
        if (showGroup) {
            if (groupAllowFrom.length > 0) {
                lines.push(`Group allowFrom (config): ${formatEntryList(groupDisplay, resolvedGroup)}`);
            }
            if (groupOverrides.length > 0) {
                lines.push("Group overrides:");
                for (const entry of groupOverrides) {
                    const normalized = normalizeAllowFrom({
                        cfg: params.cfg,
                        channelId,
                        accountId,
                        values: entry.entries,
                    });
                    lines.push(`- ${entry.label}: ${formatEntryList(normalized, resolvedGroup)}`);
                }
            }
        }
        return { shouldContinue: false, reply: { text: lines.join("\n") } };
    }
    const missingAdminScope = (0, command_gates_js_1.requireGatewayClientScopeForInternalChannel)(params, {
        label: "/allowlist write",
        allowedScopes: ["operator.admin"],
        missingText: "❌ /allowlist add|remove requires operator.admin for gateway clients.",
    });
    if (missingAdminScope) {
        return missingAdminScope;
    }
    const disabled = (0, command_gates_js_1.requireCommandFlagEnabled)(params.cfg, {
        label: "/allowlist edits",
        configKey: "config",
        disabledVerb: "are",
    });
    if (disabled) {
        return disabled;
    }
    const shouldUpdateConfig = parsed.target !== "store";
    const shouldTouchStore = parsed.target !== "config" && Boolean(plugin?.pairing);
    if (shouldUpdateConfig) {
        if (parsed.scope === "all") {
            return {
                shouldContinue: false,
                reply: { text: "⚠️ /allowlist add|remove requires scope dm or group." },
            };
        }
        if (!plugin?.allowlist?.applyConfigEdit) {
            return {
                shouldContinue: false,
                reply: {
                    text: `⚠️ ${channelId} does not support ${parsed.scope} allowlist edits via /allowlist.`,
                },
            };
        }
        const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
        if (!snapshot.valid || !snapshot.parsed || typeof snapshot.parsed !== "object") {
            return {
                shouldContinue: false,
                reply: { text: "⚠️ Config file is invalid; fix it before using /allowlist." },
            };
        }
        const parsedConfig = structuredClone(snapshot.parsed);
        const editResult = await plugin.allowlist.applyConfigEdit({
            cfg: params.cfg,
            parsedConfig,
            accountId,
            scope: parsed.scope,
            action: parsed.action,
            entry: parsed.entry,
        });
        if (!editResult) {
            return {
                shouldContinue: false,
                reply: {
                    text: `⚠️ ${channelId} does not support ${parsed.scope} allowlist edits via /allowlist.`,
                },
            };
        }
        if (editResult.kind === "invalid-entry") {
            return {
                shouldContinue: false,
                reply: { text: "⚠️ Invalid allowlist entry." },
            };
        }
        const deniedText = (0, config_write_authorization_js_1.resolveConfigWriteDeniedText)({
            cfg: params.cfg,
            channel: params.command.channel,
            channelId,
            accountId,
            gatewayClientScopes: params.ctx.GatewayClientScopes,
            target: editResult.writeTarget,
        });
        if (deniedText) {
            return {
                shouldContinue: false,
                reply: {
                    text: deniedText,
                },
            };
        }
        const configChanged = editResult.changed;
        if (configChanged) {
            const validated = (0, config_js_1.validateConfigObjectWithPlugins)(parsedConfig);
            if (!validated.ok) {
                const issue = validated.issues[0];
                return {
                    shouldContinue: false,
                    reply: { text: `⚠️ Config invalid after update (${issue.path}: ${issue.message}).` },
                };
            }
            await (0, config_js_1.writeConfigFile)(validated.config);
        }
        if (!configChanged && !shouldTouchStore) {
            const message = parsed.action === "add" ? "✅ Already allowlisted." : "⚠️ Entry not found.";
            return { shouldContinue: false, reply: { text: message } };
        }
        if (shouldTouchStore) {
            await updatePairingStoreAllowlist({
                action: parsed.action,
                channelId,
                accountId,
                entry: parsed.entry,
            });
        }
        const actionLabel = parsed.action === "add" ? "added" : "removed";
        const scopeLabel = parsed.scope === "dm" ? "DM" : "group";
        const locations = [];
        if (configChanged) {
            locations.push(editResult.pathLabel);
        }
        if (shouldTouchStore) {
            locations.push("pairing store");
        }
        const targetLabel = locations.length > 0 ? locations.join(" + ") : "no-op";
        return {
            shouldContinue: false,
            reply: {
                text: `✅ ${scopeLabel} allowlist ${actionLabel}: ${targetLabel}.`,
            },
        };
    }
    if (!shouldTouchStore) {
        return {
            shouldContinue: false,
            reply: { text: "⚠️ This channel does not support allowlist storage." },
        };
    }
    await updatePairingStoreAllowlist({
        action: parsed.action,
        channelId,
        accountId,
        entry: parsed.entry,
    });
    const actionLabel = parsed.action === "add" ? "added" : "removed";
    const scopeLabel = parsed.scope === "dm" ? "DM" : "group";
    return {
        shouldContinue: false,
        reply: { text: `✅ ${scopeLabel} allowlist ${actionLabel} in pairing store.` },
    };
};
exports.handleAllowlistCommand = handleAllowlistCommand;
