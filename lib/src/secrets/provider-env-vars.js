"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_ENV_VARS = exports.PROVIDER_AUTH_ENV_VAR_CANDIDATES = void 0;
exports.resolveProviderAuthEnvVarCandidates = resolveProviderAuthEnvVarCandidates;
exports.resolveProviderEnvVars = resolveProviderEnvVars;
exports.getProviderEnvVars = getProviderEnvVars;
exports.listKnownProviderAuthEnvVarNames = listKnownProviderAuthEnvVarNames;
exports.listKnownSecretEnvVarNames = listKnownSecretEnvVarNames;
exports.omitEnvKeysCaseInsensitive = omitEnvKeysCaseInsensitive;
const provider_auth_aliases_js_1 = require("../agents/provider-auth-aliases.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const slots_js_1 = require("../plugins/slots.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const CORE_PROVIDER_AUTH_ENV_VAR_CANDIDATES = {
    anthropic: ["ANTHROPIC_OAUTH_TOKEN", "ANTHROPIC_API_KEY"],
    openai: ["OPENAI_API_KEY"],
    voyage: ["VOYAGE_API_KEY"],
    cerebras: ["CEREBRAS_API_KEY"],
    "anthropic-openai": ["ANTHROPIC_API_KEY"],
    "qwen-dashscope": ["DASHSCOPE_API_KEY"],
};
const CORE_PROVIDER_SETUP_ENV_VAR_OVERRIDES = {
    "minimax-cn": ["MINIMAX_API_KEY"],
};
function normalizePluginConfigId(id) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id) ?? "";
}
function hasPluginId(list, pluginId) {
    return Array.isArray(list) && list.some((entry) => normalizePluginConfigId(entry) === pluginId);
}
function findPluginEntry(entries, pluginId) {
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        return undefined;
    }
    for (const [key, value] of Object.entries(entries)) {
        if (normalizePluginConfigId(key) !== pluginId) {
            continue;
        }
        return value && typeof value === "object" && !Array.isArray(value)
            ? value
            : {};
    }
    return undefined;
}
function isWorkspacePluginTrustedForProviderEnvVars(plugin, config) {
    const pluginsConfig = config?.plugins;
    if (pluginsConfig?.enabled === false) {
        return false;
    }
    const pluginId = normalizePluginConfigId(plugin.id);
    if (!pluginId || hasPluginId(pluginsConfig?.deny, pluginId)) {
        return false;
    }
    const entry = findPluginEntry(pluginsConfig?.entries, pluginId);
    if (entry?.enabled === false) {
        return false;
    }
    if (entry?.enabled === true || hasPluginId(pluginsConfig?.allow, pluginId)) {
        return true;
    }
    return ((0, slots_js_1.hasKind)(plugin.kind, "context-engine") &&
        normalizePluginConfigId(pluginsConfig?.slots?.contextEngine) === pluginId);
}
function shouldUsePluginProviderEnvVars(plugin, params) {
    if (plugin.origin !== "workspace" || params?.includeUntrustedWorkspacePlugins !== false) {
        return true;
    }
    return isWorkspacePluginTrustedForProviderEnvVars(plugin, params?.config);
}
function appendUniqueEnvVarCandidates(target, providerId, keys) {
    const normalizedProviderId = providerId.trim();
    if (!normalizedProviderId || keys.length === 0) {
        return;
    }
    const bucket = (target[normalizedProviderId] ?? (target[normalizedProviderId] = []));
    const seen = new Set(bucket);
    for (const key of keys) {
        const normalizedKey = key.trim();
        if (!normalizedKey || seen.has(normalizedKey)) {
            continue;
        }
        seen.add(normalizedKey);
        bucket.push(normalizedKey);
    }
}
function resolveManifestProviderAuthEnvVarCandidates(params) {
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params?.config,
        workspaceDir: params?.workspaceDir,
        env: params?.env,
    });
    const candidates = {};
    for (const plugin of registry.plugins) {
        if (!shouldUsePluginProviderEnvVars(plugin, params)) {
            continue;
        }
        if (!plugin.providerAuthEnvVars) {
            continue;
        }
        for (const [providerId, keys] of Object.entries(plugin.providerAuthEnvVars).toSorted(([left], [right]) => left.localeCompare(right))) {
            appendUniqueEnvVarCandidates(candidates, providerId, keys);
        }
    }
    const aliases = (0, provider_auth_aliases_js_1.resolveProviderAuthAliasMap)(params);
    for (const [alias, target] of Object.entries(aliases).toSorted(([left], [right]) => left.localeCompare(right))) {
        const keys = candidates[target];
        if (keys) {
            appendUniqueEnvVarCandidates(candidates, alias, keys);
        }
    }
    return candidates;
}
function resolveProviderAuthEnvVarCandidates(params) {
    return {
        ...resolveManifestProviderAuthEnvVarCandidates(params),
        ...CORE_PROVIDER_AUTH_ENV_VAR_CANDIDATES,
    };
}
function resolveProviderEnvVars(params) {
    return {
        ...resolveProviderAuthEnvVarCandidates(params),
        ...CORE_PROVIDER_SETUP_ENV_VAR_OVERRIDES,
    };
}
function createLazyReadonlyRecord(resolve) {
    let cached;
    const getResolved = () => {
        cached ?? (cached = resolve());
        return cached;
    };
    return new Proxy({}, {
        get(_target, prop) {
            if (typeof prop !== "string") {
                return undefined;
            }
            return getResolved()[prop];
        },
        has(_target, prop) {
            return typeof prop === "string" && Object.hasOwn(getResolved(), prop);
        },
        ownKeys() {
            return Reflect.ownKeys(getResolved());
        },
        getOwnPropertyDescriptor(_target, prop) {
            if (typeof prop !== "string") {
                return undefined;
            }
            const value = getResolved()[prop];
            if (value === undefined) {
                return undefined;
            }
            return {
                configurable: true,
                enumerable: true,
                value,
                writable: false,
            };
        },
    });
}
/**
 * Provider auth env candidates used by generic auth resolution.
 *
 * Order matters: the first non-empty value wins for helpers such as
 * `resolveEnvApiKey()`. Bundled providers source this from plugin manifest
 * metadata so auth probes do not need to load plugin runtime.
 */
