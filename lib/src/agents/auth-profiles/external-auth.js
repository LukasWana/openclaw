"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldPersistExternalOAuthProfile = exports.overlayExternalOAuthProfiles = exports.__testing = void 0;
exports.overlayExternalAuthProfiles = overlayExternalAuthProfiles;
exports.shouldPersistExternalAuthProfile = shouldPersistExternalAuthProfile;
const provider_runtime_js_1 = require("../../plugins/provider-runtime.js");
const external_cli_sync_js_1 = require("./external-cli-sync.js");
let resolveExternalAuthProfilesForRuntime;
exports.__testing = {
    resetResolveExternalAuthProfilesForTest() {
        resolveExternalAuthProfilesForRuntime = undefined;
    },
    setResolveExternalAuthProfilesForTest(resolver) {
        resolveExternalAuthProfilesForRuntime = resolver;
    },
};
function normalizeExternalAuthProfile(profile) {
    if (!profile?.profileId || !profile.credential) {
        return null;
    }
    return {
        ...profile,
        persistence: profile.persistence ?? "runtime-only",
    };
}
function resolveExternalAuthProfileMap(params) {
    const env = params.env ?? process.env;
    const resolveProfiles = resolveExternalAuthProfilesForRuntime ?? provider_runtime_js_1.resolveExternalAuthProfilesWithPlugins;
    const profiles = resolveProfiles({
        env,
        context: {
            config: undefined,
            agentDir: params.agentDir,
            workspaceDir: undefined,
            env,
            store: params.store,
        },
    });
    const resolved = new Map();
    for (const profile of (0, external_cli_sync_js_1.resolveExternalCliAuthProfiles)(params.store)) {
        resolved.set(profile.profileId, {
            profileId: profile.profileId,
            credential: profile.credential,
            persistence: "runtime-only",
        });
    }
    for (const rawProfile of profiles) {
        const profile = normalizeExternalAuthProfile(rawProfile);
        if (!profile) {
            continue;
        }
        resolved.set(profile.profileId, profile);
    }
    return resolved;
}
function oauthCredentialMatches(a, b) {
    return (a.type === b.type &&
        a.provider === b.provider &&
        a.access === b.access &&
        a.refresh === b.refresh &&
        a.expires === b.expires &&
        a.clientId === b.clientId &&
        a.email === b.email &&
        a.displayName === b.displayName &&
        a.enterpriseUrl === b.enterpriseUrl &&
        a.projectId === b.projectId &&
        a.accountId === b.accountId);
}
function overlayExternalAuthProfiles(store, params) {
    const profiles = resolveExternalAuthProfileMap({
        store,
        agentDir: params?.agentDir,
        env: params?.env,
    });
    if (profiles.size === 0) {
        return store;
    }
    const next = structuredClone(store);
    for (const [profileId, profile] of profiles) {
        next.profiles[profileId] = profile.credential;
    }
    return next;
}
function shouldPersistExternalAuthProfile(params) {
    const external = resolveExternalAuthProfileMap({
        store: params.store,
        agentDir: params.agentDir,
        env: params.env,
    }).get(params.profileId);
    if (!external || external.persistence === "persisted") {
        return true;
    }
    return !oauthCredentialMatches(external.credential, params.credential);
}
// Compat aliases while file/function naming catches up.
exports.overlayExternalOAuthProfiles = overlayExternalAuthProfiles;
exports.shouldPersistExternalOAuthProfile = shouldPersistExternalAuthProfile;
