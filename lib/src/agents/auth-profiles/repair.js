"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.suggestOAuthProfileIdForLegacyDefault = suggestOAuthProfileIdForLegacyDefault;
exports.repairOAuthProfileIdMismatch = repairOAuthProfileIdMismatch;
const provider_id_js_1 = require("../provider-id.js");
const identity_js_1 = require("./identity.js");
const profiles_js_1 = require("./profiles.js");
function getProfileSuffix(profileId) {
    const idx = profileId.indexOf(":");
    if (idx < 0) {
        return "";
    }
    return profileId.slice(idx + 1);
}
function isEmailLike(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return false;
    }
    return trimmed.includes("@") && trimmed.includes(".");
}
function suggestOAuthProfileIdForLegacyDefault(params) {
    const providerKey = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const legacySuffix = getProfileSuffix(params.legacyProfileId);
    if (legacySuffix !== "default") {
        return null;
    }
    const legacyCfg = params.cfg?.auth?.profiles?.[params.legacyProfileId];
    if (legacyCfg &&
        (0, provider_id_js_1.normalizeProviderId)(legacyCfg.provider) === providerKey &&
        legacyCfg.mode !== "oauth") {
        return null;
    }
    const oauthProfiles = (0, profiles_js_1.listProfilesForProvider)(params.store, providerKey).filter((id) => params.store.profiles[id]?.type === "oauth");
    if (oauthProfiles.length === 0) {
        return null;
    }
    const configuredEmail = legacyCfg?.email?.trim();
    if (configuredEmail) {
        const byEmail = oauthProfiles.find((id) => {
            const email = (0, identity_js_1.resolveAuthProfileMetadata)({
                cfg: params.cfg,
                store: params.store,
                profileId: id,
            }).email;
            return email === configuredEmail || id === `${providerKey}:${configuredEmail}`;
        });
        if (byEmail) {
            return byEmail;
        }
    }
    const lastGood = params.store.lastGood?.[providerKey] ?? params.store.lastGood?.[params.provider];
    if (lastGood && oauthProfiles.includes(lastGood)) {
        return lastGood;
    }
    const nonLegacy = oauthProfiles.filter((id) => id !== params.legacyProfileId);
    if (nonLegacy.length === 1) {
        return nonLegacy[0] ?? null;
    }
    const emailLike = nonLegacy.filter((id) => isEmailLike(getProfileSuffix(id)));
    if (emailLike.length === 1) {
        return emailLike[0] ?? null;
    }
    return null;
}
function repairOAuthProfileIdMismatch(params) {
    const legacyProfileId = params.legacyProfileId ?? `${(0, provider_id_js_1.normalizeProviderId)(params.provider)}:default`;
    const legacyCfg = params.cfg.auth?.profiles?.[legacyProfileId];
    if (!legacyCfg) {
        return { config: params.cfg, changes: [], migrated: false };
    }
    if (legacyCfg.mode !== "oauth") {
        return { config: params.cfg, changes: [], migrated: false };
    }
    if ((0, provider_id_js_1.normalizeProviderId)(legacyCfg.provider) !== (0, provider_id_js_1.normalizeProviderId)(params.provider)) {
        return { config: params.cfg, changes: [], migrated: false };
    }
    const toProfileId = suggestOAuthProfileIdForLegacyDefault({
        cfg: params.cfg,
        store: params.store,
        provider: params.provider,
        legacyProfileId,
    });
    if (!toProfileId || toProfileId === legacyProfileId) {
        return { config: params.cfg, changes: [], migrated: false };
    }
    const { email: toEmail, displayName: toDisplayName } = (0, identity_js_1.resolveAuthProfileMetadata)({
        store: params.store,
        profileId: toProfileId,
    });
    const { email: _legacyEmail, displayName: _legacyDisplayName, ...legacyCfgRest } = legacyCfg;
    const nextProfiles = {
        ...params.cfg.auth?.profiles,
    };
    delete nextProfiles[legacyProfileId];
    nextProfiles[toProfileId] = {
        ...legacyCfgRest,
        ...(toDisplayName ? { displayName: toDisplayName } : {}),
        ...(toEmail ? { email: toEmail } : {}),
    };
    const providerKey = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const nextOrder = (() => {
        const order = params.cfg.auth?.order;
        if (!order) {
            return undefined;
        }
        const resolvedKey = (0, provider_id_js_1.findNormalizedProviderKey)(order, providerKey);
        if (!resolvedKey) {
            return order;
        }
        const existing = order[resolvedKey];
        if (!Array.isArray(existing)) {
            return order;
        }
        const replaced = existing
            .map((id) => (id === legacyProfileId ? toProfileId : id))
            .filter((id) => typeof id === "string" && id.trim().length > 0);
        const deduped = (0, profiles_js_1.dedupeProfileIds)(replaced);
        return { ...order, [resolvedKey]: deduped };
    })();
    const nextCfg = {
        ...params.cfg,
        auth: {
            ...params.cfg.auth,
            profiles: nextProfiles,
            ...(nextOrder ? { order: nextOrder } : {}),
        },
    };
    const changes = [`Auth: migrate ${legacyProfileId} → ${toProfileId} (OAuth profile id)`];
    return {
        config: nextCfg,
        changes,
        migrated: true,
        fromProfileId: legacyProfileId,
        toProfileId,
    };
}
