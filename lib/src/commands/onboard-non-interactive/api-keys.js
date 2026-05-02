"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNonInteractiveApiKey = resolveNonInteractiveApiKey;
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const model_auth_js_1 = require("../../agents/model-auth.js");
const normalize_secret_input_js_1 = require("../../utils/normalize-secret-input.js");
function parseEnvVarNameFromSourceLabel(source) {
    if (!source) {
        return undefined;
    }
    const match = /^(?:shell env: |env: )([A-Z][A-Z0-9_]*)$/.exec(source.trim());
    return match?.[1];
}
async function resolveApiKeyFromProfiles(params) {
    const store = (0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir);
    const order = (0, auth_profiles_js_1.resolveAuthProfileOrder)({
        cfg: params.cfg,
        store,
        provider: params.provider,
    });
    for (const profileId of order) {
        const cred = store.profiles[profileId];
        if (cred?.type !== "api_key") {
            continue;
        }
        const resolved = await (0, auth_profiles_js_1.resolveApiKeyForProfile)({
            cfg: params.cfg,
            store,
            profileId,
            agentDir: params.agentDir,
        });
        if (resolved?.apiKey) {
            return resolved.apiKey;
        }
    }
    return null;
}
async function resolveNonInteractiveApiKey(params) {
    const flagKey = (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(params.flagValue);
    const explicitEnvVar = params.envVarName?.trim() || params.envVar.trim();
    const resolveExplicitEnvKey = () => (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(process.env[explicitEnvVar]);
    const resolveEnvKey = () => {
        const envResolved = (0, model_auth_js_1.resolveEnvApiKey)(params.provider);
        const explicitEnvKey = explicitEnvVar
            ? (0, normalize_secret_input_js_1.normalizeOptionalSecretInput)(process.env[explicitEnvVar])
            : undefined;
        return {
            key: envResolved?.apiKey ?? explicitEnvKey,
            envVarName: parseEnvVarNameFromSourceLabel(envResolved?.source) ?? explicitEnvVar,
        };
    };
    const useSecretRefMode = params.secretInputMode === "ref"; // pragma: allowlist secret
    if (useSecretRefMode && flagKey) {
        const explicitEnvKey = resolveExplicitEnvKey();
        if (explicitEnvKey) {
            return { key: explicitEnvKey, source: "env", envVarName: explicitEnvVar };
        }
        params.runtime.error([
            `${params.flagName} cannot be used with --secret-input-mode ref unless ${params.envVar} is set in env.`,
            `Set ${params.envVar} in env and omit ${params.flagName}, or use --secret-input-mode plaintext.`,
        ].join("\n"));
        params.runtime.exit(1);
        return null;
    }
    if (useSecretRefMode) {
        const resolvedEnv = resolveEnvKey();
        if (resolvedEnv.key) {
            if (!resolvedEnv.envVarName) {
                params.runtime.error([
                    `--secret-input-mode ref requires an explicit environment variable for provider "${params.provider}".`,
                    `Set ${params.envVar} in env and retry, or use --secret-input-mode plaintext.`,
                ].join("\n"));
                params.runtime.exit(1);
                return null;
            }
            return { key: resolvedEnv.key, source: "env", envVarName: resolvedEnv.envVarName };
        }
    }
    if (flagKey) {
        return { key: flagKey, source: "flag" };
    }
    const resolvedEnv = resolveEnvKey();
    if (resolvedEnv.key) {
        return { key: resolvedEnv.key, source: "env", envVarName: resolvedEnv.envVarName };
    }
    if (params.allowProfile ?? true) {
        const profileKey = await resolveApiKeyFromProfiles({
            provider: params.provider,
            cfg: params.cfg,
            agentDir: params.agentDir,
        });
        if (profileKey) {
            return { key: profileKey, source: "profile" };
        }
    }
    if (params.required === false) {
        return null;
    }
    const profileHint = params.allowProfile === false ? "" : `, or existing ${params.provider} API-key profile`;
    params.runtime.error(`Missing ${params.flagName} (or ${params.envVar} in env${profileHint}).`);
    params.runtime.exit(1);
    return null;
}
