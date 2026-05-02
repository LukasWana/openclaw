"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProviderAuthOverview = resolveProviderAuthOverview;
const auth_health_js_1 = require("../../agents/auth-health.js");
const display_js_1 = require("../../agents/auth-profiles/display.js");
const paths_js_1 = require("../../agents/auth-profiles/paths.js");
const profiles_js_1 = require("../../agents/auth-profiles/profiles.js");
const usage_js_1 = require("../../agents/auth-profiles/usage.js");
const model_auth_markers_js_1 = require("../../agents/model-auth-markers.js");
const model_auth_js_1 = require("../../agents/model-auth.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const list_format_js_1 = require("./list.format.js");
function formatMarkerOrSecret(value) {
    return (0, model_auth_markers_js_1.isNonSecretApiKeyMarker)(value, { includeEnvVarName: false })
        ? `marker(${value.trim()})`
        : (0, list_format_js_1.maskApiKey)(value);
}
function formatProfileSecretLabel(params) {
    const value = (0, string_coerce_js_1.normalizeOptionalString)(params.value) ?? "";
    if (value) {
        const display = formatMarkerOrSecret(value);
        return params.kind === "token" ? `token:${display}` : display;
    }
    if (params.ref) {
        const refLabel = `ref(${params.ref.source}:${params.ref.id})`;
        return params.kind === "token" ? `token:${refLabel}` : refLabel;
    }
    return params.kind === "token" ? "token:missing" : "missing";
}
function resolveProviderAuthOverview(params) {
    const { provider, cfg, store } = params;
    const now = Date.now();
    const profiles = (0, profiles_js_1.listProfilesForProvider)(store, provider);
    const withUnusableSuffix = (base, profileId) => {
        const unusableUntil = (0, usage_js_1.resolveProfileUnusableUntilForDisplay)(store, profileId);
        if (!unusableUntil || now >= unusableUntil) {
            return base;
        }
        const stats = store.usageStats?.[profileId];
        const kind = typeof stats?.disabledUntil === "number" && now < stats.disabledUntil
            ? `disabled${stats.disabledReason ? `:${stats.disabledReason}` : ""}`
            : "cooldown";
        const remaining = (0, auth_health_js_1.formatRemainingShort)(unusableUntil - now);
        return `${base} [${kind} ${remaining}]`;
    };
    const labels = profiles.map((profileId) => {
        const profile = store.profiles[profileId];
        if (!profile) {
            return `${profileId}=missing`;
        }
        if (profile.type === "api_key") {
            return withUnusableSuffix(`${profileId}=${formatProfileSecretLabel({
                value: profile.key,
                ref: profile.keyRef,
                kind: "api-key",
            })}`, profileId);
        }
        if (profile.type === "token") {
            return withUnusableSuffix(`${profileId}=${formatProfileSecretLabel({
                value: profile.token,
                ref: profile.tokenRef,
                kind: "token",
            })}`, profileId);
        }
        const display = (0, display_js_1.resolveAuthProfileDisplayLabel)({ cfg, store, profileId });
        const suffix = display === profileId
            ? ""
            : display.startsWith(profileId)
                ? display.slice(profileId.length).trim()
                : `(${display})`;
        const base = `${profileId}=OAuth${suffix ? ` ${suffix}` : ""}`;
        return withUnusableSuffix(base, profileId);
    });
    const oauthCount = profiles.filter((id) => store.profiles[id]?.type === "oauth").length;
    const tokenCount = profiles.filter((id) => store.profiles[id]?.type === "token").length;
    const apiKeyCount = profiles.filter((id) => store.profiles[id]?.type === "api_key").length;
    const envKey = (0, model_auth_js_1.resolveEnvApiKey)(provider);
    const customKey = (0, model_auth_js_1.getCustomProviderApiKey)(cfg, provider);
    const usableCustomKey = (0, model_auth_js_1.resolveUsableCustomProviderApiKey)({ cfg, provider });
    const effective = (() => {
        if (profiles.length > 0) {
            return {
                kind: "profiles",
                detail: (0, utils_js_1.shortenHomePath)((0, paths_js_1.resolveAuthStorePathForDisplay)()),
            };
        }
        if (envKey) {
            const normalizedSource = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(envKey.source);
            const isOAuthEnv = envKey.source.includes("OAUTH_TOKEN") || normalizedSource.includes("oauth");
            return {
                kind: "env",
                detail: isOAuthEnv ? "OAuth (env)" : (0, list_format_js_1.maskApiKey)(envKey.apiKey),
            };
        }
        if (usableCustomKey) {
            return { kind: "models.json", detail: formatMarkerOrSecret(usableCustomKey.apiKey) };
        }
        return { kind: "missing", detail: "missing" };
    })();
    return {
        provider,
        effective,
        profiles: {
            count: profiles.length,
            oauth: oauthCount,
            token: tokenCount,
            apiKey: apiKeyCount,
            labels,
        },
        ...(envKey
            ? {
                env: {
                    value: (() => {
                        const normalizedSource = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(envKey.source);
                        return envKey.source.includes("OAUTH_TOKEN") || normalizedSource.includes("oauth")
                            ? "OAuth (env)"
                            : (0, list_format_js_1.maskApiKey)(envKey.apiKey);
                    })(),
                    source: envKey.source,
                },
            }
            : {}),
        ...(customKey
            ? {
                modelsJson: {
                    value: formatMarkerOrSecret(customKey),
                    source: `models.json: ${(0, utils_js_1.shortenHomePath)(params.modelsPath)}`,
                },
            }
            : {}),
    };
}
