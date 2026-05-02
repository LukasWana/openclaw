"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.wrapProviderStreamFn = exports.resolveProviderRuntimePlugin = exports.resetProviderRuntimeHookCacheForTest = exports.prepareProviderExtraParams = exports.clearProviderRuntimeHookCache = void 0;
exports.runProviderDynamicModel = runProviderDynamicModel;
exports.resolveProviderSystemPromptContribution = resolveProviderSystemPromptContribution;
exports.transformProviderSystemPrompt = transformProviderSystemPrompt;
exports.resolveProviderTextTransforms = resolveProviderTextTransforms;
exports.prepareProviderDynamicModel = prepareProviderDynamicModel;
exports.shouldPreferProviderRuntimeResolvedModel = shouldPreferProviderRuntimeResolvedModel;
exports.normalizeProviderResolvedModelWithPlugin = normalizeProviderResolvedModelWithPlugin;
exports.applyProviderResolvedModelCompatWithPlugins = applyProviderResolvedModelCompatWithPlugins;
exports.applyProviderResolvedTransportWithPlugin = applyProviderResolvedTransportWithPlugin;
exports.normalizeProviderModelIdWithPlugin = normalizeProviderModelIdWithPlugin;
exports.normalizeProviderTransportWithPlugin = normalizeProviderTransportWithPlugin;
exports.normalizeProviderConfigWithPlugin = normalizeProviderConfigWithPlugin;
exports.applyProviderNativeStreamingUsageCompatWithPlugin = applyProviderNativeStreamingUsageCompatWithPlugin;
exports.resolveProviderConfigApiKeyWithPlugin = resolveProviderConfigApiKeyWithPlugin;
exports.resolveProviderReplayPolicyWithPlugin = resolveProviderReplayPolicyWithPlugin;
exports.sanitizeProviderReplayHistoryWithPlugin = sanitizeProviderReplayHistoryWithPlugin;
exports.validateProviderReplayTurnsWithPlugin = validateProviderReplayTurnsWithPlugin;
exports.normalizeProviderToolSchemasWithPlugin = normalizeProviderToolSchemasWithPlugin;
exports.inspectProviderToolSchemasWithPlugin = inspectProviderToolSchemasWithPlugin;
exports.resolveProviderReasoningOutputModeWithPlugin = resolveProviderReasoningOutputModeWithPlugin;
exports.resolveProviderStreamFn = resolveProviderStreamFn;
exports.resolveProviderTransportTurnStateWithPlugin = resolveProviderTransportTurnStateWithPlugin;
exports.resolveProviderWebSocketSessionPolicyWithPlugin = resolveProviderWebSocketSessionPolicyWithPlugin;
exports.createProviderEmbeddingProvider = createProviderEmbeddingProvider;
exports.prepareProviderRuntimeAuth = prepareProviderRuntimeAuth;
exports.resolveProviderUsageAuthWithPlugin = resolveProviderUsageAuthWithPlugin;
exports.resolveProviderUsageSnapshotWithPlugin = resolveProviderUsageSnapshotWithPlugin;
exports.matchesProviderContextOverflowWithPlugin = matchesProviderContextOverflowWithPlugin;
exports.classifyProviderFailoverReasonWithPlugin = classifyProviderFailoverReasonWithPlugin;
exports.formatProviderAuthProfileApiKeyWithPlugin = formatProviderAuthProfileApiKeyWithPlugin;
exports.refreshProviderOAuthCredentialWithPlugin = refreshProviderOAuthCredentialWithPlugin;
exports.buildProviderAuthDoctorHintWithPlugin = buildProviderAuthDoctorHintWithPlugin;
exports.resolveProviderCacheTtlEligibility = resolveProviderCacheTtlEligibility;
exports.resolveProviderBinaryThinking = resolveProviderBinaryThinking;
exports.resolveProviderXHighThinking = resolveProviderXHighThinking;
exports.resolveProviderDefaultThinkingLevel = resolveProviderDefaultThinkingLevel;
exports.applyProviderConfigDefaultsWithPlugin = applyProviderConfigDefaultsWithPlugin;
exports.resolveProviderModernModelRef = resolveProviderModernModelRef;
exports.buildProviderMissingAuthMessageWithPlugin = buildProviderMissingAuthMessageWithPlugin;
exports.buildProviderUnknownModelHintWithPlugin = buildProviderUnknownModelHintWithPlugin;
exports.resolveProviderSyntheticAuthWithPlugin = resolveProviderSyntheticAuthWithPlugin;
exports.resolveExternalAuthProfilesWithPlugins = resolveExternalAuthProfilesWithPlugins;
exports.resolveExternalOAuthProfilesWithPlugins = resolveExternalOAuthProfilesWithPlugins;
exports.shouldDeferProviderSyntheticProfileAuthWithPlugin = shouldDeferProviderSyntheticProfileAuthWithPlugin;
exports.resolveProviderBuiltInModelSuppression = resolveProviderBuiltInModelSuppression;
exports.augmentModelCatalogWithProviderPlugins = augmentModelCatalogWithProviderPlugins;
const plugin_text_transforms_js_1 = require("../agents/plugin-text-transforms.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const provider_hook_runtime_js_1 = require("./provider-hook-runtime.js");
Object.defineProperty(exports, "clearProviderRuntimeHookCache", { enumerable: true, get: function () { return provider_hook_runtime_js_1.clearProviderRuntimeHookCache; } });
Object.defineProperty(exports, "prepareProviderExtraParams", { enumerable: true, get: function () { return provider_hook_runtime_js_1.prepareProviderExtraParams; } });
Object.defineProperty(exports, "resetProviderRuntimeHookCacheForTest", { enumerable: true, get: function () { return provider_hook_runtime_js_1.resetProviderRuntimeHookCacheForTest; } });
Object.defineProperty(exports, "resolveProviderRuntimePlugin", { enumerable: true, get: function () { return provider_hook_runtime_js_1.resolveProviderRuntimePlugin; } });
Object.defineProperty(exports, "wrapProviderStreamFn", { enumerable: true, get: function () { return provider_hook_runtime_js_1.wrapProviderStreamFn; } });
const provider_public_artifacts_js_1 = require("./provider-public-artifacts.js");
const providers_js_1 = require("./providers.js");
const runtime_state_js_1 = require("./runtime-state.js");
const text_transforms_runtime_js_1 = require("./text-transforms.runtime.js");
exports.__testing = {
    ...provider_hook_runtime_js_1.__testing,
};
function resolveProviderPluginsForCatalogHooks(params) {
    const workspaceDir = params.workspaceDir ?? (0, runtime_state_js_1.getActivePluginRegistryWorkspaceDirFromState)();
    const onlyPluginIds = (0, providers_js_1.resolveCatalogHookProviderPluginIds)({
        config: params.config,
        workspaceDir,
        env: params.env,
    });
    if (onlyPluginIds.length === 0) {
        return [];
    }
    return (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)({
        ...params,
        workspaceDir,
        onlyPluginIds,
    });
}
function runProviderDynamicModel(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.resolveDynamicModel?.(params.context) ?? undefined;
}
function resolveProviderSystemPromptContribution(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.resolveSystemPromptContribution?.(params.context) ??
        undefined);
}
function transformProviderSystemPrompt(params) {
    const plugin = (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params);
    const textTransforms = (0, plugin_text_transforms_js_1.mergePluginTextTransforms)((0, text_transforms_runtime_js_1.resolveRuntimeTextTransforms)(), plugin?.textTransforms);
    const transformed = plugin?.transformSystemPrompt?.(params.context) ?? params.context.systemPrompt;
    return (0, plugin_text_transforms_js_1.applyPluginTextReplacements)(transformed, textTransforms?.input);
}
function resolveProviderTextTransforms(params) {
    return (0, plugin_text_transforms_js_1.mergePluginTextTransforms)((0, text_transforms_runtime_js_1.resolveRuntimeTextTransforms)(), (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.textTransforms);
}
async function prepareProviderDynamicModel(params) {
    await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.prepareDynamicModel?.(params.context);
}
function shouldPreferProviderRuntimeResolvedModel(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.preferRuntimeResolvedModel?.(params.context) ?? false);
}
function normalizeProviderResolvedModelWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.normalizeResolvedModel?.(params.context) ?? undefined);
}
function resolveProviderCompatHookPlugins(params) {
    const candidates = (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params);
    const owner = (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params);
    if (!owner) {
        return candidates;
    }
    const ordered = [owner, ...candidates];
    const seen = new Set();
    return ordered.filter((candidate) => {
        const key = `${candidate.pluginId ?? ""}:${candidate.id}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
}
function applyCompatPatchToModel(model, patch) {
    const compat = model.compat && typeof model.compat === "object"
        ? model.compat
        : undefined;
    if (Object.entries(patch).every(([key, value]) => compat?.[key] === value)) {
        return model;
    }
    return {
        ...model,
        compat: {
            ...compat,
            ...patch,
        },
    };
}
function applyProviderResolvedModelCompatWithPlugins(params) {
    let nextModel = params.context.model;
    let changed = false;
    for (const plugin of resolveProviderCompatHookPlugins(params)) {
        const patch = plugin.contributeResolvedModelCompat?.({
            ...params.context,
            model: nextModel,
        });
        if (!patch || typeof patch !== "object") {
            continue;
        }
        const patchedModel = applyCompatPatchToModel(nextModel, patch);
        if (patchedModel === nextModel) {
            continue;
        }
        nextModel = patchedModel;
        changed = true;
    }
    return changed ? nextModel : undefined;
}
function applyProviderResolvedTransportWithPlugin(params) {
    const normalized = normalizeProviderTransportWithPlugin({
        provider: params.provider,
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: {
            provider: params.context.provider,
            api: params.context.model.api,
            baseUrl: params.context.model.baseUrl,
        },
    });
    if (!normalized) {
        return undefined;
    }
    const nextApi = normalized.api ?? params.context.model.api;
    const nextBaseUrl = normalized.baseUrl ?? params.context.model.baseUrl;
    if (nextApi === params.context.model.api && nextBaseUrl === params.context.model.baseUrl) {
        return undefined;
    }
    return {
        ...params.context.model,
        api: nextApi,
        baseUrl: nextBaseUrl,
    };
}
function normalizeProviderModelIdWithPlugin(params) {
    const plugin = (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params);
    return (0, string_coerce_js_1.normalizeOptionalString)(plugin?.normalizeModelId?.(params.context));
}
function normalizeProviderTransportWithPlugin(params) {
    const hasTransportChange = (normalized) => (normalized.api ?? params.context.api) !== params.context.api ||
        (normalized.baseUrl ?? params.context.baseUrl) !== params.context.baseUrl;
    const matchedPlugin = (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params);
    const normalizedMatched = matchedPlugin?.normalizeTransport?.(params.context);
    if (normalizedMatched && hasTransportChange(normalizedMatched)) {
        return normalizedMatched;
    }
    for (const candidate of (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params)) {
        if (!candidate.normalizeTransport || candidate === matchedPlugin) {
            continue;
        }
        const normalized = candidate.normalizeTransport(params.context);
        if (normalized && hasTransportChange(normalized)) {
            return normalized;
        }
    }
    return undefined;
}
function normalizeProviderConfigWithPlugin(params) {
    const hasConfigChange = (normalized) => normalized !== params.context.providerConfig;
    const bundledSurface = (0, provider_public_artifacts_js_1.resolveBundledProviderPolicySurface)(params.provider);
    if (bundledSurface?.normalizeConfig) {
        const normalized = bundledSurface.normalizeConfig(params.context);
        return normalized && hasConfigChange(normalized) ? normalized : undefined;
    }
    const matchedPlugin = (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params);
    const normalizedMatched = matchedPlugin?.normalizeConfig?.(params.context);
    if (normalizedMatched && hasConfigChange(normalizedMatched)) {
        return normalizedMatched;
    }
    for (const candidate of (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params)) {
        if (!candidate.normalizeConfig || candidate === matchedPlugin) {
            continue;
        }
        const normalized = candidate.normalizeConfig(params.context);
        if (normalized && hasConfigChange(normalized)) {
            return normalized;
        }
    }
    return undefined;
}
function applyProviderNativeStreamingUsageCompatWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.applyNativeStreamingUsageCompat?.(params.context) ??
        undefined);
}
function resolveProviderConfigApiKeyWithPlugin(params) {
    const bundledSurface = (0, provider_public_artifacts_js_1.resolveBundledProviderPolicySurface)(params.provider);
    if (bundledSurface?.resolveConfigApiKey) {
        return (0, string_coerce_js_1.normalizeOptionalString)(bundledSurface.resolveConfigApiKey(params.context));
    }
    return (0, string_coerce_js_1.normalizeOptionalString)((0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.resolveConfigApiKey?.(params.context));
}
function resolveProviderReplayPolicyWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.buildReplayPolicy?.(params.context) ?? undefined;
}
async function sanitizeProviderReplayHistoryWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.sanitizeReplayHistory?.(params.context);
}
async function validateProviderReplayTurnsWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.validateReplayTurns?.(params.context);
}
function normalizeProviderToolSchemasWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.normalizeToolSchemas?.(params.context) ?? undefined;
}
function inspectProviderToolSchemasWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.inspectToolSchemas?.(params.context) ?? undefined;
}
function resolveProviderReasoningOutputModeWithPlugin(params) {
    const mode = (0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.resolveReasoningOutputMode?.(params.context);
    return mode === "native" || mode === "tagged" ? mode : undefined;
}
function resolveProviderStreamFn(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.createStreamFn?.(params.context) ?? undefined;
}
function resolveProviderTransportTurnStateWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.resolveTransportTurnState?.(params.context) ?? undefined);
}
function resolveProviderWebSocketSessionPolicyWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderHookPlugin)(params)?.resolveWebSocketSessionPolicy?.(params.context) ?? undefined);
}
async function createProviderEmbeddingProvider(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.createEmbeddingProvider?.(params.context);
}
async function prepareProviderRuntimeAuth(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.prepareRuntimeAuth?.(params.context);
}
async function resolveProviderUsageAuthWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.resolveUsageAuth?.(params.context);
}
async function resolveProviderUsageSnapshotWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.fetchUsageSnapshot?.(params.context);
}
function matchesProviderContextOverflowWithPlugin(params) {
    const plugins = params.provider
        ? [(0, provider_hook_runtime_js_1.resolveProviderHookPlugin)({ ...params, provider: params.provider })].filter((plugin) => Boolean(plugin))
        : (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params);
    for (const plugin of plugins) {
        if (plugin.matchesContextOverflowError?.(params.context)) {
            return true;
        }
    }
    return false;
}
function classifyProviderFailoverReasonWithPlugin(params) {
    const plugins = params.provider
        ? [(0, provider_hook_runtime_js_1.resolveProviderHookPlugin)({ ...params, provider: params.provider })].filter((plugin) => Boolean(plugin))
        : (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params);
    for (const plugin of plugins) {
        const reason = plugin.classifyFailoverReason?.(params.context);
        if (reason) {
            return reason;
        }
    }
    return undefined;
}
function formatProviderAuthProfileApiKeyWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.formatApiKey?.(params.context);
}
async function refreshProviderOAuthCredentialWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.refreshOAuth?.(params.context);
}
async function buildProviderAuthDoctorHintWithPlugin(params) {
    return await (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.buildAuthDoctorHint?.(params.context);
}
function resolveProviderCacheTtlEligibility(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.isCacheTtlEligible?.(params.context);
}
function resolveProviderBinaryThinking(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.isBinaryThinking?.(params.context);
}
function resolveProviderXHighThinking(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.supportsXHighThinking?.(params.context);
}
function resolveProviderDefaultThinkingLevel(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.resolveDefaultThinkingLevel?.(params.context);
}
function applyProviderConfigDefaultsWithPlugin(params) {
    const bundledSurface = (0, provider_public_artifacts_js_1.resolveBundledProviderPolicySurface)(params.provider);
    if (bundledSurface?.applyConfigDefaults) {
        return bundledSurface.applyConfigDefaults(params.context) ?? undefined;
    }
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.applyConfigDefaults?.(params.context) ?? undefined;
}
function resolveProviderModernModelRef(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.isModernModelRef?.(params.context);
}
function buildProviderMissingAuthMessageWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.buildMissingAuthMessage?.(params.context) ?? undefined);
}
function buildProviderUnknownModelHintWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.buildUnknownModelHint?.(params.context) ?? undefined;
}
function resolveProviderSyntheticAuthWithPlugin(params) {
    return (0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.resolveSyntheticAuth?.(params.context) ?? undefined;
}
function resolveExternalAuthProfilesWithPlugins(params) {
    const matches = [];
    for (const plugin of (0, provider_hook_runtime_js_1.resolveProviderPluginsForHooks)(params)) {
        const profiles = plugin.resolveExternalAuthProfiles?.(params.context) ??
            plugin.resolveExternalOAuthProfiles?.(params.context);
        if (!profiles || profiles.length === 0) {
            continue;
        }
        matches.push(...profiles);
    }
    return matches;
}
function resolveExternalOAuthProfilesWithPlugins(params) {
    return resolveExternalAuthProfilesWithPlugins(params);
}
function shouldDeferProviderSyntheticProfileAuthWithPlugin(params) {
    return ((0, provider_hook_runtime_js_1.resolveProviderRuntimePlugin)(params)?.shouldDeferSyntheticProfileAuth?.(params.context) ??
        undefined);
}
function resolveProviderBuiltInModelSuppression(params) {
    for (const plugin of resolveProviderPluginsForCatalogHooks(params)) {
        const result = plugin.suppressBuiltInModel?.(params.context);
        if (result?.suppress) {
            return result;
        }
    }
    return undefined;
}
async function augmentModelCatalogWithProviderPlugins(params) {
    const supplemental = [];
    for (const plugin of resolveProviderPluginsForCatalogHooks(params)) {
        const next = await plugin.augmentModelCatalog?.(params.context);
        if (!next || next.length === 0) {
            continue;
        }
        supplemental.push(...next);
    }
    return supplemental;
}
