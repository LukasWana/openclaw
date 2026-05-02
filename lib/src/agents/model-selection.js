"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCliProvider = exports.parseModelRef = exports.normalizeProviderIdForAuth = exports.normalizeProviderId = exports.normalizeModelRef = exports.modelKey = exports.legacyModelKey = exports.findNormalizedProviderValue = exports.findNormalizedProviderKey = exports.resolveThinkingDefault = void 0;
exports.resolvePersistedOverrideModelRef = resolvePersistedOverrideModelRef;
exports.resolvePersistedModelRef = resolvePersistedModelRef;
exports.resolvePersistedSelectedModelRef = resolvePersistedSelectedModelRef;
exports.normalizeStoredOverrideModel = normalizeStoredOverrideModel;
exports.inferUniqueProviderFromConfiguredModels = inferUniqueProviderFromConfiguredModels;
exports.resolveAllowlistModelKey = resolveAllowlistModelKey;
exports.buildConfiguredAllowlistKeys = buildConfiguredAllowlistKeys;
exports.buildModelAliasIndex = buildModelAliasIndex;
exports.resolveModelRefFromString = resolveModelRefFromString;
exports.resolveConfiguredModelRef = resolveConfiguredModelRef;
exports.resolveDefaultModelForAgent = resolveDefaultModelForAgent;
exports.resolveSubagentConfiguredModelSelection = resolveSubagentConfiguredModelSelection;
exports.resolveSubagentSpawnModelSelection = resolveSubagentSpawnModelSelection;
exports.buildAllowedModelSet = buildAllowedModelSet;
exports.buildConfiguredModelCatalog = buildConfiguredModelCatalog;
exports.getModelRefStatus = getModelRefStatus;
exports.resolveAllowedModelRef = resolveAllowedModelRef;
exports.resolveReasoningDefault = resolveReasoningDefault;
exports.resolveHooksGmailModel = resolveHooksGmailModel;
exports.normalizeModelSelection = normalizeModelSelection;
const model_input_js_1 = require("../config/model-input.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ansi_js_1 = require("../terminal/ansi.js");
const agent_scope_js_1 = require("./agent-scope.js");
const configured_provider_fallback_js_1 = require("./configured-provider-fallback.js");
const defaults_js_1 = require("./defaults.js");
const model_ref_profile_js_1 = require("./model-ref-profile.js");
var model_thinking_default_js_1 = require("./model-thinking-default.js");
Object.defineProperty(exports, "resolveThinkingDefault", { enumerable: true, get: function () { return model_thinking_default_js_1.resolveThinkingDefault; } });
const model_selection_normalize_js_1 = require("./model-selection-normalize.js");
Object.defineProperty(exports, "findNormalizedProviderKey", { enumerable: true, get: function () { return model_selection_normalize_js_1.findNormalizedProviderKey; } });
Object.defineProperty(exports, "findNormalizedProviderValue", { enumerable: true, get: function () { return model_selection_normalize_js_1.findNormalizedProviderValue; } });
Object.defineProperty(exports, "legacyModelKey", { enumerable: true, get: function () { return model_selection_normalize_js_1.legacyModelKey; } });
Object.defineProperty(exports, "modelKey", { enumerable: true, get: function () { return model_selection_normalize_js_1.modelKey; } });
Object.defineProperty(exports, "normalizeModelRef", { enumerable: true, get: function () { return model_selection_normalize_js_1.normalizeModelRef; } });
Object.defineProperty(exports, "normalizeProviderId", { enumerable: true, get: function () { return model_selection_normalize_js_1.normalizeProviderId; } });
Object.defineProperty(exports, "normalizeProviderIdForAuth", { enumerable: true, get: function () { return model_selection_normalize_js_1.normalizeProviderIdForAuth; } });
Object.defineProperty(exports, "parseModelRef", { enumerable: true, get: function () { return model_selection_normalize_js_1.parseModelRef; } });
let log = null;
function getLog() {
    log ?? (log = (0, subsystem_js_1.createSubsystemLogger)("model-selection"));
    return log;
}
function sanitizeModelWarningValue(value) {
    const stripped = value ? (0, ansi_js_1.stripAnsi)(value) : "";
    let controlBoundary = -1;
    for (let index = 0; index < stripped.length; index += 1) {
        const code = stripped.charCodeAt(index);
        if (code <= 0x1f || code === 0x7f) {
            controlBoundary = index;
            break;
        }
    }
    if (controlBoundary === -1) {
        return (0, ansi_js_1.sanitizeForLog)(stripped);
    }
    return (0, ansi_js_1.sanitizeForLog)(stripped.slice(0, controlBoundary));
}
var model_selection_cli_js_1 = require("./model-selection-cli.js");
Object.defineProperty(exports, "isCliProvider", { enumerable: true, get: function () { return model_selection_cli_js_1.isCliProvider; } });
function resolvePersistedOverrideModelRef(params) {
    const defaultProvider = params.defaultProvider.trim();
    const overrideProvider = params.overrideProvider?.trim();
    const overrideModel = params.overrideModel?.trim();
    if (!overrideModel) {
        return null;
    }
    const encodedOverride = overrideProvider ? `${overrideProvider}/${overrideModel}` : overrideModel;
    return ((0, model_selection_normalize_js_1.parseModelRef)(encodedOverride, defaultProvider) ?? {
        provider: overrideProvider || defaultProvider,
        model: overrideModel,
    });
}
/**
 * Runtime-first resolver for persisted model metadata.
 * Use this when callers intentionally want the last executed model identity.
 */
function resolvePersistedModelRef(params) {
    const defaultProvider = params.defaultProvider.trim();
    const runtimeProvider = params.runtimeProvider?.trim();
    const runtimeModel = params.runtimeModel?.trim();
    if (runtimeModel) {
        if (runtimeProvider) {
            return { provider: runtimeProvider, model: runtimeModel };
        }
        return ((0, model_selection_normalize_js_1.parseModelRef)(runtimeModel, defaultProvider) ?? {
            provider: defaultProvider,
            model: runtimeModel,
        });
    }
    return resolvePersistedOverrideModelRef({
        defaultProvider,
        overrideProvider: params.overrideProvider,
        overrideModel: params.overrideModel,
    });
}
/**
 * Selected-model resolver for persisted model metadata.
 * Use this for control/status/UI surfaces that should honor explicit session
 * overrides before falling back to runtime identity.
 */
function resolvePersistedSelectedModelRef(params) {
    const override = resolvePersistedOverrideModelRef({
        defaultProvider: params.defaultProvider,
        overrideProvider: params.overrideProvider,
        overrideModel: params.overrideModel,
    });
    if (override) {
        return override;
    }
    return resolvePersistedModelRef({
        defaultProvider: params.defaultProvider,
        runtimeProvider: params.runtimeProvider,
        runtimeModel: params.runtimeModel,
    });
}
function normalizeStoredOverrideModel(params) {
    const providerOverride = params.providerOverride?.trim();
    const modelOverride = params.modelOverride?.trim();
    if (!providerOverride || !modelOverride) {
        return {
            providerOverride,
            modelOverride,
        };
    }
    const providerPrefix = `${providerOverride.toLowerCase()}/`;
    return {
        providerOverride,
        modelOverride: modelOverride.toLowerCase().startsWith(providerPrefix)
            ? modelOverride.slice(providerOverride.length + 1).trim() || modelOverride
            : modelOverride,
    };
}
function inferUniqueProviderFromConfiguredModels(params) {
    const model = params.model.trim();
    if (!model) {
        return undefined;
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model);
    const providers = new Set();
    const addProvider = (provider) => {
        const normalizedProvider = (0, model_selection_normalize_js_1.normalizeProviderId)(provider);
        if (!normalizedProvider) {
            return;
        }
        providers.add(normalizedProvider);
    };
    const configuredModels = params.cfg.agents?.defaults?.models;
    if (configuredModels) {
        for (const key of Object.keys(configuredModels)) {
            const ref = key.trim();
            if (!ref || !ref.includes("/")) {
                continue;
            }
            const parsed = (0, model_selection_normalize_js_1.parseModelRef)(ref, defaults_js_1.DEFAULT_PROVIDER, {
                allowPluginNormalization: false,
            });
            if (!parsed) {
                continue;
            }
            if (parsed.model === model || (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed.model) === normalized) {
                addProvider(parsed.provider);
                if (providers.size > 1) {
                    return undefined;
                }
            }
        }
    }
    const configuredProviders = params.cfg.models?.providers;
    if (configuredProviders) {
        for (const [providerId, providerConfig] of Object.entries(configuredProviders)) {
            const models = providerConfig?.models;
            if (!Array.isArray(models)) {
                continue;
            }
            for (const entry of models) {
                const modelId = entry?.id?.trim();
                if (!modelId) {
                    continue;
                }
                if (modelId === model || (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId) === normalized) {
                    addProvider(providerId);
                }
            }
            if (providers.size > 1) {
                return undefined;
            }
        }
    }
    if (providers.size !== 1) {
        return undefined;
    }
    return providers.values().next().value;
}
function resolveAllowlistModelKey(raw, defaultProvider) {
    const parsed = (0, model_selection_normalize_js_1.parseModelRef)(raw, defaultProvider);
    if (!parsed) {
        return null;
    }
    return (0, model_selection_normalize_js_1.modelKey)(parsed.provider, parsed.model);
}
function buildConfiguredAllowlistKeys(params) {
    const rawAllowlist = Object.keys(params.cfg?.agents?.defaults?.models ?? {});
    if (rawAllowlist.length === 0) {
        return null;
    }
    const keys = new Set();
    for (const raw of rawAllowlist) {
        const key = resolveAllowlistModelKey(raw, params.defaultProvider);
        if (key) {
            keys.add(key);
        }
    }
    return keys.size > 0 ? keys : null;
}
function buildModelAliasIndex(params) {
    const byAlias = new Map();
    const byKey = new Map();
    const rawModels = params.cfg.agents?.defaults?.models ?? {};
    for (const [keyRaw, entryRaw] of Object.entries(rawModels)) {
        const parsed = (0, model_selection_normalize_js_1.parseModelRef)(keyRaw, params.defaultProvider, {
            allowPluginNormalization: params.allowPluginNormalization,
        });
        if (!parsed) {
            continue;
        }
        const alias = (0, string_coerce_js_1.normalizeOptionalString)(entryRaw?.alias) ?? "";
        if (!alias) {
            continue;
        }
        const aliasKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(alias);
        byAlias.set(aliasKey, { alias, ref: parsed });
        const key = (0, model_selection_normalize_js_1.modelKey)(parsed.provider, parsed.model);
        const existing = byKey.get(key) ?? [];
        existing.push(alias);
        byKey.set(key, existing);
    }
    return { byAlias, byKey };
}
function buildModelCatalogMetadata(params) {
    const configuredByKey = new Map();
    for (const entry of buildConfiguredModelCatalog({ cfg: params.cfg })) {
        configuredByKey.set((0, model_selection_normalize_js_1.modelKey)(entry.provider, entry.id), entry);
    }
    const aliasByKey = new Map();
    const configuredModels = params.cfg.agents?.defaults?.models ?? {};
    for (const [rawKey, entryRaw] of Object.entries(configuredModels)) {
        const key = resolveAllowlistModelKey(rawKey, params.defaultProvider);
        if (!key) {
            continue;
        }
        const alias = (entryRaw?.alias ?? "").trim();
        if (!alias) {
            continue;
        }
        aliasByKey.set(key, alias);
    }
    return { configuredByKey, aliasByKey };
}
function applyModelCatalogMetadata(params) {
    const key = (0, model_selection_normalize_js_1.modelKey)(params.entry.provider, params.entry.id);
    const configuredEntry = params.metadata.configuredByKey.get(key);
    const alias = params.metadata.aliasByKey.get(key);
    if (!configuredEntry && !alias) {
        return params.entry;
    }
    const nextAlias = alias ?? params.entry.alias;
    const nextContextWindow = configuredEntry?.contextWindow ?? params.entry.contextWindow;
    const nextReasoning = configuredEntry?.reasoning ?? params.entry.reasoning;
    const nextInput = configuredEntry?.input ?? params.entry.input;
    return {
        ...params.entry,
        name: configuredEntry?.name ?? params.entry.name,
        ...(nextAlias ? { alias: nextAlias } : {}),
        ...(nextContextWindow !== undefined ? { contextWindow: nextContextWindow } : {}),
        ...(nextReasoning !== undefined ? { reasoning: nextReasoning } : {}),
        ...(nextInput ? { input: nextInput } : {}),
    };
}
function buildSyntheticAllowedCatalogEntry(params) {
    const key = (0, model_selection_normalize_js_1.modelKey)(params.parsed.provider, params.parsed.model);
    const configuredEntry = params.metadata.configuredByKey.get(key);
    const alias = params.metadata.aliasByKey.get(key);
    const nextContextWindow = configuredEntry?.contextWindow;
    const nextReasoning = configuredEntry?.reasoning;
    const nextInput = configuredEntry?.input;
    return {
        id: params.parsed.model,
        name: configuredEntry?.name ?? params.parsed.model,
        provider: params.parsed.provider,
        ...(alias ? { alias } : {}),
        ...(nextContextWindow !== undefined ? { contextWindow: nextContextWindow } : {}),
        ...(nextReasoning !== undefined ? { reasoning: nextReasoning } : {}),
        ...(nextInput ? { input: nextInput } : {}),
    };
}
function resolveModelRefFromString(params) {
    const { model } = (0, model_ref_profile_js_1.splitTrailingAuthProfile)(params.raw);
    if (!model) {
        return null;
    }
    if (!model.includes("/")) {
        const aliasKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(model);
        const aliasMatch = params.aliasIndex?.byAlias.get(aliasKey);
        if (aliasMatch) {
            return { ref: aliasMatch.ref, alias: aliasMatch.alias };
        }
    }
    const parsed = (0, model_selection_normalize_js_1.parseModelRef)(model, params.defaultProvider, {
        allowPluginNormalization: params.allowPluginNormalization,
    });
    if (!parsed) {
        return null;
    }
    return { ref: parsed };
}
function resolveConfiguredModelRef(params) {
    const rawModel = (0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg.agents?.defaults?.model) ?? "";
    if (rawModel) {
        const trimmed = rawModel.trim();
        const aliasIndex = buildModelAliasIndex({
            cfg: params.cfg,
            defaultProvider: params.defaultProvider,
            allowPluginNormalization: params.allowPluginNormalization,
        });
        if (!trimmed.includes("/")) {
            const aliasKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
            const aliasMatch = aliasIndex.byAlias.get(aliasKey);
            if (aliasMatch) {
                return aliasMatch.ref;
            }
            const inferredProvider = inferUniqueProviderFromConfiguredModels({
                cfg: params.cfg,
                model: trimmed,
            });
            if (inferredProvider) {
                return { provider: inferredProvider, model: trimmed };
            }
            // Default to the configured provider if no provider is specified, but warn as this is deprecated.
            const safeTrimmed = sanitizeModelWarningValue(trimmed);
            const safeResolved = (0, ansi_js_1.sanitizeForLog)(`${params.defaultProvider}/${safeTrimmed}`);
            getLog().warn(`Model "${safeTrimmed}" specified without provider. Falling back to "${safeResolved}". Please use "${safeResolved}" in your config.`);
            return { provider: params.defaultProvider, model: trimmed };
        }
        const resolved = resolveModelRefFromString({
            raw: trimmed,
            defaultProvider: params.defaultProvider,
            aliasIndex,
            allowPluginNormalization: params.allowPluginNormalization,
        });
        if (resolved) {
            return resolved.ref;
        }
        // User specified a model but it could not be resolved — warn before falling back.
        const safe = (0, ansi_js_1.sanitizeForLog)(trimmed);
        const safeFallback = (0, ansi_js_1.sanitizeForLog)(`${params.defaultProvider}/${params.defaultModel}`);
        getLog().warn(`Model "${safe}" could not be resolved. Falling back to default "${safeFallback}".`);
    }
    // Before falling back to the hardcoded default, check if the default provider
    // is actually available. If it isn't but other providers are configured, prefer
    // the first configured provider's first model to avoid reporting a stale default
    // from a removed provider. (See #38880)
    const fallbackProvider = (0, configured_provider_fallback_js_1.resolveConfiguredProviderFallback)({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    if (fallbackProvider) {
        return fallbackProvider;
    }
    return { provider: params.defaultProvider, model: params.defaultModel };
}
function resolveDefaultModelForAgent(params) {
    const agentModelOverride = params.agentId
        ? (0, agent_scope_js_1.resolveAgentEffectiveModelPrimary)(params.cfg, params.agentId)
        : undefined;
    const cfg = agentModelOverride && agentModelOverride.length > 0
        ? {
            ...params.cfg,
            agents: {
                ...params.cfg.agents,
                defaults: {
                    ...params.cfg.agents?.defaults,
                    model: {
                        ...(0, model_input_js_1.toAgentModelListLike)(params.cfg.agents?.defaults?.model),
                        primary: agentModelOverride,
                    },
                },
            },
        }
        : params.cfg;
    return resolveConfiguredModelRef({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
}
function resolveAllowedFallbacks(params) {
    if (params.agentId) {
        const override = (0, agent_scope_js_1.resolveAgentModelFallbacksOverride)(params.cfg, params.agentId);
        if (override !== undefined) {
            return override;
        }
    }
    return (0, model_input_js_1.resolveAgentModelFallbackValues)(params.cfg.agents?.defaults?.model);
}
function resolveSubagentConfiguredModelSelection(params) {
    const agentConfig = (0, agent_scope_js_1.resolveAgentConfig)(params.cfg, params.agentId);
    return (normalizeModelSelection(agentConfig?.subagents?.model) ??
        normalizeModelSelection(agentConfig?.model) ??
        normalizeModelSelection(params.cfg.agents?.defaults?.subagents?.model));
}
function resolveSubagentSpawnModelSelection(params) {
    const runtimeDefault = resolveDefaultModelForAgent({
        cfg: params.cfg,
        agentId: params.agentId,
    });
    return (normalizeModelSelection(params.modelOverride) ??
        resolveSubagentConfiguredModelSelection({
            cfg: params.cfg,
            agentId: params.agentId,
        }) ??
        normalizeModelSelection((0, model_input_js_1.resolveAgentModelPrimaryValue)(params.cfg.agents?.defaults?.model)) ??
        `${runtimeDefault.provider}/${runtimeDefault.model}`);
}
function buildAllowedModelSet(params) {
    const metadata = buildModelCatalogMetadata({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    const catalog = params.catalog.map((entry) => applyModelCatalogMetadata({ entry, metadata }));
    const rawAllowlist = (() => {
        const modelMap = params.cfg.agents?.defaults?.models ?? {};
        return Object.keys(modelMap);
    })();
    const allowAny = rawAllowlist.length === 0;
    const defaultModel = params.defaultModel?.trim();
    const defaultRef = defaultModel && params.defaultProvider
        ? (0, model_selection_normalize_js_1.parseModelRef)(defaultModel, params.defaultProvider)
        : null;
    const defaultKey = defaultRef ? (0, model_selection_normalize_js_1.modelKey)(defaultRef.provider, defaultRef.model) : undefined;
    const catalogKeys = new Set(catalog.map((entry) => (0, model_selection_normalize_js_1.modelKey)(entry.provider, entry.id)));
    if (allowAny) {
        if (defaultKey) {
            catalogKeys.add(defaultKey);
        }
        return {
            allowAny: true,
            allowedCatalog: catalog,
            allowedKeys: catalogKeys,
        };
    }
    const allowedKeys = new Set();
    const syntheticCatalogEntries = new Map();
    for (const raw of rawAllowlist) {
        const parsed = (0, model_selection_normalize_js_1.parseModelRef)(raw, params.defaultProvider);
        if (!parsed) {
            continue;
        }
        const key = (0, model_selection_normalize_js_1.modelKey)(parsed.provider, parsed.model);
        // Explicit allowlist entries are always trusted, even when bundled catalog
        // data is stale and does not include the configured model yet.
        allowedKeys.add(key);
        if (!catalogKeys.has(key) && !syntheticCatalogEntries.has(key)) {
            syntheticCatalogEntries.set(key, buildSyntheticAllowedCatalogEntry({ parsed, metadata }));
        }
    }
    for (const fallback of resolveAllowedFallbacks({
        cfg: params.cfg,
        agentId: params.agentId,
    })) {
        const parsed = (0, model_selection_normalize_js_1.parseModelRef)(fallback, params.defaultProvider);
        if (parsed) {
            const key = (0, model_selection_normalize_js_1.modelKey)(parsed.provider, parsed.model);
            allowedKeys.add(key);
            if (!catalogKeys.has(key) && !syntheticCatalogEntries.has(key)) {
                syntheticCatalogEntries.set(key, buildSyntheticAllowedCatalogEntry({ parsed, metadata }));
            }
        }
    }
    if (defaultKey) {
        allowedKeys.add(defaultKey);
    }
    const allowedCatalog = [
        ...catalog.filter((entry) => allowedKeys.has((0, model_selection_normalize_js_1.modelKey)(entry.provider, entry.id))),
        ...syntheticCatalogEntries.values(),
    ];
    if (allowedCatalog.length === 0 && allowedKeys.size === 0) {
        if (defaultKey) {
            catalogKeys.add(defaultKey);
        }
        return {
            allowAny: true,
            allowedCatalog: catalog,
            allowedKeys: catalogKeys,
        };
    }
    return { allowAny: false, allowedCatalog, allowedKeys };
}
function buildConfiguredModelCatalog(params) {
    const providers = params.cfg.models?.providers;
    if (!providers || typeof providers !== "object") {
        return [];
    }
    const catalog = [];
    for (const [providerRaw, provider] of Object.entries(providers)) {
        const providerId = (0, model_selection_normalize_js_1.normalizeProviderId)(providerRaw);
        if (!providerId || !Array.isArray(provider?.models)) {
            continue;
        }
        for (const model of provider.models) {
            const id = (0, string_coerce_js_1.normalizeOptionalString)(model?.id) ?? "";
            if (!id) {
                continue;
            }
            const name = (0, string_coerce_js_1.normalizeOptionalString)(model?.name) || id;
            const contextWindow = typeof model?.contextWindow === "number" && model.contextWindow > 0
                ? model.contextWindow
                : undefined;
            const reasoning = typeof model?.reasoning === "boolean" ? model.reasoning : undefined;
            const input = Array.isArray(model?.input) ? model.input : undefined;
            catalog.push({
                provider: providerId,
                id,
                name,
                contextWindow,
                reasoning,
                input,
            });
        }
    }
    return catalog;
}
function getModelRefStatus(params) {
    const allowed = buildAllowedModelSet({
        cfg: params.cfg,
        catalog: params.catalog,
        defaultProvider: params.defaultProvider,
        defaultModel: params.defaultModel,
    });
    const key = (0, model_selection_normalize_js_1.modelKey)(params.ref.provider, params.ref.model);
    return {
        key,
        inCatalog: params.catalog.some((entry) => (0, model_selection_normalize_js_1.modelKey)(entry.provider, entry.id) === key),
        allowAny: allowed.allowAny,
        allowed: allowed.allowAny || allowed.allowedKeys.has(key),
    };
}
function resolveAllowedModelRef(params) {
    const trimmed = params.raw.trim();
    if (!trimmed) {
        return { error: "invalid model: empty" };
    }
    const aliasIndex = buildModelAliasIndex({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    // When the model string has no provider prefix ("/"), try to infer the
    // correct provider from the configured allowlist before falling back to the
    // session's current default provider. This prevents provider prefix drift
    // when switching models across different providers (see #48369).
    const effectiveDefaultProvider = !trimmed.includes("/")
        ? (inferUniqueProviderFromConfiguredModels({ cfg: params.cfg, model: trimmed }) ??
            params.defaultProvider)
        : params.defaultProvider;
    const resolved = resolveModelRefFromString({
        raw: trimmed,
        defaultProvider: effectiveDefaultProvider,
        aliasIndex,
    });
    if (!resolved) {
        return { error: `invalid model: ${trimmed}` };
    }
    const status = getModelRefStatus({
        cfg: params.cfg,
        catalog: params.catalog,
        ref: resolved.ref,
        defaultProvider: params.defaultProvider,
        defaultModel: params.defaultModel,
    });
    if (!status.allowed) {
        return { error: `model not allowed: ${status.key}` };
    }
    return { ref: resolved.ref, key: status.key };
}
/** Default reasoning level when session/directive do not set it: "on" if model supports reasoning, else "off". */
function resolveReasoningDefault(params) {
    const key = (0, model_selection_normalize_js_1.modelKey)(params.provider, params.model);
    const candidate = params.catalog?.find((entry) => (entry.provider === params.provider && entry.id === params.model) ||
        (entry.provider === key && entry.id === params.model));
    return candidate?.reasoning === true ? "on" : "off";
}
/**
 * Resolve the model configured for Gmail hook processing.
 * Returns null if hooks.gmail.model is not set.
 */
function resolveHooksGmailModel(params) {
    const hooksModel = params.cfg.hooks?.gmail?.model;
    if (!hooksModel?.trim()) {
        return null;
    }
    const aliasIndex = buildModelAliasIndex({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
    });
    const resolved = resolveModelRefFromString({
        raw: hooksModel,
        defaultProvider: params.defaultProvider,
        aliasIndex,
    });
    return resolved?.ref ?? null;
}
/**
 * Normalize a model selection value (string or `{primary?: string}`) to a
 * plain trimmed string.  Returns `undefined` when the input is empty/missing.
 * Shared by sessions-spawn and cron isolated-agent model resolution.
 */
function normalizeModelSelection(value) {
    if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed || undefined;
    }
    if (!value || typeof value !== "object") {
        return undefined;
    }
    const primary = value.primary;
    if (typeof primary === "string" && primary.trim()) {
        return primary.trim();
    }
    return undefined;
}
