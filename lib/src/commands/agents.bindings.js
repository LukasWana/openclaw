"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.describeBinding = describeBinding;
exports.applyAgentBindings = applyAgentBindings;
exports.removeAgentBindings = removeAgentBindings;
exports.buildChannelBindings = buildChannelBindings;
exports.parseBindingSpecs = parseBindingSpecs;
const helpers_js_1 = require("../channels/plugins/helpers.js");
const index_js_1 = require("../channels/plugins/index.js");
const bindings_js_1 = require("../config/bindings.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
function bindingMatchKey(match) {
    const accountId = (0, string_coerce_js_1.normalizeOptionalString)(match.accountId) || session_key_js_1.DEFAULT_ACCOUNT_ID;
    const identityKey = bindingMatchIdentityKey(match);
    return JSON.stringify([identityKey, accountId]);
}
function bindingMatchIdentityKey(match) {
    const roles = Array.isArray(match.roles)
        ? Array.from(new Set((0, string_normalization_js_1.normalizeStringEntries)(match.roles).toSorted()))
        : [];
    return JSON.stringify([
        match.channel,
        match.peer?.kind ?? "",
        match.peer?.id ?? "",
        match.guildId ?? "",
        match.teamId ?? "",
        roles.join(","),
    ]);
}
function canUpgradeBindingAccountScope(params) {
    if (!(0, string_coerce_js_1.normalizeOptionalString)(params.incoming.match.accountId)) {
        return false;
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(params.existing.match.accountId)) {
        return false;
    }
    if ((0, session_key_js_1.normalizeAgentId)(params.existing.agentId) !== params.normalizedIncomingAgentId) {
        return false;
    }
    return (bindingMatchIdentityKey(params.existing.match) ===
        bindingMatchIdentityKey(params.incoming.match));
}
function describeBinding(binding) {
    const match = binding.match;
    const parts = [match.channel];
    if (match.accountId) {
        parts.push(`accountId=${match.accountId}`);
    }
    if (match.peer) {
        parts.push(`peer=${match.peer.kind}:${match.peer.id}`);
    }
    if (match.guildId) {
        parts.push(`guild=${match.guildId}`);
    }
    if (match.teamId) {
        parts.push(`team=${match.teamId}`);
    }
    return parts.join(" ");
}
function applyAgentBindings(cfg, bindings) {
    const existingRoutes = [...(0, bindings_js_1.listRouteBindings)(cfg)];
    const nonRouteBindings = (cfg.bindings ?? []).filter((binding) => !(0, bindings_js_1.isRouteBinding)(binding));
    const existingMatchMap = new Map();
    for (const binding of existingRoutes) {
        const key = bindingMatchKey(binding.match);
        if (!existingMatchMap.has(key)) {
            existingMatchMap.set(key, (0, session_key_js_1.normalizeAgentId)(binding.agentId));
        }
    }
    const added = [];
    const updated = [];
    const skipped = [];
    const conflicts = [];
    for (const binding of bindings) {
        const agentId = (0, session_key_js_1.normalizeAgentId)(binding.agentId);
        const key = bindingMatchKey(binding.match);
        const existingAgentId = existingMatchMap.get(key);
        if (existingAgentId) {
            if (existingAgentId === agentId) {
                skipped.push(binding);
            }
            else {
                conflicts.push({ binding, existingAgentId });
            }
            continue;
        }
        const upgradeIndex = existingRoutes.findIndex((candidate) => canUpgradeBindingAccountScope({
            existing: candidate,
            incoming: binding,
            normalizedIncomingAgentId: agentId,
        }));
        if (upgradeIndex >= 0) {
            const current = existingRoutes[upgradeIndex];
            if (!current) {
                continue;
            }
            const previousKey = bindingMatchKey(current.match);
            const upgradedBinding = {
                ...current,
                agentId,
                match: {
                    ...current.match,
                    accountId: binding.match.accountId?.trim(),
                },
            };
            existingRoutes[upgradeIndex] = upgradedBinding;
            existingMatchMap.delete(previousKey);
            existingMatchMap.set(bindingMatchKey(upgradedBinding.match), agentId);
            updated.push(upgradedBinding);
            continue;
        }
        existingMatchMap.set(key, agentId);
        added.push({ ...binding, agentId });
    }
    if (added.length === 0 && updated.length === 0) {
        return { config: cfg, added, updated, skipped, conflicts };
    }
    return {
        config: {
            ...cfg,
            bindings: [...existingRoutes, ...added, ...nonRouteBindings],
        },
        added,
        updated,
        skipped,
        conflicts,
    };
}
function removeAgentBindings(cfg, bindings) {
    const existingRoutes = (0, bindings_js_1.listRouteBindings)(cfg);
    const nonRouteBindings = (cfg.bindings ?? []).filter((binding) => !(0, bindings_js_1.isRouteBinding)(binding));
    const removeIndexes = new Set();
    const removed = [];
    const missing = [];
    const conflicts = [];
    for (const binding of bindings) {
        const desiredAgentId = (0, session_key_js_1.normalizeAgentId)(binding.agentId);
        const key = bindingMatchKey(binding.match);
        let matchedIndex = -1;
        let conflictingAgentId = null;
        for (let i = 0; i < existingRoutes.length; i += 1) {
            if (removeIndexes.has(i)) {
                continue;
            }
            const current = existingRoutes[i];
            if (!current || bindingMatchKey(current.match) !== key) {
                continue;
            }
            const currentAgentId = (0, session_key_js_1.normalizeAgentId)(current.agentId);
            if (currentAgentId === desiredAgentId) {
                matchedIndex = i;
                break;
            }
            conflictingAgentId = currentAgentId;
        }
        if (matchedIndex >= 0) {
            const matched = existingRoutes[matchedIndex];
            if (matched) {
                removeIndexes.add(matchedIndex);
                removed.push(matched);
            }
            continue;
        }
        if (conflictingAgentId) {
            conflicts.push({ binding, existingAgentId: conflictingAgentId });
            continue;
        }
        missing.push(binding);
    }
    if (removeIndexes.size === 0) {
        return { config: cfg, removed, missing, conflicts };
    }
    const nextRouteBindings = existingRoutes.filter((_, index) => !removeIndexes.has(index));
    const nextBindings = [...nextRouteBindings, ...nonRouteBindings];
    return {
        config: {
            ...cfg,
            bindings: nextBindings.length > 0 ? nextBindings : undefined,
        },
        removed,
        missing,
        conflicts,
    };
}
function resolveDefaultAccountId(cfg, provider) {
    const plugin = (0, index_js_1.getChannelPlugin)(provider);
    if (!plugin) {
        return session_key_js_1.DEFAULT_ACCOUNT_ID;
    }
    return (0, helpers_js_1.resolveChannelDefaultAccountId)({ plugin, cfg });
}
function resolveBindingAccountId(params) {
    const explicitAccountId = params.explicitAccountId?.trim();
    if (explicitAccountId) {
        return explicitAccountId;
    }
    const plugin = (0, index_js_1.getChannelPlugin)(params.channel);
    const pluginAccountId = plugin?.setup?.resolveBindingAccountId?.({
        cfg: params.config,
        agentId: params.agentId,
    });
    if (pluginAccountId?.trim()) {
        return pluginAccountId.trim();
    }
    if (plugin?.meta.forceAccountBinding) {
        return resolveDefaultAccountId(params.config, params.channel);
    }
    return undefined;
}
function buildChannelBindings(params) {
    const bindings = [];
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    for (const channel of params.selection) {
        const match = { channel };
        const accountId = resolveBindingAccountId({
            channel,
            config: params.config,
            agentId,
            explicitAccountId: params.accountIds?.[channel],
        });
        if (accountId) {
            match.accountId = accountId;
        }
        bindings.push({ type: "route", agentId, match });
    }
    return bindings;
}
function parseBindingSpecs(params) {
    const bindings = [];
    const errors = [];
    const specs = params.specs ?? [];
    const agentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    for (const raw of specs) {
        const trimmed = raw?.trim();
        if (!trimmed) {
            continue;
        }
        const [channelRaw, accountRaw] = trimmed.split(":", 2);
        const channel = (0, index_js_1.normalizeChannelId)(channelRaw);
        if (!channel) {
            errors.push(`Unknown channel "${channelRaw}".`);
            continue;
        }
        let accountId = accountRaw?.trim();
        if (accountRaw !== undefined && !accountId) {
            errors.push(`Invalid binding "${trimmed}" (empty account id).`);
            continue;
        }
        accountId = resolveBindingAccountId({
            channel,
            config: params.config,
            agentId,
            explicitAccountId: accountId,
        });
        const match = { channel };
        if (accountId) {
            match.accountId = accountId;
        }
        bindings.push({ type: "route", agentId, match });
    }
    return { bindings, errors };
}
