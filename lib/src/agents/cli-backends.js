"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.normalizeClaudeBackendConfig = normalizeClaudeBackendConfig;
exports.resolveCliBackendIds = resolveCliBackendIds;
exports.resolveCliBackendLiveTest = resolveCliBackendLiveTest;
exports.resolveCliBackendConfig = resolveCliBackendConfig;
const cli_backends_runtime_js_1 = require("../plugins/cli-backends.runtime.js");
const setup_registry_js_1 = require("../plugins/setup-registry.js");
const text_transforms_runtime_js_1 = require("../plugins/text-transforms.runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const model_selection_js_1 = require("./model-selection.js");
const plugin_text_transforms_js_1 = require("./plugin-text-transforms.js");
const defaultCliBackendsDeps = {
    resolvePluginSetupCliBackend: setup_registry_js_1.resolvePluginSetupCliBackend,
    resolveRuntimeCliBackends: cli_backends_runtime_js_1.resolveRuntimeCliBackends,
};
let cliBackendsDeps = defaultCliBackendsDeps;
function normalizeClaudeBackendConfig(config) {
    const normalizeConfig = resolveFallbackCliBackendPolicy("claude-cli")?.normalizeConfig;
    return normalizeConfig ? normalizeConfig(config) : config;
}
const FALLBACK_CLI_BACKEND_POLICIES = {};
function normalizeBundleMcpMode(mode, enabled) {
    if (!enabled) {
        return undefined;
    }
    return mode ?? "claude-config-file";
}
function resolveSetupCliBackendPolicy(provider) {
    const entry = cliBackendsDeps.resolvePluginSetupCliBackend({
        backend: provider,
    });
    if (!entry) {
        return undefined;
    }
    return {
        // Setup-registered backends keep narrow CLI paths generic even when the
        // runtime plugin registry has not booted yet.
        bundleMcp: entry.backend.bundleMcp === true,
        bundleMcpMode: normalizeBundleMcpMode(entry.backend.bundleMcpMode, entry.backend.bundleMcp === true),
        baseConfig: entry.backend.config,
        normalizeConfig: entry.backend.normalizeConfig,
        transformSystemPrompt: entry.backend.transformSystemPrompt,
        textTransforms: entry.backend.textTransforms,
    };
}
function resolveFallbackCliBackendPolicy(provider) {
    return FALLBACK_CLI_BACKEND_POLICIES[provider] ?? resolveSetupCliBackendPolicy(provider);
}
function normalizeBackendKey(key) {
    return (0, model_selection_js_1.normalizeProviderId)(key);
}
function pickBackendConfig(config, normalizedId) {
    const directKey = Object.keys(config).find((key) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(key) === normalizedId);
    if (directKey) {
        return config[directKey];
    }
    for (const [key, entry] of Object.entries(config)) {
        if (normalizeBackendKey(key) === normalizedId) {
            return entry;
        }
    }
    return undefined;
}
function resolveRegisteredBackend(provider) {
    const normalized = normalizeBackendKey(provider);
    return cliBackendsDeps
        .resolveRuntimeCliBackends()
        .find((entry) => normalizeBackendKey(entry.id) === normalized);
}
function mergeBackendConfig(base, override) {
    if (!override) {
        return { ...base };
    }
    const baseFresh = base.reliability?.watchdog?.fresh ?? {};
    const baseResume = base.reliability?.watchdog?.resume ?? {};
    const overrideFresh = override.reliability?.watchdog?.fresh ?? {};
    const overrideResume = override.reliability?.watchdog?.resume ?? {};
    return {
        ...base,
        ...override,
        args: override.args ?? base.args,
        env: { ...base.env, ...override.env },
        modelAliases: { ...base.modelAliases, ...override.modelAliases },
        clearEnv: Array.from(new Set([...(base.clearEnv ?? []), ...(override.clearEnv ?? [])])),
        sessionIdFields: override.sessionIdFields ?? base.sessionIdFields,
        sessionArgs: override.sessionArgs ?? base.sessionArgs,
        resumeArgs: override.resumeArgs ?? base.resumeArgs,
        reliability: {
            ...base.reliability,
            ...override.reliability,
            watchdog: {
                ...base.reliability?.watchdog,
                ...override.reliability?.watchdog,
                fresh: {
                    ...baseFresh,
                    ...overrideFresh,
                },
                resume: {
                    ...baseResume,
                    ...overrideResume,
                },
            },
        },
    };
}
function resolveCliBackendIds(cfg) {
    const ids = new Set();
    for (const backend of cliBackendsDeps.resolveRuntimeCliBackends()) {
        ids.add(normalizeBackendKey(backend.id));
    }
    const configured = cfg?.agents?.defaults?.cliBackends ?? {};
    for (const key of Object.keys(configured)) {
        ids.add(normalizeBackendKey(key));
    }
    return ids;
}
function resolveCliBackendLiveTest(provider) {
    const normalized = normalizeBackendKey(provider);
    const entry = cliBackendsDeps.resolvePluginSetupCliBackend({ backend: normalized }) ??
        cliBackendsDeps
            .resolveRuntimeCliBackends()
            .find((backend) => normalizeBackendKey(backend.id) === normalized);
    if (!entry) {
        return null;
    }
    const backend = "backend" in entry ? entry.backend : entry;
    return {
        defaultModelRef: backend.liveTest?.defaultModelRef,
        defaultImageProbe: backend.liveTest?.defaultImageProbe === true,
        defaultMcpProbe: backend.liveTest?.defaultMcpProbe === true,
        dockerNpmPackage: backend.liveTest?.docker?.npmPackage,
        dockerBinaryName: backend.liveTest?.docker?.binaryName,
    };
}
function resolveCliBackendConfig(provider, cfg) {
    const normalized = normalizeBackendKey(provider);
    const runtimeTextTransforms = (0, text_transforms_runtime_js_1.resolveRuntimeTextTransforms)();
    const configured = cfg?.agents?.defaults?.cliBackends ?? {};
    const override = pickBackendConfig(configured, normalized);
    const registered = resolveRegisteredBackend(normalized);
    if (registered) {
        const merged = mergeBackendConfig(registered.config, override);
        const config = registered.normalizeConfig ? registered.normalizeConfig(merged) : merged;
        const command = config.command?.trim();
        if (!command) {
            return null;
        }
        return {
            id: normalized,
            config: { ...config, command },
            bundleMcp: registered.bundleMcp === true,
            bundleMcpMode: normalizeBundleMcpMode(registered.bundleMcpMode, registered.bundleMcp === true),
            pluginId: registered.pluginId,
            transformSystemPrompt: registered.transformSystemPrompt,
            textTransforms: (0, plugin_text_transforms_js_1.mergePluginTextTransforms)(runtimeTextTransforms, registered.textTransforms),
        };
    }
    const fallbackPolicy = resolveFallbackCliBackendPolicy(normalized);
    if (!override) {
        if (!fallbackPolicy?.baseConfig) {
            return null;
        }
        const baseConfig = fallbackPolicy.normalizeConfig
            ? fallbackPolicy.normalizeConfig(fallbackPolicy.baseConfig)
            : fallbackPolicy.baseConfig;
        const command = baseConfig.command?.trim();
        if (!command) {
            return null;
        }
        return {
            id: normalized,
            config: { ...baseConfig, command },
            bundleMcp: fallbackPolicy.bundleMcp,
            bundleMcpMode: fallbackPolicy.bundleMcpMode,
            transformSystemPrompt: fallbackPolicy.transformSystemPrompt,
            textTransforms: (0, plugin_text_transforms_js_1.mergePluginTextTransforms)(runtimeTextTransforms, fallbackPolicy.textTransforms),
        };
    }
    const mergedFallback = fallbackPolicy?.baseConfig
        ? mergeBackendConfig(fallbackPolicy.baseConfig, override)
        : override;
    const config = fallbackPolicy?.normalizeConfig
        ? fallbackPolicy.normalizeConfig(mergedFallback)
        : mergedFallback;
    const command = config.command?.trim();
    if (!command) {
        return null;
    }
    return {
        id: normalized,
        config: { ...config, command },
        bundleMcp: fallbackPolicy?.bundleMcp === true,
        bundleMcpMode: fallbackPolicy?.bundleMcpMode,
        transformSystemPrompt: fallbackPolicy?.transformSystemPrompt,
        textTransforms: (0, plugin_text_transforms_js_1.mergePluginTextTransforms)(runtimeTextTransforms, fallbackPolicy?.textTransforms),
    };
}
exports.__testing = {
    resetDepsForTest() {
        cliBackendsDeps = defaultCliBackendsDeps;
    },
    setDepsForTest(deps) {
        cliBackendsDeps = {
            ...defaultCliBackendsDeps,
            ...deps,
        };
    },
};
