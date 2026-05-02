"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyImageModelConfigDefaults = applyImageModelConfigDefaults;
exports.applyImageGenerationModelConfigDefaults = applyImageGenerationModelConfigDefaults;
exports.applyVideoGenerationModelConfigDefaults = applyVideoGenerationModelConfigDefaults;
exports.applyMusicGenerationModelConfigDefaults = applyMusicGenerationModelConfigDefaults;
exports.findCapabilityProviderById = findCapabilityProviderById;
exports.isCapabilityProviderConfigured = isCapabilityProviderConfigured;
exports.resolveSelectedCapabilityProvider = resolveSelectedCapabilityProvider;
exports.resolveCapabilityModelCandidatesForTool = resolveCapabilityModelCandidatesForTool;
exports.resolveCapabilityModelConfigForTool = resolveCapabilityModelConfigForTool;
exports.resolveGenerateAction = resolveGenerateAction;
exports.readBooleanToolParam = readBooleanToolParam;
exports.normalizeMediaReferenceInputs = normalizeMediaReferenceInputs;
exports.buildMediaReferenceDetails = buildMediaReferenceDetails;
exports.buildTaskRunDetails = buildTaskRunDetails;
exports.resolveMediaToolLocalRoots = resolveMediaToolLocalRoots;
exports.resolvePromptAndModelOverride = resolvePromptAndModelOverride;
exports.buildTextToolResult = buildTextToolResult;
exports.resolveModelFromRegistry = resolveModelFromRegistry;
exports.resolveModelRuntimeApiKey = resolveModelRuntimeApiKey;
const web_media_js_1 = require("../../media/web-media.js");
const param_key_js_1 = require("../../param-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const model_selection_js_1 = require("../model-selection.js");
const provider_id_js_1 = require("../provider-id.js");
const common_js_1 = require("./common.js");
const model_config_helpers_js_1 = require("./model-config.helpers.js");
const tool_runtime_helpers_js_1 = require("./tool-runtime.helpers.js");
function applyImageModelConfigDefaults(cfg, imageModelConfig) {
    return applyAgentDefaultModelConfig(cfg, "imageModel", imageModelConfig);
}
function applyImageGenerationModelConfigDefaults(cfg, imageGenerationModelConfig) {
    return applyAgentDefaultModelConfig(cfg, "imageGenerationModel", imageGenerationModelConfig);
}
function applyVideoGenerationModelConfigDefaults(cfg, videoGenerationModelConfig) {
    return applyAgentDefaultModelConfig(cfg, "videoGenerationModel", videoGenerationModelConfig);
}
function applyMusicGenerationModelConfigDefaults(cfg, musicGenerationModelConfig) {
    return applyAgentDefaultModelConfig(cfg, "musicGenerationModel", musicGenerationModelConfig);
}
function applyAgentDefaultModelConfig(cfg, key, modelConfig) {
    if (!cfg) {
        return undefined;
    }
    return {
        ...cfg,
        agents: {
            ...cfg.agents,
            defaults: {
                ...cfg.agents?.defaults,
                [key]: modelConfig,
            },
        },
    };
}
function findCapabilityProviderById(params) {
    const selectedProvider = (0, provider_id_js_1.normalizeProviderId)(params.providerId ?? "");
    return params.providers.find((provider) => (0, provider_id_js_1.normalizeProviderId)(provider.id) === selectedProvider ||
        (provider.aliases ?? []).some((alias) => (0, provider_id_js_1.normalizeProviderId)(alias) === selectedProvider));
}
function isCapabilityProviderConfigured(params) {
    const provider = params.provider ??
        findCapabilityProviderById({
            providers: params.providers,
            providerId: params.providerId,
        });
    if (!provider) {
        return params.providerId
            ? (0, model_config_helpers_js_1.hasAuthForProvider)({ provider: params.providerId, agentDir: params.agentDir })
            : false;
    }
    if (provider.isConfigured) {
        return provider.isConfigured({
            cfg: params.cfg,
            agentDir: params.agentDir,
        });
    }
    return (0, model_config_helpers_js_1.hasAuthForProvider)({ provider: provider.id, agentDir: params.agentDir });
}
function resolveSelectedCapabilityProvider(params) {
    const selectedRef = params.parseModelRef(params.modelOverride) ?? params.parseModelRef(params.modelConfig.primary);
    if (!selectedRef) {
        return undefined;
    }
    return findCapabilityProviderById({
        providers: params.providers,
        providerId: selectedRef.provider,
    });
}
function resolveCapabilityModelCandidatesForTool(params) {
    const providerDefaults = new Map();
    for (const provider of params.providers) {
        const providerId = provider.id.trim();
        const modelId = provider.defaultModel?.trim();
        if (!providerId ||
            !modelId ||
            providerDefaults.has(providerId) ||
            !isCapabilityProviderConfigured({
                providers: params.providers,
                provider,
                cfg: params.cfg,
                agentDir: params.agentDir,
            })) {
            continue;
        }
        providerDefaults.set(providerId, `${providerId}/${modelId}`);
    }
    const primaryProvider = (0, model_config_helpers_js_1.resolveDefaultModelRef)(params.cfg).provider;
    const orderedProviders = [
        primaryProvider,
        ...[...providerDefaults.keys()]
            .filter((providerId) => providerId !== primaryProvider)
            .toSorted(),
    ];
    const orderedRefs = [];
    const seen = new Set();
    for (const providerId of orderedProviders) {
        const ref = providerDefaults.get(providerId);
        if (!ref || seen.has(ref)) {
            continue;
        }
        seen.add(ref);
        orderedRefs.push(ref);
    }
    return orderedRefs;
}
function resolveCapabilityModelConfigForTool(params) {
    const explicit = (0, model_config_helpers_js_1.coerceToolModelConfig)(params.modelConfig);
    if ((0, model_config_helpers_js_1.hasToolModelConfig)(explicit)) {
        return explicit;
    }
    return (0, model_config_helpers_js_1.buildToolModelConfigFromCandidates)({
        explicit,
        agentDir: params.agentDir,
        candidates: resolveCapabilityModelCandidatesForTool({
            cfg: params.cfg,
            agentDir: params.agentDir,
            providers: params.providers,
        }),
        isProviderConfigured: (providerId) => isCapabilityProviderConfigured({
            providers: params.providers,
            providerId,
            cfg: params.cfg,
            agentDir: params.agentDir,
        }),
    });
}
function formatQuotedList(values) {
    if (values.length === 1) {
        return `"${values[0]}"`;
    }
    if (values.length === 2) {
        return `"${values[0]}" or "${values[1]}"`;
    }
    return `${values
        .slice(0, -1)
        .map((value) => `"${value}"`)
        .join(", ")}, or "${values[values.length - 1]}"`;
}
function resolveGenerateAction(params) {
    const raw = (0, common_js_1.readStringParam)(params.args, "action");
    if (!raw) {
        return params.defaultAction;
    }
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (normalized && params.allowed.includes(normalized)) {
        return normalized;
    }
    throw new common_js_1.ToolInputError(`action must be ${formatQuotedList(params.allowed)}`);
}
function readBooleanToolParam(params, key) {
    const raw = (0, param_key_js_1.readSnakeCaseParamRaw)(params, key);
    if (typeof raw === "boolean") {
        return raw;
    }
    if (typeof raw === "string") {
        const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
        if (normalized === "true") {
            return true;
        }
        if (normalized === "false") {
            return false;
        }
    }
    return undefined;
}
function normalizeMediaReferenceInputs(params) {
    const single = (0, common_js_1.readStringParam)(params.args, params.singularKey);
    const multiple = (0, common_js_1.readStringArrayParam)(params.args, params.pluralKey);
    const combined = [...(single ? [single] : []), ...(multiple ?? [])];
    const deduped = [];
    const seen = new Set();
    for (const candidate of combined) {
        const trimmed = candidate.trim();
        const dedupe = trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed;
        if (!dedupe || seen.has(dedupe)) {
            continue;
        }
        seen.add(dedupe);
        deduped.push(trimmed);
    }
    if (deduped.length > params.maxCount) {
        throw new common_js_1.ToolInputError(`Too many ${params.label}: ${deduped.length} provided, maximum is ${params.maxCount}.`);
    }
    return deduped;
}
function buildMediaReferenceDetails(params) {
    if (params.entries.length === 1) {
        const entry = params.entries[0];
        if (!entry) {
            return {};
        }
        const rewriteKey = params.singleRewriteKey ?? "rewrittenFrom";
        return {
            [params.singleKey]: params.getResolvedInput(entry),
            ...(entry.rewrittenFrom ? { [rewriteKey]: entry.rewrittenFrom } : {}),
        };
    }
    if (params.entries.length > 1) {
        return {
            [params.pluralKey]: params.entries.map((entry) => ({
                [params.singleKey]: params.getResolvedInput(entry),
                ...(entry.rewrittenFrom ? { rewrittenFrom: entry.rewrittenFrom } : {}),
            })),
        };
    }
    return {};
}
function buildTaskRunDetails(handle) {
    return handle
        ? {
            task: {
                taskId: handle.taskId,
                runId: handle.runId,
            },
        }
        : {};
}
function resolveMediaToolLocalRoots(workspaceDirRaw, options, _mediaSources) {
    const workspaceDir = (0, tool_runtime_helpers_js_1.normalizeWorkspaceDir)(workspaceDirRaw);
    if (options?.workspaceOnly) {
        return workspaceDir ? [workspaceDir] : [];
    }
    const roots = (0, web_media_js_1.getDefaultLocalRoots)();
    return workspaceDir ? Array.from(new Set([...roots, workspaceDir])) : [...roots];
}
function resolvePromptAndModelOverride(args, defaultPrompt) {
    const prompt = (0, string_coerce_js_1.normalizeOptionalString)(args.prompt) ?? defaultPrompt;
    const modelOverride = (0, string_coerce_js_1.normalizeOptionalString)(args.model);
    return { prompt, modelOverride };
}
function buildTextToolResult(result, extraDetails) {
    return {
        content: [{ type: "text", text: result.text }],
        details: {
            model: `${result.provider}/${result.model}`,
            ...extraDetails,
            attempts: result.attempts,
        },
    };
}
function resolveModelFromRegistry(params) {
    const resolvedRef = (0, model_selection_js_1.normalizeModelRef)(params.provider, params.modelId);
    const model = params.modelRegistry.find(resolvedRef.provider, resolvedRef.model);
    if (!model) {
        throw new Error(`Unknown model: ${resolvedRef.provider}/${resolvedRef.model}`);
    }
    return model;
}
async function resolveModelRuntimeApiKey(params) {
    const apiKeyInfo = await (0, tool_runtime_helpers_js_1.getApiKeyForModel)({
        model: params.model,
        cfg: params.cfg,
        agentDir: params.agentDir,
    });
    const apiKey = (0, tool_runtime_helpers_js_1.requireApiKey)(apiKeyInfo, params.model.provider);
    params.authStorage.setRuntimeApiKey(params.model.provider, apiKey);
    return apiKey;
}
