"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.areOAuthCredentialsEquivalent = areOAuthCredentialsEquivalent;
exports.shouldReplaceStoredOAuthCredential = shouldReplaceStoredOAuthCredential;
exports.hasUsableOAuthCredential = hasUsableOAuthCredential;
exports.shouldBootstrapFromExternalCliCredential = shouldBootstrapFromExternalCliCredential;
exports.readExternalCliBootstrapCredential = readExternalCliBootstrapCredential;
exports.resolveExternalCliAuthProfiles = resolveExternalCliAuthProfiles;
const cli_credentials_js_1 = require("../cli-credentials.js");
const constants_js_1 = require("./constants.js");
const credential_state_js_1 = require("./credential-state.js");
function areOAuthCredentialsEquivalent(a, b) {
    if (!a) {
        return false;
    }
    if (a.type !== "oauth") {
        return false;
    }
    return (a.provider === b.provider &&
        a.access === b.access &&
        a.refresh === b.refresh &&
        a.expires === b.expires &&
        a.email === b.email &&
        a.enterpriseUrl === b.enterpriseUrl &&
        a.projectId === b.projectId &&
        a.accountId === b.accountId);
}
function hasNewerStoredOAuthCredential(existing, incoming) {
    return Boolean(existing &&
        existing.provider === incoming.provider &&
        Number.isFinite(existing.expires) &&
        (!Number.isFinite(incoming.expires) || existing.expires > incoming.expires));
}
function shouldReplaceStoredOAuthCredential(existing, incoming) {
    if (!existing || existing.type !== "oauth") {
        return true;
    }
    if (areOAuthCredentialsEquivalent(existing, incoming)) {
        return false;
    }
    return !hasNewerStoredOAuthCredential(existing, incoming);
}
function hasUsableOAuthCredential(credential, now = Date.now()) {
    if (!credential || credential.type !== "oauth") {
        return false;
    }
    if (typeof credential.access !== "string" || credential.access.trim().length === 0) {
        return false;
    }
    return (0, credential_state_js_1.resolveTokenExpiryState)(credential.expires, now) === "valid";
}
function shouldBootstrapFromExternalCliCredential(params) {
    const now = params.now ?? Date.now();
    if (hasUsableOAuthCredential(params.existing, now)) {
        return false;
    }
    return hasUsableOAuthCredential(params.imported, now);
}
const EXTERNAL_CLI_SYNC_PROVIDERS = [
    {
        profileId: constants_js_1.MINIMAX_CLI_PROFILE_ID,
        provider: "minimax-portal",
        readCredentials: () => (0, cli_credentials_js_1.readMiniMaxCliCredentialsCached)({ ttlMs: constants_js_1.EXTERNAL_CLI_SYNC_TTL_MS }),
    },
    {
        profileId: constants_js_1.OPENAI_CODEX_DEFAULT_PROFILE_ID,
        provider: "openai-codex",
        readCredentials: () => (0, cli_credentials_js_1.readCodexCliCredentialsCached)({ ttlMs: constants_js_1.EXTERNAL_CLI_SYNC_TTL_MS }),
    },
];
function resolveExternalCliSyncProvider(params) {
    const provider = EXTERNAL_CLI_SYNC_PROVIDERS.find((entry) => entry.profileId === params.profileId);
    if (!provider) {
        return null;
    }
    if (params.credential && provider.provider !== params.credential.provider) {
        return null;
    }
    return provider;
}
function readExternalCliBootstrapCredential(params) {
    const provider = resolveExternalCliSyncProvider(params);
    if (!provider) {
        return null;
    }
    return provider.readCredentials();
}
function resolveExternalCliAuthProfiles(store) {
    const profiles = [];
    const now = Date.now();
    for (const providerConfig of EXTERNAL_CLI_SYNC_PROVIDERS) {
        const creds = providerConfig.readCredentials();
        if (!creds) {
            continue;
        }
        const existing = store.profiles[providerConfig.profileId];
        const existingOAuth = existing?.type === "oauth" ? existing : undefined;
        if (!shouldBootstrapFromExternalCliCredential({
            existing: existingOAuth,
            imported: creds,
            now,
        })) {
            if (existingOAuth) {
                constants_js_1.log.debug("kept usable local oauth over external cli bootstrap", {
                    profileId: providerConfig.profileId,
                    provider: providerConfig.provider,
                    localExpires: existingOAuth.expires,
                    externalExpires: creds.expires,
                });
            }
            continue;
        }
        constants_js_1.log.debug("used external cli oauth bootstrap because local oauth was missing or unusable", {
            profileId: providerConfig.profileId,
            provider: providerConfig.provider,
            localExpires: existingOAuth?.expires,
            externalExpires: creds.expires,
        });
        profiles.push({
            profileId: providerConfig.profileId,
            credential: creds,
        });
    }
    return profiles;
}