exports.PROVIDER_AUTH_ENV_VAR_CANDIDATES = createLazyReadonlyRecord(() => resolveProviderAuthEnvVarCandidates());
/**
 * Provider env vars used for setup/default secret refs and broad secret
 * scrubbing. This can include non-model providers and may intentionally choose
 * a different preferred first env var than auth resolution.
 *
 * Bundled provider auth envs come from plugin manifests. The override map here
 * is only for true core/non-plugin providers and a few setup-specific ordering
 * overrides where generic onboarding wants a different preferred env var.
 */
exports.PROVIDER_ENV_VARS = createLazyReadonlyRecord(() => resolveProviderEnvVars());
function getProviderEnvVars(providerId, params) {
    const providerEnvVars = resolveProviderEnvVars(params);
    const envVars = Object.hasOwn(providerEnvVars, providerId)
        ? providerEnvVars[providerId]
        : undefined;
    return Array.isArray(envVars) ? [...envVars] : [];
}
const EXTRA_PROVIDER_AUTH_ENV_VARS = ["MINIMAX_CODE_PLAN_KEY", "MINIMAX_CODING_API_KEY"];
// OPENCLAW_API_KEY authenticates the local OpenClaw bridge itself and must
// remain available to child bridge/runtime processes.
function listKnownProviderAuthEnvVarNames(params) {
    return [
        ...new Set([
            ...Object.values(resolveProviderAuthEnvVarCandidates(params)).flatMap((keys) => keys),
            ...Object.values(resolveProviderEnvVars(params)).flatMap((keys) => keys),
            ...EXTRA_PROVIDER_AUTH_ENV_VARS,
        ]),
    ];
}
function listKnownSecretEnvVarNames(params) {
    return [...new Set(Object.values(resolveProviderEnvVars(params)).flatMap((keys) => keys))];
}
function omitEnvKeysCaseInsensitive(baseEnv, keys) {
    const env = { ...baseEnv };
    const denied = new Set();
    for (const key of keys) {
        const normalizedKey = key.trim();
        if (normalizedKey) {
            denied.add(normalizedKey.toUpperCase());
        }
    }
    if (denied.size === 0) {
        return env;
    }
    for (const actualKey of Object.keys(env)) {
        if (denied.has(actualKey.toUpperCase())) {
            delete env[actualKey];
        }
    }
    return env;
}
