"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildConfigureCandidates = buildConfigureCandidates;
exports.buildConfigureCandidatesForScope = buildConfigureCandidatesForScope;
exports.collectConfigureProviderChanges = collectConfigureProviderChanges;
exports.hasConfigurePlanChanges = hasConfigurePlanChanges;
exports.buildSecretsConfigurePlan = buildSecretsConfigurePlan;
const node_util_1 = require("node:util");
const types_secrets_js_1 = require("../config/types.secrets.js");
const shared_js_1 = require("./shared.js");
const target_registry_js_1 = require("./target-registry.js");
function getSecretProviders(config) {
    if (!(0, shared_js_1.isRecord)(config.secrets?.providers)) {
        return {};
    }
    return config.secrets.providers;
}
function buildConfigureCandidates(config) {
    return buildConfigureCandidatesForScope({ config });
}
function configureCandidateSortKey(candidate) {
    if (candidate.configFile === "auth-profiles.json") {
        const agentId = candidate.agentId ?? "";
        return `auth-profiles:${agentId}:${candidate.path}`;
    }
    return `openclaw:${candidate.path}`;
}
function resolveAuthProfileProvider(store, pathSegments) {
    const profileId = pathSegments[1];
    if (!profileId) {
        return undefined;
    }
    const profile = store.profiles?.[profileId];
    if (!(0, shared_js_1.isRecord)(profile) || typeof profile.provider !== "string") {
        return undefined;
    }
    const provider = profile.provider.trim();
    return provider.length > 0 ? provider : undefined;
}
function buildConfigureCandidatesForScope(params) {
    const authoredConfig = params.authoredOpenClawConfig ?? params.config;
    const hasPathInAuthoredConfig = (pathSegments) => hasPath(authoredConfig, pathSegments);
    const openclawCandidates = (0, target_registry_js_1.discoverConfigSecretTargets)(params.config)
        .filter((entry) => entry.entry.includeInConfigure)
        .map((entry) => {
        const resolved = (0, types_secrets_js_1.resolveSecretInputRef)({
            value: entry.value,
            refValue: entry.refValue,
            defaults: params.config.secrets?.defaults,
        });
        const pathExists = hasPathInAuthoredConfig(entry.pathSegments);
        const refPathExists = entry.refPathSegments
            ? hasPathInAuthoredConfig(entry.refPathSegments)
            : false;
        return {
            type: entry.entry.targetType,
            path: entry.path,
            pathSegments: [...entry.pathSegments],
            label: entry.path,
            configFile: "openclaw.json",
            expectedResolvedValue: entry.entry.expectedResolvedValue,
            ...(resolved.ref ? { existingRef: resolved.ref } : {}),
            ...(pathExists || refPathExists ? {} : { isDerived: true }),
            ...(entry.providerId ? { providerId: entry.providerId } : {}),
            ...(entry.accountId ? { accountId: entry.accountId } : {}),
        };
    });
    const authCandidates = params.authProfiles === undefined
        ? []
        : (0, target_registry_js_1.discoverAuthProfileSecretTargets)(params.authProfiles.store)
            .filter((entry) => entry.entry.includeInConfigure)
            .map((entry) => {
            const authProfiles = params.authProfiles;
            if (!authProfiles) {
                throw new Error("Missing auth profile scope for configure candidate discovery.");
            }
            const authProfileProvider = resolveAuthProfileProvider(authProfiles.store, entry.pathSegments);
            const resolved = (0, types_secrets_js_1.resolveSecretInputRef)({
                value: entry.value,
                refValue: entry.refValue,
                defaults: params.config.secrets?.defaults,
            });
            return {
                type: entry.entry.targetType,
                path: entry.path,
                pathSegments: [...entry.pathSegments],
                label: `${entry.path} (auth profile, agent ${authProfiles.agentId})`,
                configFile: "auth-profiles.json",
                expectedResolvedValue: entry.entry.expectedResolvedValue,
                ...(resolved.ref ? { existingRef: resolved.ref } : {}),
                agentId: authProfiles.agentId,
                ...(authProfileProvider ? { authProfileProvider } : {}),
            };
        });
    return [...openclawCandidates, ...authCandidates].toSorted((a, b) => configureCandidateSortKey(a).localeCompare(configureCandidateSortKey(b)));
}
function hasPath(root, segments) {
    if (segments.length === 0) {
        return false;
    }
    let cursor = root;
    for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index] ?? "";
        if (Array.isArray(cursor)) {
            if (!/^\d+$/.test(segment)) {
                return false;
            }
            const parsedIndex = Number.parseInt(segment, 10);
            if (!Number.isFinite(parsedIndex) || parsedIndex < 0 || parsedIndex >= cursor.length) {
                return false;
            }
            if (index === segments.length - 1) {
                return true;
            }
            cursor = cursor[parsedIndex];
            continue;
        }
        if (!(0, shared_js_1.isRecord)(cursor)) {
            return false;
        }
        if (!Object.prototype.hasOwnProperty.call(cursor, segment)) {
            return false;
        }
        if (index === segments.length - 1) {
            return true;
        }
        cursor = cursor[segment];
    }
    return false;
}
function collectConfigureProviderChanges(params) {
    const originalProviders = getSecretProviders(params.original);
    const nextProviders = getSecretProviders(params.next);
    const upserts = {};
    const deletes = [];
    for (const [providerAlias, nextProviderConfig] of Object.entries(nextProviders)) {
        const current = originalProviders[providerAlias];
        if ((0, node_util_1.isDeepStrictEqual)(current, nextProviderConfig)) {
            continue;
        }
        upserts[providerAlias] = structuredClone(nextProviderConfig);
    }
    for (const providerAlias of Object.keys(originalProviders)) {
        if (!Object.prototype.hasOwnProperty.call(nextProviders, providerAlias)) {
            deletes.push(providerAlias);
        }
    }
    return {
        upserts,
        deletes: deletes.toSorted(),
    };
}
function hasConfigurePlanChanges(params) {
    return (params.selectedTargets.size > 0 ||
        Object.keys(params.providerChanges.upserts).length > 0 ||
        params.providerChanges.deletes.length > 0);
}
function buildSecretsConfigurePlan(params) {
    return {
        version: 1,
        protocolVersion: 1,
        generatedAt: params.generatedAt ?? new Date().toISOString(),
        generatedBy: "openclaw secrets configure",
        targets: [...params.selectedTargets.values()].map((entry) => ({
            type: entry.type,
            path: entry.path,
            pathSegments: [...entry.pathSegments],
            ref: entry.ref,
            ...(entry.agentId ? { agentId: entry.agentId } : {}),
            ...(entry.providerId ? { providerId: entry.providerId } : {}),
            ...(entry.accountId ? { accountId: entry.accountId } : {}),
            ...(entry.authProfileProvider ? { authProfileProvider: entry.authProfileProvider } : {}),
        })),
        ...(Object.keys(params.providerChanges.upserts).length > 0
            ? { providerUpserts: params.providerChanges.upserts }
            : {}),
        ...(params.providerChanges.deletes.length > 0
            ? { providerDeletes: params.providerChanges.deletes }
            : {}),
        options: {
            scrubEnv: true,
            scrubAuthProfilesForProviderTargets: true,
            scrubLegacyAuthJson: true,
        },
    };
}
