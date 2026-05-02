"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dedupeProfileIds = dedupeProfileIds;
exports.setAuthProfileOrder = setAuthProfileOrder;
exports.upsertAuthProfile = upsertAuthProfile;
exports.upsertAuthProfileWithLock = upsertAuthProfileWithLock;
exports.removeProviderAuthProfilesWithLock = removeProviderAuthProfilesWithLock;
exports.listProfilesForProvider = listProfilesForProvider;
exports.markAuthProfileGood = markAuthProfileGood;
const string_normalization_js_1 = require("../../shared/string-normalization.js");
const normalize_secret_input_js_1 = require("../../utils/normalize-secret-input.js");
const provider_auth_aliases_js_1 = require("../provider-auth-aliases.js");
const provider_id_js_1 = require("../provider-id.js");
const store_js_1 = require("./store.js");
function dedupeProfileIds(profileIds) {
    return [...new Set(profileIds)];
}
async function setAuthProfileOrder(params) {
    const providerKey = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const sanitized = params.order && Array.isArray(params.order) ? (0, string_normalization_js_1.normalizeStringEntries)(params.order) : [];
    const deduped = dedupeProfileIds(sanitized);
    return await (0, store_js_1.updateAuthProfileStoreWithLock)({
        agentDir: params.agentDir,
        updater: (store) => {
            store.order = store.order ?? {};
            if (deduped.length === 0) {
                if (!store.order[providerKey]) {
                    return false;
                }
                delete store.order[providerKey];
                if (Object.keys(store.order).length === 0) {
                    store.order = undefined;
                }
                return true;
            }
            store.order[providerKey] = deduped;
            return true;
        },
    });
}
function upsertAuthProfile(params) {
    const credential = params.credential.type === "api_key"
        ? {
            ...params.credential,
            ...(typeof params.credential.key === "string"
                ? { key: (0, normalize_secret_input_js_1.normalizeSecretInput)(params.credential.key) }
                : {}),
        }
        : params.credential.type === "token"
            ? { ...params.credential, token: (0, normalize_secret_input_js_1.normalizeSecretInput)(params.credential.token) }
            : params.credential;
    const store = (0, store_js_1.ensureAuthProfileStoreForLocalUpdate)(params.agentDir);
    store.profiles[params.profileId] = credential;
    (0, store_js_1.saveAuthProfileStore)(store, params.agentDir, {
        filterExternalAuthProfiles: false,
        syncExternalCli: false,
    });
}
async function upsertAuthProfileWithLock(params) {
    return await (0, store_js_1.updateAuthProfileStoreWithLock)({
        agentDir: params.agentDir,
        updater: (store) => {
            store.profiles[params.profileId] = params.credential;
            return true;
        },
    });
}
async function removeProviderAuthProfilesWithLock(params) {
    const providerKey = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(params.provider);
    const storeOrderKey = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    return await (0, store_js_1.updateAuthProfileStoreWithLock)({
        agentDir: params.agentDir,
        updater: (store) => {
            const profileIds = listProfilesForProvider(store, params.provider);
            let changed = false;
            for (const profileId of profileIds) {
                if (store.profiles[profileId]) {
                    delete store.profiles[profileId];
                    changed = true;
                }
                if (store.usageStats?.[profileId]) {
                    delete store.usageStats[profileId];
                    changed = true;
                }
            }
            if (store.order?.[storeOrderKey]) {
                delete store.order[storeOrderKey];
                changed = true;
                if (Object.keys(store.order).length === 0) {
                    store.order = undefined;
                }
            }
            if (store.lastGood?.[providerKey]) {
                delete store.lastGood[providerKey];
                changed = true;
                if (Object.keys(store.lastGood).length === 0) {
                    store.lastGood = undefined;
                }
            }
            if (store.usageStats && Object.keys(store.usageStats).length === 0) {
                store.usageStats = undefined;
            }
            return changed;
        },
    });
}
function listProfilesForProvider(store, provider) {
    const providerKey = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(provider);
    return Object.entries(store.profiles)
        .filter(([, cred]) => (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(cred.provider) === providerKey)
        .map(([id]) => id);
}
async function markAuthProfileGood(params) {
    const { store, provider, profileId, agentDir } = params;
    const providerKey = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(provider);
    const updated = await (0, store_js_1.updateAuthProfileStoreWithLock)({
        agentDir,
        updater: (freshStore) => {
            const profile = freshStore.profiles[profileId];
            if (!profile || (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(profile.provider) !== providerKey) {
                return false;
            }
            freshStore.lastGood = { ...freshStore.lastGood, [providerKey]: profileId };
            return true;
        },
    });
    if (updated) {
        store.lastGood = updated.lastGood;
        return;
    }
    const profile = store.profiles[profileId];
    if (!profile || (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(profile.provider) !== providerKey) {
        return;
    }
    store.lastGood = { ...store.lastGood, [providerKey]: profileId };
    (0, store_js_1.saveAuthProfileStore)(store, agentDir);
}
