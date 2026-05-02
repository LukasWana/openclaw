"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderAuths = resolveProviderAuths;
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const model_auth_markers_js_1 = require("../agents/model-auth-markers.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const config_js_1 = require("../config/config.js");
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
function resolveUsageAuthStore(state) {
    state.store ?? (state.store = (0, auth_profiles_js_1.ensureAuthProfileStore)(state.agentDir, {
        allowKeychainPrompt: false,
    }));
    return state.store;
}
function resolveProviderApiKeyFromConfigAndStore(params) {
    const envDirect = params.envDirect?.map(normalize_secret_input_js_1.normalizeSecretInput).find(Boolean);
    if (envDirect) {
        return envDirect;
    }
    for (const providerId of params.providerIds) {
        const key = (0, model_auth_js_1.resolveUsableCustomProviderApiKey)({
            cfg: params.state.cfg,
            provider: providerId,
        })?.apiKey;
        if (key) {
            return key;
        }
    }
    const normalizedProviderIds = new Set(params.providerIds.map((providerId) => (0, model_selection_js_1.normalizeProviderId)(providerId)).filter(Boolean));
    const cred = [...normalizedProviderIds]
        .flatMap((providerId) => (0, auth_profiles_js_1.listProfilesForProvider)(resolveUsageAuthStore(params.state), providerId))
        .map((id) => resolveUsageAuthStore(params.state).profiles[id])
        .find((profile) => profile?.type === "api_key" || profile?.type === "token");
    if (!cred) {
        return undefined;
    }
    if (cred.type === "api_key") {
        const key = (0, normalize_secret_input_js_1.normalizeSecretInput)(cred.key);
        if (key && !(0, model_auth_markers_js_1.isNonSecretApiKeyMarker)(key)) {
            return key;
        }
        return undefined;
    }
    const token = (0, normalize_secret_input_js_1.normalizeSecretInput)(cred.token);
    if (token && !(0, model_auth_markers_js_1.isNonSecretApiKeyMarker)(token)) {
        return token;
    }
    return undefined;
}
async function resolveOAuthToken(params) {
    const store = resolveUsageAuthStore(params.state);
    const order = (0, auth_profiles_js_1.resolveAuthProfileOrder)({
        cfg: params.state.cfg,
        store,
        provider: params.provider,
    });
    const deduped = (0, auth_profiles_js_1.dedupeProfileIds)(order);
    for (const profileId of deduped) {
        const cred = store.profiles[profileId];
        if (!cred || (cred.type !== "oauth" && cred.type !== "token")) {
            continue;
        }
        try {
            const resolved = await (0, auth_profiles_js_1.resolveApiKeyForProfile)({
                // Reuse the already-resolved config snapshot for token/ref resolution so
                // usage snapshots don't trigger a second ambient loadConfig() call.
                cfg: params.state.cfg,
                store,
                profileId,
                agentDir: params.state.agentDir,
            });
            if (!resolved) {
                continue;
            }
            return {
                provider: params.provider,
                token: resolved.apiKey,
                accountId: cred.type === "oauth" && "accountId" in cred
                    ? cred.accountId
                    : undefined,
            };
        }
        catch {
            // ignore
        }
    }
    return null;
}
async function resolveProviderUsageAuthViaPlugin(params) {
    const resolved = await (0, provider_runtime_js_1.resolveProviderUsageAuthWithPlugin)({
        provider: params.provider,
        config: params.state.cfg,
        env: params.state.env,
        context: {
            config: params.state.cfg,
            agentDir: params.state.agentDir,
            env: params.state.env,
            provider: params.provider,
            resolveApiKeyFromConfigAndStore: (options) => resolveProviderApiKeyFromConfigAndStore({
                state: params.state,
                providerIds: options?.providerIds ?? [params.provider],
                envDirect: options?.envDirect,
            }),
            resolveOAuthToken: async (options) => {
                const auth = await resolveOAuthToken({
                    state: params.state,
                    provider: options?.provider ?? params.provider,
                });
                return auth
                    ? {
                        token: auth.token,
                        ...(auth.accountId ? { accountId: auth.accountId } : {}),
                    }
                    : null;
            },
        },
    });
    if (!resolved?.token) {
        return null;
    }
    return {
        provider: params.provider,
        token: resolved.token,
        ...(resolved.accountId ? { accountId: resolved.accountId } : {}),
    };
}
async function resolveProviderUsageAuthFallback(params) {
    const oauthToken = await resolveOAuthToken({
        state: params.state,
        provider: params.provider,
    });
    if (oauthToken) {
        return oauthToken;
    }
    const apiKey = resolveProviderApiKeyFromConfigAndStore({
        state: params.state,
        providerIds: [params.provider],
    });
    if (apiKey) {
        return {
            provider: params.provider,
            token: apiKey,
        };
    }
    return null;
}
async function resolveProviderAuths(params) {
    if (params.auth) {
        return params.auth;
    }
    const state = {
        cfg: params.config ?? (0, config_js_1.loadConfig)(),
        env: params.env ?? process.env,
        agentDir: params.agentDir,
    };
    const auths = [];
    for (const provider of params.providers) {
        const pluginAuth = await resolveProviderUsageAuthViaPlugin({
            state,
            provider,
        });
        if (pluginAuth) {
            auths.push(pluginAuth);
            continue;
        }
        const fallbackAuth = await resolveProviderUsageAuthFallback({
            state,
            provider,
        });
        if (fallbackAuth) {
            auths.push(fallbackAuth);
        }
    }
    return auths;
}
