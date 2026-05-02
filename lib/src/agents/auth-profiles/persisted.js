"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.coerceLegacyAuthStore = coerceLegacyAuthStore;
exports.coercePersistedAuthProfileStore = coercePersistedAuthProfileStore;
exports.mergeAuthProfileStores = mergeAuthProfileStores;
exports.buildPersistedAuthProfileSecretsStore = buildPersistedAuthProfileSecretsStore;
exports.applyLegacyAuthStore = applyLegacyAuthStore;
exports.mergeOAuthFileIntoStore = mergeOAuthFileIntoStore;
exports.loadPersistedAuthProfileStore = loadPersistedAuthProfileStore;
exports.loadLegacyAuthProfileStore = loadLegacyAuthProfileStore;
const paths_js_1 = require("../../config/paths.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const json_file_js_1 = require("../../infra/json-file.js");
const constants_js_1 = require("./constants.js");
const paths_js_2 = require("./paths.js");
const state_js_1 = require("./state.js");
const AUTH_PROFILE_TYPES = new Set(["api_key", "oauth", "token"]);
function normalizeSecretBackedField(params) {
    const value = params.entry[params.valueField];
    if (value == null || typeof value === "string") {
        return;
    }
    const ref = (0, types_secrets_js_1.coerceSecretRef)(value);
    if (ref && !(0, types_secrets_js_1.coerceSecretRef)(params.entry[params.refField])) {
        params.entry[params.refField] = ref;
    }
    delete params.entry[params.valueField];
}
function normalizeRawCredentialEntry(raw) {
    const entry = { ...raw };
    if (!("type" in entry) && typeof entry["mode"] === "string") {
        entry["type"] = entry["mode"];
    }
    if (!("key" in entry) && typeof entry["apiKey"] === "string") {
        entry["key"] = entry["apiKey"];
    }
    normalizeSecretBackedField({ entry, valueField: "key", refField: "keyRef" });
    normalizeSecretBackedField({ entry, valueField: "token", refField: "tokenRef" });
    return entry;
}
function parseCredentialEntry(raw, fallbackProvider) {
    if (!raw || typeof raw !== "object") {
        return { ok: false, reason: "non_object" };
    }
    const typed = normalizeRawCredentialEntry(raw);
    if (!AUTH_PROFILE_TYPES.has(typed.type)) {
        return { ok: false, reason: "invalid_type" };
    }
    const provider = typed.provider ?? fallbackProvider;
    if (typeof provider !== "string" || provider.trim().length === 0) {
        return { ok: false, reason: "missing_provider" };
    }
    return {
        ok: true,
        credential: {
            ...typed,
            provider,
        },
    };
}
function warnRejectedCredentialEntries(source, rejected) {
    if (rejected.length === 0) {
        return;
    }
    const reasons = rejected.reduce((acc, current) => {
        acc[current.reason] = (acc[current.reason] ?? 0) + 1;
        return acc;
    }, {});
    constants_js_1.log.warn("ignored invalid auth profile entries during store load", {
        source,
        dropped: rejected.length,
        reasons,
        keys: rejected.slice(0, 10).map((entry) => entry.key),
    });
}
function coerceLegacyAuthStore(raw) {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const record = raw;
    if ("profiles" in record) {
        return null;
    }
    const entries = {};
    const rejected = [];
    for (const [key, value] of Object.entries(record)) {
        const parsed = parseCredentialEntry(value, key);
        if (!parsed.ok) {
            rejected.push({ key, reason: parsed.reason });
            continue;
        }
        entries[key] = parsed.credential;
    }
    warnRejectedCredentialEntries("auth.json", rejected);
    return Object.keys(entries).length > 0 ? entries : null;
}
function coercePersistedAuthProfileStore(raw) {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    const record = raw;
    if (!record.profiles || typeof record.profiles !== "object") {
        return null;
    }
    const profiles = record.profiles;
    const normalized = {};
    const rejected = [];
    for (const [key, value] of Object.entries(profiles)) {
        const parsed = parseCredentialEntry(value);
        if (!parsed.ok) {
            rejected.push({ key, reason: parsed.reason });
            continue;
        }
        normalized[key] = parsed.credential;
    }
    warnRejectedCredentialEntries("auth-profiles.json", rejected);
    return {
        version: Number(record.version ?? constants_js_1.AUTH_STORE_VERSION),
        profiles: normalized,
        ...(0, state_js_1.coerceAuthProfileState)(record),
    };
}
function mergeRecord(base, override) {
    if (!base && !override) {
        return undefined;
    }
    if (!base) {
        return { ...override };
    }
    if (!override) {
        return { ...base };
    }
    return { ...base, ...override };
}
function mergeAuthProfileStores(base, override) {
    if (Object.keys(override.profiles).length === 0 &&
        !override.order &&
        !override.lastGood &&
        !override.usageStats) {
        return base;
    }
    return {
        version: Math.max(base.version, override.version ?? base.version),
        profiles: { ...base.profiles, ...override.profiles },
        order: mergeRecord(base.order, override.order),
        lastGood: mergeRecord(base.lastGood, override.lastGood),
        usageStats: mergeRecord(base.usageStats, override.usageStats),
    };
}
function buildPersistedAuthProfileSecretsStore(store, shouldPersistProfile) {
    const profiles = Object.fromEntries(Object.entries(store.profiles).flatMap(([profileId, credential]) => {
        if (shouldPersistProfile && !shouldPersistProfile({ profileId, credential })) {
            return [];
        }
        if (credential.type === "api_key" && credential.keyRef && credential.key !== undefined) {
            const sanitized = { ...credential };
            delete sanitized.key;
            return [[profileId, sanitized]];
        }
        if (credential.type === "token" && credential.tokenRef && credential.token !== undefined) {
            const sanitized = { ...credential };
            delete sanitized.token;
            return [[profileId, sanitized]];
        }
        return [[profileId, credential]];
    }));
    return {
        version: constants_js_1.AUTH_STORE_VERSION,
        profiles,
    };
}
function applyLegacyAuthStore(store, legacy) {
    for (const [provider, cred] of Object.entries(legacy)) {
        const profileId = `${provider}:default`;
        const credentialProvider = cred.provider ?? provider;
        if (cred.type === "api_key") {
            store.profiles[profileId] = {
                type: "api_key",
                provider: credentialProvider,
                key: cred.key,
                ...(cred.email ? { email: cred.email } : {}),
            };
            continue;
        }
        if (cred.type === "token") {
            store.profiles[profileId] = {
                type: "token",
                provider: credentialProvider,
                token: cred.token,
                ...(typeof cred.expires === "number" ? { expires: cred.expires } : {}),
                ...(cred.email ? { email: cred.email } : {}),
            };
            continue;
        }
        store.profiles[profileId] = {
            type: "oauth",
            provider: credentialProvider,
            access: cred.access,
            refresh: cred.refresh,
            expires: cred.expires,
            ...(cred.enterpriseUrl ? { enterpriseUrl: cred.enterpriseUrl } : {}),
            ...(cred.projectId ? { projectId: cred.projectId } : {}),
            ...(cred.accountId ? { accountId: cred.accountId } : {}),
            ...(cred.email ? { email: cred.email } : {}),
        };
    }
}
function mergeOAuthFileIntoStore(store) {
    const oauthPath = (0, paths_js_1.resolveOAuthPath)();
    const oauthRaw = (0, json_file_js_1.loadJsonFile)(oauthPath);
    if (!oauthRaw || typeof oauthRaw !== "object") {
        return false;
    }
    const oauthEntries = oauthRaw;
    let mutated = false;
    for (const [provider, creds] of Object.entries(oauthEntries)) {
        if (!creds || typeof creds !== "object") {
            continue;
        }
        const profileId = `${provider}:default`;
        if (store.profiles[profileId]) {
            continue;
        }
        store.profiles[profileId] = {
            type: "oauth",
            provider,
            ...creds,
        };
        mutated = true;
    }
    return mutated;
}
function loadPersistedAuthProfileStore(agentDir) {
    const authPath = (0, paths_js_2.resolveAuthStorePath)(agentDir);
    const raw = (0, json_file_js_1.loadJsonFile)(authPath);
    const store = coercePersistedAuthProfileStore(raw);
    if (!store) {
        return null;
    }
    return {
        ...store,
        ...(0, state_js_1.mergeAuthProfileState)((0, state_js_1.coerceAuthProfileState)(raw), (0, state_js_1.loadPersistedAuthProfileState)(agentDir)),
    };
}
function loadLegacyAuthProfileStore(agentDir) {
    return coerceLegacyAuthStore((0, json_file_js_1.loadJsonFile)((0, paths_js_2.resolveLegacyAuthStorePath)(agentDir)));
}
