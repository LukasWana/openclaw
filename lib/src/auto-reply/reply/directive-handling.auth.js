"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProfileOverride = exports.formatAuthLabel = exports.resolveAuthLabel = void 0;
const auth_health_js_1 = require("../../agents/auth-health.js");
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const model_auth_js_1 = require("../../agents/model-auth.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const types_secrets_js_1 = require("../../config/types.secrets.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const mask_api_key_js_1 = require("../../utils/mask-api-key.js");
function resolveStoredCredentialLabel(params) {
    const masked = (0, mask_api_key_js_1.maskApiKey)(typeof params.value === "string" ? params.value : "");
    if (masked !== "missing") {
        return masked;
    }
    if ((0, types_secrets_js_1.coerceSecretRef)(params.refValue)) {
        return params.mode === "compact" ? "(ref)" : "ref";
    }
    return "missing";
}
function formatExpirationLabel(expires, now, formatUntil, compactExpiredPrefix = " expired") {
    if (typeof expires !== "number" || !Number.isFinite(expires) || expires <= 0) {
        return "";
    }
    return expires <= now ? compactExpiredPrefix : ` exp ${formatUntil(expires)}`;
}
function formatFlagsSuffix(flags) {
    return flags.length > 0 ? ` (${flags.join(", ")})` : "";
}
const resolveAuthLabel = async (provider, cfg, modelsPath, agentDir, mode = "compact") => {
    const formatPath = (value) => (0, utils_js_1.shortenHomePath)(value);
    const store = (0, model_auth_js_1.ensureAuthProfileStore)(agentDir, {
        allowKeychainPrompt: false,
    });
    const order = (0, model_auth_js_1.resolveAuthProfileOrder)({ cfg, store, provider });
    const providerKey = (0, model_selection_js_1.normalizeProviderId)(provider);
    const lastGood = (0, model_selection_js_1.findNormalizedProviderValue)(store.lastGood, providerKey);
    const nextProfileId = order[0];
    const now = Date.now();
    const formatUntil = (timestampMs) => (0, auth_health_js_1.formatRemainingShort)(timestampMs - now, { underMinuteLabel: "soon" });
    if (order.length > 0) {
        if (mode === "compact") {
            const profileId = nextProfileId;
            if (!profileId) {
                return { label: "missing", source: "missing" };
            }
            const profile = store.profiles[profileId];
            const configProfile = cfg.auth?.profiles?.[profileId];
            const missing = !profile ||
                (configProfile?.provider && configProfile.provider !== profile.provider) ||
                (configProfile?.mode &&
                    configProfile.mode !== profile.type &&
                    !(configProfile.mode === "oauth" && profile.type === "token"));
            const more = order.length > 1 ? ` (+${order.length - 1})` : "";
            if (missing) {
                return { label: `${profileId} missing${more}`, source: "" };
            }
            if (profile.type === "api_key") {
                const keyLabel = resolveStoredCredentialLabel({
                    value: profile.key,
                    refValue: profile.keyRef,
                    mode,
                });
                return {
                    label: `${profileId} api-key ${keyLabel}${more}`,
                    source: "",
                };
            }
            if (profile.type === "token") {
                const tokenLabel = resolveStoredCredentialLabel({
                    value: profile.token,
                    refValue: profile.tokenRef,
                    mode,
                });
                const exp = formatExpirationLabel(profile.expires, now, formatUntil);
                return {
                    label: `${profileId} token ${tokenLabel}${exp}${more}`,
                    source: "",
                };
            }
            const display = (0, auth_profiles_js_1.resolveAuthProfileDisplayLabel)({ cfg, store, profileId });
            const label = display === profileId ? profileId : display;
            const exp = formatExpirationLabel(profile.expires, now, formatUntil);
            return { label: `${label} oauth${exp}${more}`, source: "" };
        }
        const labels = order.map((profileId) => {
            const profile = store.profiles[profileId];
            const configProfile = cfg.auth?.profiles?.[profileId];
            const flags = [];
            if (profileId === nextProfileId) {
                flags.push("next");
            }
            if (lastGood && profileId === lastGood) {
                flags.push("lastGood");
            }
            if ((0, auth_profiles_js_1.isProfileInCooldown)(store, profileId)) {
                const until = store.usageStats?.[profileId]?.cooldownUntil;
                if (typeof until === "number" && Number.isFinite(until) && until > now) {
                    flags.push(`cooldown ${formatUntil(until)}`);
                }
                else {
                    flags.push("cooldown");
                }
            }
            if (!profile ||
                (configProfile?.provider && configProfile.provider !== profile.provider) ||
                (configProfile?.mode &&
                    configProfile.mode !== profile.type &&
                    !(configProfile.mode === "oauth" && profile.type === "token"))) {
                const suffix = formatFlagsSuffix(flags);
                return `${profileId}=missing${suffix}`;
            }
            if (profile.type === "api_key") {
                const keyLabel = resolveStoredCredentialLabel({
                    value: profile.key,
                    refValue: profile.keyRef,
                    mode,
                });
                const suffix = formatFlagsSuffix(flags);
                return `${profileId}=${keyLabel}${suffix}`;
            }
            if (profile.type === "token") {
                const tokenLabel = resolveStoredCredentialLabel({
                    value: profile.token,
                    refValue: profile.tokenRef,
                    mode,
                });
                const expirationFlag = formatExpirationLabel(profile.expires, now, formatUntil, "expired");
                if (expirationFlag) {
                    flags.push(expirationFlag);
                }
                const suffix = formatFlagsSuffix(flags);
                return `${profileId}=token:${tokenLabel}${suffix}`;
            }
            const display = (0, auth_profiles_js_1.resolveAuthProfileDisplayLabel)({
                cfg,
                store,
                profileId,
            });
            const suffix = display === profileId
                ? ""
                : display.startsWith(profileId)
                    ? display.slice(profileId.length).trim()
                    : `(${display})`;
            const expirationFlag = formatExpirationLabel(profile.expires, now, formatUntil, "expired");
            if (expirationFlag) {
                flags.push(expirationFlag);
            }
            const suffixLabel = suffix ? ` ${suffix}` : "";
            const suffixFlags = formatFlagsSuffix(flags);
            return `${profileId}=OAuth${suffixLabel}${suffixFlags}`;
        });
        return {
            label: labels.join(", "),
            source: `auth-profiles.json: ${formatPath((0, auth_profiles_js_1.resolveAuthStorePathForDisplay)(agentDir))}`,
        };
    }
    const envKey = (0, model_auth_js_1.resolveEnvApiKey)(provider);
    if (envKey) {
        const isOAuthEnv = envKey.source.includes("ANTHROPIC_OAUTH_TOKEN") ||
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(envKey.source).includes("oauth");
        const label = isOAuthEnv ? "OAuth (env)" : (0, mask_api_key_js_1.maskApiKey)(envKey.apiKey);
        return { label, source: mode === "verbose" ? envKey.source : "" };
    }
    const customKey = (0, model_auth_js_1.resolveUsableCustomProviderApiKey)({ cfg, provider })?.apiKey;
    if (customKey) {
        return {
            label: (0, mask_api_key_js_1.maskApiKey)(customKey),
            source: mode === "verbose" ? `models.json: ${formatPath(modelsPath)}` : "",
        };
    }
    return { label: "missing", source: "missing" };
};
exports.resolveAuthLabel = resolveAuthLabel;
const formatAuthLabel = (auth) => {
    if (!auth.source || auth.source === auth.label || auth.source === "missing") {
        return auth.label;
    }
    return `${auth.label} (${auth.source})`;
};
exports.formatAuthLabel = formatAuthLabel;
var directive_handling_auth_profile_js_1 = require("./directive-handling.auth-profile.js");
Object.defineProperty(exports, "resolveProfileOverride", { enumerable: true, get: function () { return directive_handling_auth_profile_js_1.resolveProfileOverride; } });
