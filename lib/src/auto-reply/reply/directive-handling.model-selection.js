"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveModelSelectionFromDirective = resolveModelSelectionFromDirective;
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const provider_auth_aliases_js_1 = require("../../agents/provider-auth-aliases.js");
const directive_handling_auth_profile_js_1 = require("./directive-handling.auth-profile.js");
const model_selection_js_2 = require("./model-selection.js");
function resolveStoredNumericProfileModelDirective(params) {
    const trimmed = params.raw.trim();
    const lastSlash = trimmed.lastIndexOf("/");
    const profileDelimiter = trimmed.indexOf("@", lastSlash + 1);
    if (profileDelimiter <= 0) {
        return null;
    }
    const profileId = trimmed.slice(profileDelimiter + 1).trim();
    if (!/^\d{8}$/.test(profileId)) {
        return null;
    }
    const modelRaw = trimmed.slice(0, profileDelimiter).trim();
    if (!modelRaw) {
        return null;
    }
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir, {
        allowKeychainPrompt: false,
    });
    const profile = store.profiles[profileId];
    if (!profile) {
        return null;
    }
    return { modelRaw, profileId, profileProvider: profile.provider };
}
function resolveModelSelectionFromDirective(params) {
    if (!params.directives.hasModelDirective || !params.directives.rawModelDirective) {
        if (params.directives.rawModelProfile) {
            return { errorText: "Auth profile override requires a model selection." };
        }
        return {};
    }
    const raw = params.directives.rawModelDirective.trim();
    const storedNumericProfile = params.directives.rawModelProfile === undefined
        ? resolveStoredNumericProfileModelDirective({
            raw,
            agentDir: params.agentDir,
        })
        : null;
    const storedNumericProfileSelection = storedNumericProfile
        ? (0, model_selection_js_2.resolveModelDirectiveSelection)({
            raw: storedNumericProfile.modelRaw,
            defaultProvider: params.defaultProvider,
            defaultModel: params.defaultModel,
            aliasIndex: params.aliasIndex,
            allowedModelKeys: params.allowedModelKeys,
        })
        : null;
    const useStoredNumericProfile = Boolean(storedNumericProfileSelection?.selection) &&
        (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(storedNumericProfileSelection?.selection?.provider ?? "", {
            config: params.cfg,
        }) ===
            (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(storedNumericProfile?.profileProvider ?? "", {
                config: params.cfg,
            });
    const modelRaw = useStoredNumericProfile && storedNumericProfile ? storedNumericProfile.modelRaw : raw;
    let modelSelection;
    if (/^[0-9]+$/.test(raw)) {
        return {
            errorText: [
                "Numeric model selection is not supported in chat.",
                "",
                "Browse: /models or /models <provider>",
                "Switch: /model <provider/model>",
            ].join("\n"),
        };
    }
    const explicit = (0, model_selection_js_1.resolveModelRefFromString)({
        raw: modelRaw,
        defaultProvider: params.defaultProvider,
        aliasIndex: params.aliasIndex,
    });
    if (explicit) {
        const explicitKey = (0, model_selection_js_1.modelKey)(explicit.ref.provider, explicit.ref.model);
        if (params.allowedModelKeys.size === 0 || params.allowedModelKeys.has(explicitKey)) {
            modelSelection = {
                provider: explicit.ref.provider,
                model: explicit.ref.model,
                isDefault: explicit.ref.provider === params.defaultProvider &&
                    explicit.ref.model === params.defaultModel,
                ...(explicit.alias ? { alias: explicit.alias } : {}),
            };
        }
    }
    if (!modelSelection) {
        const resolved = (0, model_selection_js_2.resolveModelDirectiveSelection)({
            raw: modelRaw,
            defaultProvider: params.defaultProvider,
            defaultModel: params.defaultModel,
            aliasIndex: params.aliasIndex,
            allowedModelKeys: params.allowedModelKeys,
        });
        if (resolved.error) {
            return { errorText: resolved.error };
        }
        if (resolved.selection) {
            modelSelection = resolved.selection;
        }
    }
    let profileOverride;
    const rawProfile = params.directives.rawModelProfile ??
        (useStoredNumericProfile ? storedNumericProfile?.profileId : undefined);
    if (modelSelection && rawProfile) {
        const profileResolved = (0, directive_handling_auth_profile_js_1.resolveProfileOverride)({
            rawProfile,
            provider: modelSelection.provider,
            cfg: params.cfg,
            agentDir: params.agentDir,
        });
        if (profileResolved.error) {
            return { errorText: profileResolved.error };
        }
        profileOverride = profileResolved.profileId;
    }
    return { modelSelection, profileOverride };
}
