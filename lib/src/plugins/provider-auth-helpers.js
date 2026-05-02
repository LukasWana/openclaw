"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildApiKeyCredential = buildApiKeyCredential;
exports.upsertApiKeyProfile = upsertApiKeyProfile;
exports.applyAuthProfileConfig = applyAuthProfileConfig;
exports.writeOAuthCredentials = writeOAuthCredentials;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_paths_js_1 = require("../agents/agent-paths.js");
const identity_js_1 = require("../agents/auth-profiles/identity.js");
const profiles_js_1 = require("../agents/auth-profiles/profiles.js");
const provider_auth_aliases_js_1 = require("../agents/provider-auth-aliases.js");
const paths_js_1 = require("../config/paths.js");
const types_secrets_js_1 = require("../config/types.secrets.js");
const provider_env_vars_js_1 = require("../secrets/provider-env-vars.js");
const normalize_secret_input_js_1 = require("../utils/normalize-secret-input.js");
const ENV_REF_PATTERN = /^\$\{([A-Z][A-Z0-9_]*)\}$/;
const resolveAuthAgentDir = (agentDir) => agentDir ?? (0, agent_paths_js_1.resolveOpenClawAgentDir)();
function buildEnvSecretRef(id) {
    return { source: "env", provider: types_secrets_js_1.DEFAULT_SECRET_PROVIDER_ALIAS, id };
}
function parseEnvSecretRef(value) {
    const match = ENV_REF_PATTERN.exec(value);
    if (!match) {
        return null;
    }
    return buildEnvSecretRef(match[1]);
}
function resolveProviderDefaultEnvSecretRef(provider, config) {
    const envVars = (0, provider_env_vars_js_1.getProviderEnvVars)(provider, {
        ...(config ? { config } : {}),
        includeUntrustedWorkspacePlugins: false,
    });
    const envVar = envVars?.find((candidate) => candidate.trim().length > 0);
    if (!envVar) {
        throw new Error(`Provider "${provider}" does not have a default env var mapping for secret-input-mode=ref.`);
    }
    return buildEnvSecretRef(envVar);
}
function resolveApiKeySecretInput(provider, input, options) {
    if (options?.secretInputMode === "plaintext") {
        return (0, normalize_secret_input_js_1.normalizeSecretInput)(input);
    }
    const coercedRef = (0, types_secrets_js_1.coerceSecretRef)(input);
    if (coercedRef) {
        return coercedRef;
    }
    const normalized = (0, normalize_secret_input_js_1.normalizeSecretInput)(input);
    const inlineEnvRef = parseEnvSecretRef(normalized);
    if (inlineEnvRef) {
        return inlineEnvRef;
    }
    if (options?.secretInputMode === "ref") {
        return resolveProviderDefaultEnvSecretRef(provider, options.config);
    }
    return normalized;
}
function buildApiKeyCredential(provider, input, metadata, options) {
    const secretInput = resolveApiKeySecretInput(provider, input, options);
    if (typeof secretInput === "string") {
        return {
            type: "api_key",
            provider,
            key: secretInput,
            ...(metadata ? { metadata } : {}),
        };
    }
    return {
        type: "api_key",
        provider,
        keyRef: secretInput,
        ...(metadata ? { metadata } : {}),
    };
}
function upsertApiKeyProfile(params) {
    const profileId = params.profileId ?? (0, identity_js_1.buildAuthProfileId)({ providerId: params.provider });
    (0, profiles_js_1.upsertAuthProfile)({
        profileId,
        credential: buildApiKeyCredential(params.provider, params.input, params.metadata, params.options),
        agentDir: resolveAuthAgentDir(params.agentDir),
    });
    return profileId;
}
function applyAuthProfileConfig(cfg, params) {
    const normalizedProvider = (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(params.provider, { config: cfg });
    const profiles = {
        ...cfg.auth?.profiles,
        [params.profileId]: {
            provider: params.provider,
            mode: params.mode,
            ...(params.email ? { email: params.email } : {}),
            ...(params.displayName ? { displayName: params.displayName } : {}),
        },
    };
    const configuredProviderProfiles = Object.entries(cfg.auth?.profiles ?? {})
        .filter(([, profile]) => (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(profile.provider, { config: cfg }) === normalizedProvider)
        .map(([profileId, profile]) => ({ profileId, mode: profile.mode }));
    // Maintain `auth.order` when it already exists. Additionally, if we detect
    // mixed auth modes for the same provider, keep the newly selected profile first.
    const matchingProviderOrderEntries = Object.entries(cfg.auth?.order ?? {}).filter(([providerId]) => (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(providerId, { config: cfg }) === normalizedProvider);
    const existingProviderOrder = matchingProviderOrderEntries.length > 0
        ? [...new Set(matchingProviderOrderEntries.flatMap(([, order]) => order))]
        : undefined;
    const preferProfileFirst = params.preferProfileFirst ?? true;
    const reorderedProviderOrder = existingProviderOrder && preferProfileFirst
        ? [
            params.profileId,
            ...existingProviderOrder.filter((profileId) => profileId !== params.profileId),
        ]
        : existingProviderOrder;
    const hasMixedConfiguredModes = configuredProviderProfiles.some(({ profileId, mode }) => profileId !== params.profileId && mode !== params.mode);
    const derivedProviderOrder = existingProviderOrder === undefined && preferProfileFirst && hasMixedConfiguredModes
        ? [
            params.profileId,
            ...configuredProviderProfiles
                .map(({ profileId }) => profileId)
                .filter((profileId) => profileId !== params.profileId),
        ]
        : undefined;
    const baseOrder = matchingProviderOrderEntries.length > 0
        ? Object.fromEntries(Object.entries(cfg.auth?.order ?? {}).filter(([providerId]) => (0, provider_auth_aliases_js_1.resolveProviderIdForAuth)(providerId, { config: cfg }) !== normalizedProvider))
        : cfg.auth?.order;
    const order = existingProviderOrder !== undefined
        ? {
            ...baseOrder,
            [normalizedProvider]: reorderedProviderOrder?.includes(params.profileId)
                ? reorderedProviderOrder
                : [...(reorderedProviderOrder ?? []), params.profileId],
        }
        : derivedProviderOrder
            ? {
                ...baseOrder,
                [normalizedProvider]: derivedProviderOrder,
            }
            : baseOrder;
    return {
        ...cfg,
        auth: {
            ...cfg.auth,
            profiles,
            ...(order ? { order } : {}),
        },
    };
}
/** Resolve real path, returning null if the target doesn't exist. */
function safeRealpathSync(dir) {
    try {
        return node_fs_1.default.realpathSync(node_path_1.default.resolve(dir));
    }
    catch {
        return null;
    }
}
function resolveSiblingAgentDirs(primaryAgentDir) {
    const normalized = node_path_1.default.resolve(primaryAgentDir);
    const parentOfAgent = node_path_1.default.dirname(normalized);
    const candidateAgentsRoot = node_path_1.default.dirname(parentOfAgent);
    const looksLikeStandardLayout = node_path_1.default.basename(normalized) === "agent" && node_path_1.default.basename(candidateAgentsRoot) === "agents";
    const agentsRoot = looksLikeStandardLayout
        ? candidateAgentsRoot
        : node_path_1.default.join((0, paths_js_1.resolveStateDir)(), "agents");
    const entries = (() => {
        try {
            return node_fs_1.default.readdirSync(agentsRoot, { withFileTypes: true });
        }
        catch {
            return [];
        }
    })();
    const discovered = entries
        .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
        .map((entry) => node_path_1.default.join(agentsRoot, entry.name, "agent"));
    const seen = new Set();
    const result = [];
    for (const dir of [normalized, ...discovered]) {
        const real = safeRealpathSync(dir);
        if (real && !seen.has(real)) {
            seen.add(real);
            result.push(real);
        }
    }
    return result;
}
async function writeOAuthCredentials(provider, creds, agentDir, options) {
    const email = typeof creds.email === "string" && creds.email.trim() ? creds.email.trim() : "default";
    const profileId = (0, identity_js_1.buildAuthProfileId)({
        providerId: provider,
        profileName: options?.profileName ?? email,
    });
    const resolvedAgentDir = node_path_1.default.resolve(resolveAuthAgentDir(agentDir));
    const targetAgentDirs = options?.syncSiblingAgents
        ? resolveSiblingAgentDirs(resolvedAgentDir)
        : [resolvedAgentDir];
    const credential = {
        type: "oauth",
        provider,
        ...creds,
        ...(options?.displayName ? { displayName: options.displayName } : {}),
    };
    (0, profiles_js_1.upsertAuthProfile)({
        profileId,
        credential,
        agentDir: resolvedAgentDir,
    });
    if (options?.syncSiblingAgents) {
        const primaryReal = safeRealpathSync(resolvedAgentDir);
        for (const targetAgentDir of targetAgentDirs) {
            const targetReal = safeRealpathSync(targetAgentDir);
            if (targetReal && primaryReal && targetReal === primaryReal) {
                continue;
            }
            try {
                (0, profiles_js_1.upsertAuthProfile)({
                    profileId,
                    credential,
                    agentDir: targetAgentDir,
                });
            }
            catch {
                // Best-effort: sibling sync failure must not block primary setup.
            }
        }
    }
    return profileId;
}
