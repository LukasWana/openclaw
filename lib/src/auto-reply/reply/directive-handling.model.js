"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveModelSelectionFromDirective = void 0;
exports.maybeHandleModelDirectiveInfo = maybeHandleModelDirectiveInfo;
const auth_profiles_js_1 = require("../../agents/auth-profiles.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const index_js_1 = require("../../channels/plugins/index.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const model_runtime_js_1 = require("../model-runtime.js");
const commands_models_js_1 = require("./commands-models.js");
const directive_handling_auth_js_1 = require("./directive-handling.auth.js");
const directive_handling_model_picker_js_1 = require("./directive-handling.model-picker.js");
var directive_handling_model_selection_js_1 = require("./directive-handling.model-selection.js");
Object.defineProperty(exports, "resolveModelSelectionFromDirective", { enumerable: true, get: function () { return directive_handling_model_selection_js_1.resolveModelSelectionFromDirective; } });
function pushUniqueCatalogEntry(params) {
    const provider = (0, model_selection_js_1.normalizeProviderId)(params.provider);
    const id = (0, string_coerce_js_1.normalizeOptionalString)(params.id) ?? "";
    if (!provider || !id) {
        return;
    }
    const key = (0, model_selection_js_1.modelKey)(provider, id);
    if (params.keys.has(key)) {
        return;
    }
    params.keys.add(key);
    params.out.push({
        provider,
        id,
        name: params.fallbackNameToId ? (params.name ?? id) : params.name,
    });
}
function buildModelPickerCatalog(params) {
    const resolvedDefault = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
        defaultModel: params.defaultModel,
    });
    const buildConfiguredCatalog = () => {
        const out = [];
        const keys = new Set();
        const pushRef = (ref, name) => {
            pushUniqueCatalogEntry({
                keys,
                out,
                provider: ref.provider,
                id: ref.model,
                name,
                fallbackNameToId: true,
            });
        };
        const pushRaw = (raw) => {
            const value = (0, string_coerce_js_1.normalizeOptionalString)(raw) ?? "";
            if (!value) {
                return;
            }
            const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
                raw: value,
                defaultProvider: params.defaultProvider,
                aliasIndex: params.aliasIndex,
            });
            if (!resolved) {
                return;
            }
            pushRef(resolved.ref);
        };
        pushRef(resolvedDefault);
        const modelConfig = params.cfg.agents?.defaults?.model;
        const modelFallbacks = modelConfig && typeof modelConfig === "object" ? (modelConfig.fallbacks ?? []) : [];
        for (const fallback of modelFallbacks) {
            pushRaw(fallback ?? "");
        }
        const imageConfig = params.cfg.agents?.defaults?.imageModel;
        if (imageConfig && typeof imageConfig === "object") {
            pushRaw(imageConfig.primary);
            for (const fallback of imageConfig.fallbacks ?? []) {
                pushRaw(fallback ?? "");
            }
        }
        for (const raw of Object.keys(params.cfg.agents?.defaults?.models ?? {})) {
            pushRaw(raw);
        }
        return out;
    };
    const keys = new Set();
    const out = [];
    const push = (entry) => {
        pushUniqueCatalogEntry({
            keys,
            out,
            provider: entry.provider,
            id: entry.id ?? "",
            name: entry.name,
            fallbackNameToId: false,
        });
    };
    const hasAllowlist = Object.keys(params.cfg.agents?.defaults?.models ?? {}).length > 0;
    if (!hasAllowlist) {
        for (const entry of params.allowedModelCatalog) {
            push({
                provider: entry.provider,
                id: entry.id ?? "",
                name: entry.name,
            });
        }
        for (const entry of buildConfiguredCatalog()) {
            push(entry);
        }
        return out;
    }
    // Prefer catalog entries (when available), but always merge in config-only
    // allowlist entries. This keeps custom providers/models visible in /model.
    for (const entry of params.allowedModelCatalog) {
        push({
            provider: entry.provider,
            id: entry.id ?? "",
            name: entry.name,
        });
    }
    // Merge any configured allowlist keys that the catalog doesn't know about.
    for (const raw of Object.keys(params.cfg.agents?.defaults?.models ?? {})) {
        const resolved = (0, model_selection_js_1.resolveModelRefFromString)({
            raw,
            defaultProvider: params.defaultProvider,
            aliasIndex: params.aliasIndex,
        });
        if (!resolved) {
            continue;
        }
        push({
            provider: resolved.ref.provider,
            id: resolved.ref.model,
            name: resolved.ref.model,
        });
    }
    // Ensure the configured default is always present (even when no allowlist).
    if (resolvedDefault.model) {
        push({
            provider: resolvedDefault.provider,
            id: resolvedDefault.model,
            name: resolvedDefault.model,
        });
    }
    return out;
}
async function maybeHandleModelDirectiveInfo(params) {
    if (!params.directives.hasModelDirective) {
        return undefined;
    }
    const rawDirective = (0, string_coerce_js_1.normalizeOptionalString)(params.directives.rawModelDirective);
    const directive = rawDirective ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(rawDirective) : undefined;
    const wantsStatus = directive === "status";
    const wantsSummary = !rawDirective;
    const wantsLegacyList = directive === "list";
    if (!wantsSummary && !wantsStatus && !wantsLegacyList) {
        return undefined;
    }
    if (params.directives.rawModelProfile) {
        return { text: "Auth profile override requires a model selection." };
    }
    const pickerCatalog = buildModelPickerCatalog({
        cfg: params.cfg,
        defaultProvider: params.defaultProvider,
        defaultModel: params.defaultModel,
        aliasIndex: params.aliasIndex,
        allowedModelCatalog: params.allowedModelCatalog,
    });
    if (wantsLegacyList) {
        const reply = await (0, commands_models_js_1.resolveModelsCommandReply)({
            cfg: params.cfg,
            commandBodyNormalized: "/models",
            surface: params.surface,
            currentModel: `${params.provider}/${params.model}`,
            agentId: params.activeAgentId,
            agentDir: params.agentDir,
            sessionEntry: isCompleteSessionEntry(params.sessionEntry) ? params.sessionEntry : undefined,
        });
        return reply ?? { text: "No models available." };
    }
    if (wantsSummary) {
        const modelRefs = (0, model_runtime_js_1.resolveSelectedAndActiveModel)({
            selectedProvider: params.provider,
            selectedModel: params.model,
            sessionEntry: params.sessionEntry,
        });
        const current = modelRefs.selected.label;
        const activeRuntimeLine = modelRefs.activeDiffers
            ? `Active: ${modelRefs.active.label} (runtime)`
            : null;
        const commandPlugin = params.surface ? (0, index_js_1.getChannelPlugin)(params.surface) : null;
        const channelData = commandPlugin?.commands?.buildModelBrowseChannelData?.();
        if (channelData) {
            return {
                text: [
                    `Current: ${current}${modelRefs.activeDiffers ? " (selected)" : ""}`,
                    activeRuntimeLine,
                    "",
                    "Tap below to browse models, or use:",
                    "/model <provider/model> to switch",
                    "/model status for details",
                ]
                    .filter(Boolean)
                    .join("\n"),
                channelData,
            };
        }
        return {
            text: [
                `Current: ${current}${modelRefs.activeDiffers ? " (selected)" : ""}`,
                activeRuntimeLine,
                "",
                "Switch: /model <provider/model>",
                "Browse: /models (providers) or /models <provider> (models)",
                "More: /model status",
            ]
                .filter(Boolean)
                .join("\n"),
        };
    }
    const modelsPath = `${params.agentDir}/models.json`;
    const formatPath = (value) => (0, utils_js_1.shortenHomePath)(value);
    const authMode = "verbose";
    if (pickerCatalog.length === 0) {
        return { text: "No models available." };
    }
    const authByProvider = new Map();
    for (const entry of pickerCatalog) {
        const provider = (0, model_selection_js_1.normalizeProviderId)(entry.provider);
        if (authByProvider.has(provider)) {
            continue;
        }
        const auth = await (0, directive_handling_auth_js_1.resolveAuthLabel)(provider, params.cfg, modelsPath, params.agentDir, authMode);
        authByProvider.set(provider, (0, directive_handling_auth_js_1.formatAuthLabel)(auth));
    }
    const modelRefs = (0, model_runtime_js_1.resolveSelectedAndActiveModel)({
        selectedProvider: params.provider,
        selectedModel: params.model,
        sessionEntry: params.sessionEntry,
    });
    const current = modelRefs.selected.label;
    const defaultLabel = `${params.defaultProvider}/${params.defaultModel}`;
    const lines = [
        `Current: ${current}${modelRefs.activeDiffers ? " (selected)" : ""}`,
        modelRefs.activeDiffers ? `Active: ${modelRefs.active.label} (runtime)` : null,
        `Default: ${defaultLabel}`,
        `Agent: ${params.activeAgentId}`,
        `Auth file: ${formatPath((0, auth_profiles_js_1.resolveAuthStorePathForDisplay)(params.agentDir))}`,
    ].filter((line) => Boolean(line));
    if (params.resetModelOverride) {
        lines.push(`(previous selection reset to default)`);
    }
    const byProvider = new Map();
    for (const entry of pickerCatalog) {
        const provider = (0, model_selection_js_1.normalizeProviderId)(entry.provider);
        const models = byProvider.get(provider);
        if (models) {
            models.push(entry);
            continue;
        }
        byProvider.set(provider, [entry]);
    }
    for (const provider of byProvider.keys()) {
        const models = byProvider.get(provider);
        if (!models) {
            continue;
        }
        const authLabel = authByProvider.get(provider) ?? "missing";
        const endpoint = (0, directive_handling_model_picker_js_1.resolveProviderEndpointLabel)(provider, params.cfg);
        const endpointSuffix = endpoint.endpoint
            ? ` endpoint: ${endpoint.endpoint}`
            : " endpoint: default";
        const apiSuffix = endpoint.api ? ` api: ${endpoint.api}` : "";
        lines.push("");
        lines.push(`[${provider}]${endpointSuffix}${apiSuffix} auth: ${authLabel}`);
        for (const entry of models) {
            const label = `${provider}/${entry.id}`;
            const aliases = params.aliasIndex.byKey.get(label);
            const aliasSuffix = aliases && aliases.length > 0 ? ` (${aliases.join(", ")})` : "";
            lines.push(`  • ${label}${aliasSuffix}`);
        }
    }
    return { text: lines.join("\n") };
}
function isCompleteSessionEntry(entry) {
    return Boolean(entry &&
        typeof entry.sessionId === "string" &&
        typeof entry.updatedAt === "number");
}
