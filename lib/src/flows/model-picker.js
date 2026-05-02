"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyPrimaryModel = void 0;
exports.promptDefaultModel = promptDefaultModel;
exports.promptModelAllowlist = promptModelAllowlist;
exports.applyModelAllowlist = applyModelAllowlist;
exports.applyModelFallbacksFromSelection = applyModelFallbacksFromSelection;
const auth_profiles_js_1 = require("../agents/auth-profiles.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const model_catalog_js_1 = require("../agents/model-catalog.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const shared_js_1 = require("../commands/models/shared.js");
const model_input_js_1 = require("../config/model-input.js");
const providers_js_1 = require("../plugins/providers.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
var provider_model_primary_js_1 = require("../plugins/provider-model-primary.js");
Object.defineProperty(exports, "applyPrimaryModel", { enumerable: true, get: function () { return provider_model_primary_js_1.applyPrimaryModel; } });
const KEEP_VALUE = "__keep__";
const MANUAL_VALUE = "__manual__";
const PROVIDER_FILTER_THRESHOLD = 30;
// Internal router models are valid defaults during auth/setup but not manual API targets.
const HIDDEN_ROUTER_MODELS = new Set(["openrouter/auto"]);
async function loadModelPickerRuntime() {
    return Promise.resolve().then(() => __importStar(require("../commands/model-picker.runtime.js")));
}
const loadResolvedModelPickerRuntime = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(loadModelPickerRuntime, ({ modelPickerRuntime }) => modelPickerRuntime);
function hasAuthForProvider(provider, cfg, store) {
    if ((0, auth_profiles_js_1.listProfilesForProvider)(store, provider).length > 0) {
        return true;
    }
    if ((0, model_auth_js_1.resolveEnvApiKey)(provider)) {
        return true;
    }
    if ((0, model_auth_js_1.hasUsableCustomProviderApiKey)(cfg, provider)) {
        return true;
    }
    return false;
}
function createProviderAuthChecker(params) {
    const authStore = (0, auth_profiles_js_1.ensureAuthProfileStore)(params.agentDir, {
        allowKeychainPrompt: false,
    });
    const authCache = new Map();
    return (provider) => {
        const cached = authCache.get(provider);
        if (cached !== undefined) {
            return cached;
        }
        const value = hasAuthForProvider(provider, params.cfg, authStore);
        authCache.set(provider, value);
        return value;
    };
}
function resolveConfiguredModelRaw(cfg) {
    return (0, model_input_js_1.resolveAgentModelPrimaryValue)(cfg.agents?.defaults?.model) ?? "";
}
function resolveConfiguredModelKeys(cfg) {
    const models = cfg.agents?.defaults?.models ?? {};
    return Object.keys(models)
        .map((key) => key.trim())
        .filter((key) => key.length > 0);
}
function normalizeModelKeys(values) {
    const seen = new Set();
    const next = [];
    for (const raw of values) {
        const value = raw.trim();
        if (!value || seen.has(value)) {
            continue;
        }
        seen.add(value);
        next.push(value);
    }
    return next;
}
function resolveModelRouteHint(provider) {
    const normalized = (0, model_selection_js_1.normalizeProviderId)(provider);
    if (normalized === "openai") {
        return "API key route";
    }
    if (normalized === "openai-codex") {
        return "ChatGPT OAuth route";
    }
    return undefined;
}
function addModelSelectOption(params) {
    const key = (0, model_selection_js_1.modelKey)(params.entry.provider, params.entry.id);
    if (params.seen.has(key) || HIDDEN_ROUTER_MODELS.has(key)) {
        return;
    }
    const hints = [];
    if (params.entry.name && params.entry.name !== params.entry.id) {
        hints.push(params.entry.name);
    }
    if (params.entry.contextWindow) {
        hints.push(`ctx ${(0, shared_js_1.formatTokenK)(params.entry.contextWindow)}`);
    }
    if (params.entry.reasoning) {
        hints.push("reasoning");
    }
    const aliases = params.aliasIndex.byKey.get(key);
    if (aliases?.length) {
        hints.push(`alias: ${aliases.join(", ")}`);
    }
    const routeHint = resolveModelRouteHint(params.entry.provider);
    if (routeHint) {
        hints.push(routeHint);
    }
    if (!params.hasAuth(params.entry.provider)) {
        hints.push("auth missing");
    }
    params.options.push({
        value: key,
        label: key,
        hint: hints.length > 0 ? hints.join(" · ") : undefined,
    });
    params.seen.add(key);
}
function createPreferredProviderMatcher(params) {
    const normalizedPreferredProvider = (0, model_selection_js_1.normalizeProviderId)(params.preferredProvider);
    const preferredOwnerPluginIds = (0, providers_js_1.resolveOwningPluginIdsForProvider)({
        provider: normalizedPreferredProvider,
        config: params.cfg,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const preferredOwnerPluginIdSet = preferredOwnerPluginIds
        ? new Set(preferredOwnerPluginIds)
        : undefined;
    const entryProviderCache = new Map();
    return (entryProvider) => {
        const normalizedEntryProvider = (0, model_selection_js_1.normalizeProviderId)(entryProvider);
        if (normalizedEntryProvider === normalizedPreferredProvider) {
            return true;
        }
        const cached = entryProviderCache.get(normalizedEntryProvider);
        if (cached !== undefined) {
            return cached;
        }
        const value = !!preferredOwnerPluginIdSet &&
            !!(0, providers_js_1.resolveOwningPluginIdsForProvider)({
                provider: normalizedEntryProvider,
                config: params.cfg,
                workspaceDir: params.workspaceDir,
                env: params.env,
            })?.some((pluginId) => preferredOwnerPluginIdSet.has(pluginId));
        entryProviderCache.set(normalizedEntryProvider, value);
        return value;
    };
}
async function promptManualModel(params) {
    const modelInput = await params.prompter.text({
        message: params.allowBlank ? "Default model (blank to keep)" : "Default model",
        initialValue: params.initialValue,
        placeholder: "provider/model",
        validate: params.allowBlank
            ? undefined
            : (value) => ((0, string_coerce_js_1.normalizeOptionalString)(value) ? undefined : "Required"),
    });
    const model = (modelInput ?? "").trim();
    if (!model) {
        return {};
    }
    return { model };
}
function buildModelProviderFilterOptions(models) {
    const providerIds = Array.from(new Set(models.map((entry) => entry.provider))).toSorted((a, b) => a.localeCompare(b));
    return providerIds.map((provider) => {
        const count = models.filter((entry) => entry.provider === provider).length;
        return {
            value: provider,
            label: provider,
            hint: `${count} model${count === 1 ? "" : "s"}`,
        };
    });
}
async function maybeFilterModelsByProvider(params) {
    const providerIds = Array.from(new Set(params.models.map((entry) => entry.provider))).toSorted((a, b) => a.localeCompare(b));
    const hasPreferredProvider = !!params.preferredProvider;
    const shouldPromptProvider = !hasPreferredProvider &&
        providerIds.length > 1 &&
        params.models.length > PROVIDER_FILTER_THRESHOLD;
    let next = params.models;
    const matchesPreferredProvider = params.preferredProvider
        ? createPreferredProviderMatcher({
            preferredProvider: params.preferredProvider,
            cfg: params.cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
        })
        : undefined;
    if (shouldPromptProvider) {
        const selection = await params.prompter.select({
            message: "Filter models by provider",
            options: [{ value: "*", label: "All providers" }, ...buildModelProviderFilterOptions(next)],
        });
        if (selection !== "*") {
            next = next.filter((entry) => entry.provider === selection);
        }
    }
    if (hasPreferredProvider && params.preferredProvider) {
        const filtered = next.filter((entry) => matchesPreferredProvider?.(entry.provider));
        if (filtered.length > 0) {
            next = filtered;
        }
    }
    return next;
}
async function resolveProviderPluginSetupOptions(params) {
    const runtime = await loadResolvedModelPickerRuntime();
    const providerModelPickerOptions = "resolveProviderModelPickerContributions" in runtime &&
        typeof runtime.resolveProviderModelPickerContributions === "function"
        ? runtime
            .resolveProviderModelPickerContributions({
            config: params.cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
        })
            .map((contribution) => contribution.option)
        : runtime.resolveProviderModelPickerEntries({
            config: params.cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
        });
    return providerModelPickerOptions.map((entry) => ({
        value: entry.value,
        label: entry.label,
        ...(entry.hint ? { hint: entry.hint } : {}),
    }));
}
async function maybeHandleProviderPluginSelection(params) {
    let pluginResolution = null;
    let pluginProviders = [];
    if (params.selection.startsWith("provider-plugin:")) {
        pluginResolution = params.selection;
    }
    else if (!params.selection.includes("/")) {
        const { resolvePluginProviders } = await loadResolvedModelPickerRuntime();
        pluginProviders = resolvePluginProviders({
            config: params.cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
            mode: "setup",
        });
        pluginResolution = pluginProviders.some((provider) => (0, model_selection_js_1.normalizeProviderId)(provider.id) === (0, model_selection_js_1.normalizeProviderId)(params.selection))
            ? params.selection
            : null;
    }
    if (!pluginResolution) {
        return null;
    }
    if (!params.agentDir || !params.runtime) {
        await params.prompter.note("Provider setup requires agent and runtime context.", "Provider setup unavailable");
        return {};
    }
    const { resolvePluginProviders, resolveProviderPluginChoice, runProviderModelSelectedHook, runProviderPluginAuthMethod, } = await loadResolvedModelPickerRuntime();
    if (pluginProviders.length === 0) {
        pluginProviders = resolvePluginProviders({
            config: params.cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
            mode: "setup",
        });
    }
    const resolved = resolveProviderPluginChoice({
        providers: pluginProviders,
        choice: pluginResolution,
    });
    if (!resolved) {
        return {};
    }
    const applied = await runProviderPluginAuthMethod({
        config: params.cfg,
        runtime: params.runtime,
        prompter: params.prompter,
        method: resolved.method,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
    });
    if (applied.defaultModel) {
        await runProviderModelSelectedHook({
            config: applied.config,
            model: applied.defaultModel,
            prompter: params.prompter,
            agentDir: params.agentDir,
            workspaceDir: params.workspaceDir,
            env: params.env,
        });
    }
    return { model: applied.defaultModel, config: applied.config };
}
async function promptDefaultModel(params) {
    const cfg = params.config;
    const allowKeep = params.allowKeep ?? true;
    const includeManual = params.includeManual ?? true;
    const includeProviderPluginSetups = params.includeProviderPluginSetups ?? false;
    const ignoreAllowlist = params.ignoreAllowlist ?? false;
    const preferredProviderRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.preferredProvider);
    const preferredProvider = preferredProviderRaw
        ? (0, model_selection_js_1.normalizeProviderId)(preferredProviderRaw)
        : undefined;
    const configuredRaw = resolveConfiguredModelRaw(cfg);
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const resolvedKey = (0, model_selection_js_1.modelKey)(resolved.provider, resolved.model);
    const configuredKey = configuredRaw ? resolvedKey : "";
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg, useCache: false });
    if (catalog.length === 0) {
        return promptManualModel({
            prompter: params.prompter,
            allowBlank: allowKeep,
            initialValue: configuredRaw || resolvedKey || undefined,
        });
    }
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
    });
    const models = ignoreAllowlist
        ? catalog
        : (() => {
            const { allowedCatalog } = (0, model_selection_js_1.buildAllowedModelSet)({
                cfg,
                catalog,
                defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            });
            return allowedCatalog.length > 0 ? allowedCatalog : catalog;
        })();
    if (models.length === 0) {
        return promptManualModel({
            prompter: params.prompter,
            allowBlank: allowKeep,
            initialValue: configuredRaw || resolvedKey || undefined,
        });
    }
    const filteredModels = await maybeFilterModelsByProvider({
        models,
        preferredProvider,
        prompter: params.prompter,
        cfg,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const matchesPreferredProvider = preferredProvider
        ? createPreferredProviderMatcher({
            preferredProvider,
            cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
        })
        : undefined;
    const hasPreferredProvider = preferredProvider
        ? filteredModels.some((entry) => matchesPreferredProvider?.(entry.provider))
        : false;
    const hasAuth = createProviderAuthChecker({ cfg, agentDir: params.agentDir });
    const options = [];
    if (allowKeep) {
        options.push({
            value: KEEP_VALUE,
            label: configuredRaw
                ? `Keep current (${configuredRaw})`
                : `Keep current (default: ${resolvedKey})`,
            hint: configuredRaw && configuredRaw !== resolvedKey ? `resolves to ${resolvedKey}` : undefined,
        });
    }
    if (includeManual) {
        options.push({ value: MANUAL_VALUE, label: "Enter model manually" });
    }
    if (includeProviderPluginSetups && params.agentDir) {
        options.push(...(await resolveProviderPluginSetupOptions({
            cfg,
            workspaceDir: params.workspaceDir,
            env: params.env,
        })));
    }
    const seen = new Set();
    for (const entry of filteredModels) {
        addModelSelectOption({ entry, options, seen, aliasIndex, hasAuth });
    }
    if (configuredKey && !seen.has(configuredKey)) {
        options.push({
            value: configuredKey,
            label: configuredKey,
            hint: "current (not in catalog)",
        });
    }
    let initialValue = allowKeep ? KEEP_VALUE : configuredKey || undefined;
    if (allowKeep &&
        hasPreferredProvider &&
        preferredProvider &&
        !matchesPreferredProvider?.(resolved.provider)) {
        const firstModel = filteredModels[0];
        if (firstModel) {
            initialValue = (0, model_selection_js_1.modelKey)(firstModel.provider, firstModel.id);
        }
    }
    const selection = await params.prompter.select({
        message: params.message ?? "Default model",
        options,
        initialValue,
    });
    const selectedValue = selection ?? "";
    if (selectedValue === KEEP_VALUE) {
        return {};
    }
    if (selectedValue === MANUAL_VALUE) {
        return promptManualModel({
            prompter: params.prompter,
            allowBlank: false,
            initialValue: configuredRaw || resolvedKey || undefined,
        });
    }
    const providerPluginResult = await maybeHandleProviderPluginSelection({
        selection: selectedValue,
        cfg,
        prompter: params.prompter,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
        env: params.env,
        runtime: params.runtime,
    });
    if (providerPluginResult) {
        return providerPluginResult;
    }
    const model = selectedValue;
    const { runProviderModelSelectedHook } = await loadResolvedModelPickerRuntime();
    await runProviderModelSelectedHook({
        config: cfg,
        model,
        prompter: params.prompter,
        agentDir: params.agentDir,
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    return { model };
}
async function promptModelAllowlist(params) {
    const cfg = params.config;
    const existingKeys = resolveConfiguredModelKeys(cfg);
    const allowedKeys = normalizeModelKeys(params.allowedKeys ?? []);
    const allowedKeySet = allowedKeys.length > 0 ? new Set(allowedKeys) : null;
    const preferredProviderRaw = (0, string_coerce_js_1.normalizeOptionalString)(params.preferredProvider);
    const preferredProvider = preferredProviderRaw
        ? (0, model_selection_js_1.normalizeProviderId)(preferredProviderRaw)
        : undefined;
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const resolvedKey = (0, model_selection_js_1.modelKey)(resolved.provider, resolved.model);
    const initialSeeds = normalizeModelKeys([
        ...existingKeys,
        resolvedKey,
        ...(params.initialSelections ?? []),
    ]);
    const initialKeys = allowedKeySet
        ? initialSeeds.filter((key) => allowedKeySet.has(key))
        : initialSeeds;
    const catalog = await (0, model_catalog_js_1.loadModelCatalog)({ config: cfg, useCache: false });
    if (catalog.length === 0 && allowedKeys.length === 0) {
        const raw = await params.prompter.text({
            message: params.message ??
                "Allowlist models (comma-separated provider/model; blank to keep current)",
            initialValue: existingKeys.join(", "),
            placeholder: "provider/model, other-provider/model",
        });
        const parsed = (raw ?? "")
            .split(",")
            .map((value) => value.trim())
            .filter((value) => value.length > 0);
        if (parsed.length === 0) {
            return {};
        }
        return { models: normalizeModelKeys(parsed) };
    }
    const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
    });
    const hasAuth = createProviderAuthChecker({ cfg, agentDir: params.agentDir });
    const matchesPreferredProvider = preferredProvider
        ? createPreferredProviderMatcher({
            preferredProvider,
            cfg,
        })
        : undefined;
    const options = [];
    const seen = new Set();
    const allowedCatalog = allowedKeySet
        ? catalog.filter((entry) => allowedKeySet.has((0, model_selection_js_1.modelKey)(entry.provider, entry.id)))
        : catalog;
    const filteredCatalog = preferredProvider && allowedCatalog.some((entry) => matchesPreferredProvider?.(entry.provider))
        ? allowedCatalog.filter((entry) => matchesPreferredProvider?.(entry.provider))
        : allowedCatalog;
    for (const entry of filteredCatalog) {
        addModelSelectOption({ entry, options, seen, aliasIndex, hasAuth });
    }
    const supplementalKeys = allowedKeySet ? allowedKeys : existingKeys;
    for (const key of supplementalKeys) {
        if (seen.has(key)) {
            continue;
        }
        options.push({
            value: key,
            label: key,
            hint: allowedKeySet ? "allowed (not in catalog)" : "configured (not in catalog)",
        });
        seen.add(key);
    }
    if (options.length === 0) {
        return {};
    }
    const selection = await params.prompter.multiselect({
        message: params.message ?? "Models in /model picker (multi-select)",
        options,
        initialValues: initialKeys.length > 0 ? initialKeys : undefined,
        searchable: true,
    });
    const selected = normalizeModelKeys(selection);
    if (selected.length > 0) {
        return { models: selected };
    }
    if (existingKeys.length === 0) {
        return { models: [] };
    }
    const confirmClear = await params.prompter.confirm({
        message: "Clear the model allowlist? (shows all models)",
        initialValue: false,
    });
    if (!confirmClear) {
        return {};
    }
    return { models: [] };
}
function applyModelAllowlist(cfg, models) {
    const defaults = cfg.agents?.defaults;
    const normalized = normalizeModelKeys(models);
    if (normalized.length === 0) {
        if (!defaults?.models) {
            return cfg;
        }
        const { models: _ignored, ...restDefaults } = defaults;
        return {
            ...cfg,
            agents: {
                ...cfg.agents,
                defaults: restDefaults,
            },
        };
    }
    const existingModels = defaults?.models ?? {};
    const nextModels = {};
    for (const key of normalized) {
        nextModels[key] = existingModels[key] ?? {};
    }
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...defaults,
                models: nextModels,
            },
        },
    };
}
function applyModelFallbacksFromSelection(cfg, selection) {
    const normalized = normalizeModelKeys(selection);
    if (normalized.length <= 1) {
        return cfg;
    }
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const resolvedKey = (0, model_selection_js_1.modelKey)(resolved.provider, resolved.model);
    if (!normalized.includes(resolvedKey)) {
        return cfg;
    }
    const defaults = cfg.agents?.defaults;
    const existingModel = defaults?.model;
    const existingPrimary = typeof existingModel === "string"
        ? existingModel
        : existingModel && typeof existingModel === "object"
            ? existingModel.primary
            : undefined;
    const fallbacks = normalized.filter((key) => key !== resolvedKey);
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...defaults,
                model: {
                    ...(typeof existingModel === "object" ? existingModel : undefined),
                    primary: existingPrimary ?? resolvedKey,
                    fallbacks,
                },
            },
        },
    };
}
